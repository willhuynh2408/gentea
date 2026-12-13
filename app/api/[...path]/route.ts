import {getRuntimeBindings} from '../../../lib/runtime';
import { ApiError, json, currentUser, requireUser, checkOrigin, body, openDemo, logout, createLot, editLot, addQC, decide, createBlend, uploadDocument, verifyDocument, statement } from '../../../lib/server';
import {register,login,createUser,changePassword} from '../../../lib/auth';
import {discardRequestBody} from '../../../lib/server';
import {handleManagement,augmentedState} from '../../../lib/management';
import {handleSharing,handlePublicSharing} from '../../../lib/sharing';
import {handleOperations} from '../../../lib/operations';
import type {User,Audit,Document} from '../../../lib/types';
import {handleIntegrations,handleIntegrationPublic} from '../../../lib/integrations';
import {startControl} from '../../../lib/control';
import {handleBusiness} from '../../../lib/assurance-api';
import {publicPassportApi} from '../../../lib/assurance-passport';

export const dynamic='force-dynamic';
async function handle(r:Request){
  let actor:User|null=null;
  try{
    const env=getRuntimeBindings();
    const db=env.DB;if(!db)throw new ApiError(503,'Cơ sở dữ liệu chưa được cấu hình.');
    const parts=new URL(r.url).pathname.slice(5).split('/').map(decodeURIComponent);const [resource,id,action]=parts;
    const allowTestData=env.GIU_ENVIRONMENT==='test';
    const integrationRoute=resource==='integration'&&id==='v1';
    if(r.method!=='GET'&&!integrationRoute)checkOrigin(r);
    if(resource==='business')return await handleBusiness(db,r,parts.slice(1),allowTestData,env.BUCKET);
    if(resource==='passport')return await publicPassportApi(db,r,parts,allowTestData,env.BUCKET);
    if(integrationRoute){const response=await handleIntegrationPublic(db,r,parts,allowTestData);if(response)return response;throw new ApiError(404,'Không tìm thấy API tích hợp.');}
    const publicResponse=await handlePublicSharing(db,r,parts,allowTestData);if(publicResponse)return publicResponse;
    if(resource==='session'){
      if(r.method==='GET')return json({user:await currentUser(db,r,allowTestData)});
      if(r.method==='POST')return await openDemo(db,r,allowTestData);
      if(r.method==='DELETE')return await logout(db,r);
    }
    if(resource==='auth'&&r.method==='POST'&&id==='register'){const response=await register(db,r,await body(r));return new Response(response.body,{status:201,headers:response.headers});}
    if(resource==='auth'&&r.method==='POST'&&id==='login')return await login(db,r,await body(r));
    const u=await requireUser(db,r,undefined,allowTestData);actor=u;
    const integrations=await handleIntegrations(db,u,r,parts);if(integrations)return integrations;
    const operations=await handleOperations(db,u,r,parts);if(operations)return operations;
    const sharing=await handleSharing(db,u,r,parts);if(sharing)return sharing;
    const management=await handleManagement(db,u,r,parts);if(management)return management;
    if(resource==='auth'&&id==='password'&&r.method==='POST')return await changePassword(db,r,u,await body(r));
    if(resource==='users'&&r.method==='POST')return json(await createUser(db,u,await body(r)),201);
    if(r.method==='GET'&&resource==='state')return json(await augmentedState(db,u));
    if(r.method==='GET'&&resource==='lots'&&id&&action==='history'){
      const lot=await statement(db,'SELECT id FROM lots WHERE id=? AND organization_id=?',id,u.organization_id).first();
      if(!lot)throw new ApiError(404,'Không tìm thấy lô trong tổ chức của bạn.');
      const cursor=Number(new URL(r.url).searchParams.get('cursor')??Number.MAX_SAFE_INTEGER);
      if(!Number.isSafeInteger(cursor)||cursor<=0)throw new ApiError(400,'Mốc lịch sử không hợp lệ.');
      const rows=await statement(db,'SELECT a.*,a.rowid cursor,u.name actor_name FROM audit_logs a JOIN users u ON u.id=a.actor_id WHERE a.organization_id=? AND a.entity_id=? AND a.rowid<? ORDER BY a.rowid DESC LIMIT 51',u.organization_id,id,cursor).all<Audit&{cursor:number}>();
      return json({entries:rows.results.slice(0,50),next_cursor:rows.results.length>50?rows.results[49].cursor:null});
    }
    if(r.method==='GET'&&resource==='documents'&&id){
      const d=await statement(db,'SELECT * FROM documents WHERE id=? AND organization_id=?',id,u.organization_id).first<Document&{storage_key:string}>();
      if(!d)throw new ApiError(404,'Không tìm thấy hồ sơ.');
      const headers={'Content-Type':d.mime,'Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(d.name)}`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"};
      if(d.storage_key==='__demo__'&&!allowTestData)throw new ApiError(404,'Tệp hồ sơ không còn khả dụng.');
      if(d.storage_key==='__demo__')return new Response('GIỮ LÔ — HỒ SƠ MINH HỌA\nHồ sơ nguồn gốc giả lập cho bản demo GenTea. Không phải chứng nhận chất lượng hoặc tài liệu pháp lý.\n'+d.name,{headers});
      if(!env.BUCKET)throw new ApiError(503,'Kho hồ sơ chưa được cấu hình.');
      const obj=await env.BUCKET.get(d.storage_key);if(!obj)throw new ApiError(404,'Tệp hồ sơ không còn khả dụng.');return new Response(obj.body,{headers});
    }
    if(resource==='lots'&&r.method==='POST'&&!id){if(r.headers.has('X-Giu-Lo-Organization')&&r.headers.get('X-Giu-Lo-Organization')!==u.organization_id||r.headers.has('X-Giu-Lo-User')&&r.headers.get('X-Giu-Lo-User')!==u.id)throw new ApiError(409,'Phiên tài khoản đã thay đổi. Bản nháp chỉ được đồng bộ bằng tài khoản đã lưu.');return json(await createLot(db,u,await body(r)),201);}
    if(resource==='lots'&&id&&r.method==='PATCH')return json(await editLot(db,u,id,await body(r)));
    if(resource==='lots'&&id&&r.method==='POST'){
      if(action==='start-control'&&parts.length===3){await requireUser(db,r,['ADMIN','QC'],allowTestData);return json(await startControl(db,u,id),201);}
      if(action==='qc'){await requireUser(db,r,['ADMIN','QC'],allowTestData);return json(await addQC(db,u,id,await body(r)),201);}
      if(action==='decision'){await requireUser(db,r,['ADMIN','QC'],allowTestData);return json(await decide(db,u,id,await body(r)),201);}
      if(action==='documents'){if(!env.BUCKET)throw new ApiError(503,'Kho hồ sơ chưa được cấu hình.');return json(await uploadDocument(db,env.BUCKET,u,id,r),201);}
    }
    if(resource==='documents'&&id&&action==='verify'&&r.method==='POST'){await requireUser(db,r,['ADMIN','QC'],allowTestData);return json(await verifyDocument(db,u,id));}
    if(resource==='blends'&&r.method==='POST'){await requireUser(db,r,['ADMIN','OPERATOR'],allowTestData);return json(await createBlend(db,u,await body(r)),201);}
    throw new ApiError(404,'Không tìm thấy thao tác yêu cầu.');
  }catch(error){
    if(actor&&error instanceof ApiError&&[403,409].includes(error.status)){try{const db=getRuntimeBindings().DB;if(db)await db.prepare("INSERT INTO audit_logs(id,organization_id,entity_type,entity_id,action,actor_id,new_value) VALUES (?,?, 'request',?,'BLOCKED_OPERATION',?,?)").bind(crypto.randomUUID(),actor.organization_id,new URL(r.url).pathname,actor.id,JSON.stringify({reason:error.message})).run();}catch{}}
    if(error instanceof ApiError)return json({error:error.message},error.status);
    const message=error instanceof Error?error.message:String(error);
    if(message.includes('GATE_MANAGED_LOT'))return json({error:'Lô thuộc quy trình GIỮ LÔ Business. Mở đơn hàng hoặc hồ sơ lô trong Business để tiếp tục.'},409);
    if(/UNIQUE constraint/.test(message))return json({error:'Mã lô hoặc mã mẻ đã tồn tại. Vui lòng chọn mã khác.'},409);
    if(/ROLE_/.test(message))return json({error:'Bạn không có quyền thực hiện thao tác này.'},403);
    if(/GATE_|STOCK_|BATCH_TOTAL|INTAKE_|LAST_ADMIN|QC_POLICY|QC_RESULT|QC_CRITERIA|POLICY_VERSION/.test(message))return json({error:'Dữ liệu hoặc quyền đã thay đổi. Toàn bộ giao dịch đã được hủy; vui lòng tải lại và kiểm tra.'},409);
    console.error('GIU_LO_API',message);return json({error:'Không thể lưu thay đổi. Vui lòng thử lại.'},500);
  }finally{await discardRequestBody(r);}
}
export const GET=handle;export const POST=handle;export const PATCH=handle;export const DELETE=handle;
