import type {Database} from './storage';
import type {FinishedLot} from './operations';
import QRCode from 'qrcode';
import {ApiError,audit,body,date,grams,json,statement,str,mutationGuard} from './server';
import {hasRole,type User,type Lot,type Batch,type Supplier,type PortalToken,type SupplierIntake,type TraceShare} from './types';
import {augmentedState} from './management';
const uid=()=>crypto.randomUUID();
export async function tokenHash(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(x=>x.toString(16).padStart(2,'0')).join('');}
const token=()=>uid().replaceAll('-','')+uid().replaceAll('-','');
function operator(u:User){if(!hasRole(u,['ADMIN','OPERATOR']))throw new ApiError(403,'Chỉ Admin hoặc nhân viên vận hành được thực hiện thao tác này.');}
async function portalRecord(db:Database,value:string,allowTestData=false){if(!/^[a-f0-9]{64}$/.test(value))throw new ApiError(404,'Liên kết không hợp lệ hoặc đã hết hạn.');const p=await statement(db,'SELECT p.*,s.name,s.region FROM portal_tokens p JOIN suppliers s ON s.id=p.supplier_id JOIN organizations o ON o.id=p.organization_id WHERE p.token_hash=? AND p.revoked=0 AND p.expires_at>? AND s.active=1 AND (o.is_demo=0 OR ?=1)',await tokenHash(value),new Date().toISOString(),allowTestData?1:0).first<PortalToken>();if(!p)throw new ApiError(404,'Liên kết nhà cung cấp đã hết hạn hoặc bị thu hồi.');return p;}
function lotCode(value:unknown){const code=str(value,'Mã lô',40).toUpperCase();if(!/^[A-Z0-9][A-Z0-9_-]*$/.test(code))throw new ApiError(400,'Mã chỉ gồm chữ Latin, số và dấu gạch.');return code;}
export async function traceSnapshot(db:Database,org:string,type:string,id:string){
 const actor=await statement(db,'SELECT u.id,u.name,u.role,u.organization_id,o.name organization_name,o.is_demo FROM users u JOIN organizations o ON o.id=u.organization_id WHERE u.organization_id=? LIMIT 1',org).first<User>();if(!actor)throw new ApiError(404,'Không tìm thấy dữ liệu truy xuất.');const s=await augmentedState(db,actor);let entity:Lot|Batch|FinishedLot|undefined,batchIds:string[]=[];
 if(type==='batch'){entity=s.batches.find(b=>b.id===id);batchIds=[id];}
 else if(type==='finished'){const finished=s.finished?.find(f=>f.id===id);entity=finished;if(finished)batchIds=[finished.batch_id];}
 else if(type==='lot'){entity=s.lots.find(l=>l.id===id);batchIds=[...new Set(s.inputs.filter(i=>i.lot_id===id).map(i=>i.batch_id))];}
 if(!entity)throw new ApiError(404,'Không tìm thấy đối tượng truy xuất trong tổ chức.');
 const inputs=(type==='lot'?[{lot_id:id,grams:'initial_grams' in entity?entity.initial_grams:0}]:s.inputs.filter(i=>batchIds.includes(i.batch_id))).map(i=>{const l=s.lots.find(l=>l.id===i.lot_id)!;return {code:l.code,tea_type:l.tea_type,origin:l.origin,supplier:l.supplier,grams:i.grams};});
 return {code:entity.code,name:'name' in entity?entity.name:entity.tea_type,entity_type:type,produced_on:'produced_on' in entity?entity.produced_on:'received_at' in entity?entity.received_at:entity.created_at.slice(0,10),weight_grams:'grams' in entity?entity.grams:'total_grams' in entity?entity.total_grams:entity.initial_grams,inputs,stages:(s.stages??[]).filter(t=>batchIds.includes(t.batch_id)).map(t=>({stage:t.stage,created_at:t.created_at,batch_code:s.batches.find(b=>b.id===t.batch_id)?.code})),finished:(s.finished??[]).filter(f=>batchIds.includes(f.batch_id)&&(type!=='finished'||f.id===id)).map(f=>({code:f.code,name:f.name,grams:f.grams,created_at:f.created_at})),batches:s.batches.filter(b=>batchIds.includes(b.id)).map(b=>({code:b.code,name:b.name,produced_on:b.produced_on,total_grams:b.total_grams})),is_demo:actor.is_demo};
}
export async function handlePublicSharing(db:Database,r:Request,parts:string[],allowTestData=false):Promise<Response|null>{
 const [resource,value,action]=parts;
 if(resource==='portal'&&value){
  const p=await portalRecord(db,value,allowTestData);
  if(r.method==='GET'){const rows=await statement(db,'SELECT id,code,tea_type,origin,received_at,weight_grams,status,created_at,decision_reason FROM supplier_intakes WHERE supplier_id=? AND organization_id=? ORDER BY rowid DESC LIMIT 100',p.supplier_id,p.organization_id).all<SupplierIntake>();return json({supplier:{name:p.name,region:p.region},requests:rows.results.map(i=>({...i,weight:i.weight_grams/1000}))});}
  if(r.method==='POST'){
   const b=await body(r),id=uid();const total=await statement(db,"SELECT count(*) n FROM supplier_intakes WHERE supplier_id=? AND status='PENDING'",p.supplier_id).first<{n:number}>();if((total?.n??0)>200)throw new ApiError(429,'Còn nhiều đề nghị chờ xử lý. Vui lòng chờ đơn vị tiếp nhận.');
   const record={code:lotCode(b.code),tea_type:str(b.tea_type,'Loại trà',60),origin:str(b.origin,'Nguồn gốc'),received_at:date(b.received_at),weight_grams:grams(b.weight),note:typeof b.note==='string'?b.note.trim().slice(0,2000):''};
   await statement(db,'INSERT INTO supplier_intakes(id,organization_id,supplier_id,code,tea_type,origin,received_at,weight_grams,note) VALUES (?,?,?,?,?,?,?,?,?)',id,p.organization_id,p.supplier_id,record.code,record.tea_type,record.origin,record.received_at,record.weight_grams,record.note).run();return json({id},201);
  }
 }
 if(resource==='public-trace'&&value&&r.method==='GET'){
  if(!/^[a-f0-9]{64}$/.test(value))throw new ApiError(404,'Liên kết truy xuất không hợp lệ.');const share=await statement(db,'SELECT t.* FROM trace_shares t JOIN organizations o ON o.id=t.organization_id WHERE t.token_hash=? AND t.revoked=0 AND (o.is_demo=0 OR ?=1)',await tokenHash(value),allowTestData?1:0).first<TraceShare>();if(!share)throw new ApiError(404,'Liên kết truy xuất đã bị thu hồi hoặc không tồn tại.');
  const url=new URL('/trace/'+value,r.url).href;
  if(action==='qr'){const svg=await QRCode.toString(url,{type:'svg',width:256,margin:2,errorCorrectionLevel:'M'});return new Response(svg,{headers:{'Content-Type':'image/svg+xml','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'"}});}
  return json({...await traceSnapshot(db,share.organization_id,share.entity_type,share.entity_id),qr_url:new URL(`/api/public-trace/${value}/qr`,r.url).href,url});
 }
 return null;
}
export async function handleSharing(db:Database,u:User,r:Request,parts:string[]):Promise<Response|null>{
 const [resource,id,action]=parts;
 if(resource==='suppliers'&&id&&action==='portal'){
  operator(u);const supplier=await statement(db,'SELECT * FROM suppliers WHERE id=? AND organization_id=?',id,u.organization_id).first<Supplier>();if(!supplier)throw new ApiError(404,'Không tìm thấy nhà cung cấp.');
  if(r.method==='DELETE'){await db.batch([mutationGuard(db,u,['ADMIN','OPERATOR']),statement(db,'UPDATE portal_tokens SET revoked=1 WHERE supplier_id=? AND organization_id=?',id,u.organization_id),audit(db,u,'supplier',id,'Thu hồi liên kết nhà cung cấp',null,null)]);return json({ok:true});}
  if(r.method==='POST'){if(!supplier.active)throw new ApiError(409,'Nhà cung cấp đã được lưu trữ.');const value=token(),expires=new Date(Date.now()+30*86400000).toISOString();await db.batch([mutationGuard(db,u,['ADMIN','OPERATOR']),statement(db,'UPDATE portal_tokens SET revoked=1 WHERE supplier_id=? AND organization_id=?',id,u.organization_id),statement(db,'INSERT INTO portal_tokens(id,organization_id,supplier_id,token_hash,expires_at,created_by) VALUES (?,?,?,?,?,?)',uid(),u.organization_id,id,await tokenHash(value),expires,u.id),audit(db,u,'supplier',id,'Cấp/đổi liên kết cổng nhà cung cấp',null,{expires_at:expires})]);return json({url:new URL('/supplier-portal/'+value,r.url).href,expires_at:expires});}
 }
 if(resource==='intakes'&&id&&['accept','reject'].includes(action)&&r.method==='POST'){
  operator(u);const intake=await statement(db,'SELECT i.*,s.name supplier_name,s.active supplier_active FROM supplier_intakes i JOIN suppliers s ON s.id=i.supplier_id WHERE i.id=? AND i.organization_id=?',id,u.organization_id).first<SupplierIntake&{supplier_name:string;supplier_active:number}>();if(!intake)throw new ApiError(404,'Không tìm thấy đề nghị tiếp nhận.');if(intake.status!=='PENDING')throw new ApiError(409,'Đề nghị đã được xử lý.');const b=await body(r),reason=str(b.reason,'Lý do tiếp nhận / từ chối',2000),lotId=action==='accept'?uid():null;
  if(lotId&&!intake.supplier_active)throw new ApiError(409,'Nhà cung cấp đã lưu trữ.');const queries=[mutationGuard(db,u,['ADMIN','OPERATOR'])];
  if(lotId)queries.push(statement(db,'INSERT INTO lots(id,organization_id,code,tea_type,supplier,origin,received_at,initial_grams,available_grams,created_by) VALUES (?,?,?,?,?,?,?,?,?,?)',lotId,u.organization_id,intake.code,intake.tea_type,intake.supplier_name,intake.origin,intake.received_at,intake.weight_grams,intake.weight_grams,u.id));
  queries.push(statement(db,"UPDATE supplier_intakes SET status=?,lot_id=?,decision_reason=?,decided_by=? WHERE id=? AND organization_id=?",lotId?'ACCEPTED':'REJECTED',lotId,reason,u.id,id,u.organization_id),audit(db,u,lotId?'lot':'intake',lotId??id,lotId?'Tiếp nhận lô từ cổng nhà cung cấp':'Từ chối đề nghị nhà cung cấp',null,{intake_id:id,reason,code:intake.code}));await db.batch(queries);return json({id:lotId??id});
 }
 if(resource==='trace-shares'){
  if(r.method==='GET')return json({shares:(await statement(db,'SELECT id,entity_type,entity_id,revoked,created_at FROM trace_shares WHERE organization_id=? ORDER BY rowid DESC',u.organization_id).all()).results});
  if(r.method==='DELETE'&&id){const s=await statement(db,'SELECT id FROM trace_shares WHERE id=? AND organization_id=?',id,u.organization_id).first();if(!s)throw new ApiError(404,'Không tìm thấy liên kết.');await db.batch([mutationGuard(db,u,['ADMIN','QC','OPERATOR']),statement(db,'UPDATE trace_shares SET revoked=1 WHERE id=? AND organization_id=?',id,u.organization_id),audit(db,u,'share',id,'Thu hồi chia sẻ truy xuất',null,null)]);return json({ok:true});}
  if(r.method==='POST'){const b=await body(r);if(typeof b.entity_type!=='string'||!['lot','batch','finished'].includes(b.entity_type))throw new ApiError(400,'Loại đối tượng chia sẻ không hợp lệ.');const entityId=str(b.entity_id,'Đối tượng truy xuất');await traceSnapshot(db,u.organization_id,b.entity_type,entityId);const value=token(),sid=uid();await db.batch([mutationGuard(db,u,['ADMIN','QC','OPERATOR']),statement(db,'INSERT INTO trace_shares(id,organization_id,entity_type,entity_id,token_hash,created_by) VALUES (?,?,?,?,?,?)',sid,u.organization_id,b.entity_type,entityId,await tokenHash(value),u.id),audit(db,u,'share',sid,'Tạo liên kết và QR truy xuất',null,{entity_type:b.entity_type,entity_id:entityId})]);return json({id:sid,url:new URL('/trace/'+value,r.url).href,qr_url:new URL(`/api/public-trace/${value}/qr`,r.url).href});}
 }
 return null;
}
