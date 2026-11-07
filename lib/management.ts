import type {Database} from './storage';
import {ApiError,audit,body,date,getPolicy,getState,json,statement,str,mutationGuard} from './server';
import {gate,hasRole,type User,type Role,type QCCriterion,type AppData,type Lot,type BlendInput,type Batch,type Audit} from './types';
import {effectiveBlendData,operationsState,type FinishedLot,type ProductionStage,type BlendRevision} from './operations';
type Payload=Record<string,unknown>;
type SupplierRow={id:string;name:string;region:string;contact_information:string;active:number};
type MemberRow={id:string;name:string;email:string|null;role:Role;roles_json:string;active:number};

function allow(u:User,roles:Role[]){if(!hasRole(u,roles))throw new ApiError(403,'Bạn không có quyền thực hiện thao tác này.');}
export async function augmentedState(db:Database,u:User){
 const state=await getState(db,u) as unknown as AppData;const [effective,operations]=await Promise.all([effectiveBlendData(db,u.organization_id),operationsState(db,u)]);
 const archived=new Set((operations.archived_lots as Lot[]).map(l=>l.id));
 return {...state,...effective,...operations,lots:state.lots.map(l=>({...l,archived:archived.has(l.id)}))} as AppData&{finished:FinishedLot[];stages:ProductionStage[];revisions:BlendRevision[];archived_lots:Lot[];original_inputs:BlendInput[];original_batches:Batch[]};
}
export async function notifications(db:Database,u:User,state?:AppData){
 const s=state??await augmentedState(db,u);const result:{id:string;title:string;body:string;href:string;entity_id:string;created_at:string;read:boolean}[]=[];
 for(const l of s.lots.filter(l=>!l.archived)){
  const failed=gate(l,s.documents,s.policy).filter(g=>!g.ok);const title=l.release_status==='BLOCKED'?'Lô đang bị chặn':failed.length?'Lô cần hoàn tất điều kiện':l.release_status!=='RELEASED'?'Lô sẵn sàng xét duyệt':null;
  if(title)result.push({id:`${l.id}:${l.updated_at}:${l.release_status}`,title:`${l.code} · ${title}`,body:failed.map(g=>g.reason).join(' ')||'Các điều kiện đã đạt. Cần QC hoặc Admin phê duyệt.',href:'/release-gate?lot='+encodeURIComponent(l.id),entity_id:l.id,created_at:l.updated_at,read:false});
 }
 const intakes=await statement(db,"SELECT id,code,created_at FROM supplier_intakes WHERE organization_id=? AND status='PENDING' ORDER BY rowid DESC",u.organization_id).all<{id:string;code:string;created_at:string}>();
 for(const i of intakes.results)result.push({id:'intake:'+i.id,title:`${i.code} · Đề nghị tiếp nhận từ nhà cung cấp`,body:'Đối chiếu thông tin trước khi tạo lô nguyên liệu.',href:'/suppliers',entity_id:i.id,created_at:i.created_at,read:false});
 const read=await statement(db,'SELECT notification_id FROM notification_reads WHERE organization_id=? AND user_id=?',u.organization_id,u.id).all<{notification_id:string}>();const ids=new Set(read.results.map(n=>n.notification_id));return result.sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,100).map(n=>({...n,read:ids.has(n.id)}));
}
async function supplierSave(db:Database,u:User,id:string|undefined,b:Payload){
 allow(u,['ADMIN','OPERATOR']);const old=id?await statement(db,'SELECT * FROM suppliers WHERE id=? AND organization_id=?',id,u.organization_id).first<SupplierRow>():null;if(id&&!old)throw new ApiError(404,'Không tìm thấy nhà cung cấp.');
 const name=str(b.name??old?.name,'Tên nhà cung cấp',150),region=str(b.region??old?.region,'Vùng nguyên liệu',150),contact=typeof b.contact_information==='string'?b.contact_information.trim().slice(0,1000):old?.contact_information??'';
 const active=b.active===undefined?old?.active??1:b.active===true||b.active===1?1:b.active===false||b.active===0?0:null;if(active===null)throw new ApiError(400,'Trạng thái nhà cung cấp không hợp lệ.');const sid=id??crypto.randomUUID();
 await db.batch([mutationGuard(db,u,['ADMIN','OPERATOR']),old?statement(db,'UPDATE suppliers SET name=?,region=?,contact_information=?,active=? WHERE id=? AND organization_id=?',name,region,contact,active,sid,u.organization_id):statement(db,'INSERT INTO suppliers(id,organization_id,name,region,contact_information,active) VALUES (?,?,?,?,?,?)',sid,u.organization_id,name,region,contact,active),audit(db,u,'supplier',sid,old?'Cập nhật nhà cung cấp':'Tạo nhà cung cấp',old,{name,region,contact_information:contact,active})]);return {id:sid};
}
async function settingsSave(db:Database,u:User,b:Payload){
 allow(u,['ADMIN']);const name=str(b.name,'Tên tổ chức',150),max=Number(b.moisture_max);
 if(typeof b.moisture_max==='boolean'||b.moisture_max==null||b.moisture_max===''||!Number.isFinite(max)||max<0||max>100)throw new ApiError(400,'Ngưỡng độ ẩm phải từ 0–100%.');
 if(!Array.isArray(b.required_document_types)||!b.required_document_types.length||b.required_document_types.length>15)throw new ApiError(400,'Chọn từ 1 đến 15 loại hồ sơ bắt buộc.');
 const docs=[...new Set(b.required_document_types.map((v:unknown)=>str(v,'Loại hồ sơ',40).toUpperCase()))] as string[];if(docs.some(v=>!/^[A-Z][A-Z0-9_]*$/.test(v)))throw new ApiError(400,'Mã loại hồ sơ chỉ gồm chữ Latin, số và dấu gạch dưới.');
 if(!Array.isArray(b.criteria)||b.criteria.length>20)throw new ApiError(400,'Tối đa 20 tiêu chí QC bổ sung.');const ids=new Set<string>();const criteria:QCCriterion[]=b.criteria.map((raw:unknown)=>{if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new ApiError(400,'Ti?u ch? kh?ng h?p l?.');const c=raw as Payload;const id=str(c.id,'Mã tiêu chí',40);if(!/^[a-z][a-z0-9_]*$/.test(id)||ids.has(id))throw new ApiError(400,'Mã tiêu chí phải duy nhất, viết thường và không có khoảng trắng.');ids.add(id);if((c.kind!=='number'&&c.kind!=='boolean')||typeof c.required!=='boolean')throw new ApiError(400,'Loại tiêu chí không hợp lệ.');const value:QCCriterion={id,label:str(c.label,'Tên tiêu chí',150),kind:c.kind,required:c.required};if(c.kind==='number'&&c.max!==undefined&&c.max!==''){if(!Number.isFinite(Number(c.max)))throw new ApiError(400,'Ngưỡng tiêu chí phải là số.');value.max=Number(c.max);}return value;});
 const old=await getPolicy(db,u.organization_id);await db.batch([mutationGuard(db,u,['ADMIN']),
  statement(db,'UPDATE organizations SET name=? WHERE id=?',name,u.organization_id),
  statement(db,'INSERT INTO organization_settings(organization_id,moisture_max,required_document_types,criteria,version,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(organization_id) DO UPDATE SET moisture_max=excluded.moisture_max,required_document_types=excluded.required_document_types,criteria=excluded.criteria,version=organization_settings.version+1,updated_at=excluded.updated_at',u.organization_id,max,JSON.stringify(docs),JSON.stringify(criteria),old.version+1,new Date().toISOString()),
  audit(db,u,'organization',u.organization_id,'Đổi cấu hình QC; yêu cầu kiểm tra và xét duyệt lại mọi lô',old,{name,moisture_max:max,required_document_types:docs,criteria}),
 ]);return {ok:true};
}
async function editUser(db:Database,u:User,id:string,b:Payload){
 allow(u,['ADMIN']);const old=await statement(db,'SELECT id,name,email,role,roles_json,active FROM users WHERE id=? AND organization_id=?',id,u.organization_id).first<MemberRow>();if(!old)throw new ApiError(404,'Không tìm thấy nhân sự.');
 const name=str(b.name??old.name,'Họ tên',100);if(!Array.isArray(b.roles)||!b.roles.length||b.roles.some((r:unknown)=>!['ADMIN','QC','OPERATOR'].includes(String(r))))throw new ApiError(400,'Chọn ít nhất một vai trò hợp lệ.');const roles=[...new Set(b.roles)] as Role[];const active=b.active===undefined?old.active:b.active===true||b.active===1?1:b.active===false||b.active===0?0:null;if(active===null)throw new ApiError(400,'Trạng thái nhân sự không hợp lệ.');
 if(id===u.id&&(!active||!roles.includes('ADMIN')))throw new ApiError(409,'Không thể tự khóa hoặc gỡ quyền Admin của chính mình.');const role=roles.includes('ADMIN')?'ADMIN':roles.includes('QC')?'QC':'OPERATOR';
 await db.batch([mutationGuard(db,u,['ADMIN']),statement(db,'UPDATE users SET name=?,role=?,roles_json=?,active=? WHERE id=? AND organization_id=?',name,role,JSON.stringify(roles),active,id,u.organization_id),statement(db,'DELETE FROM sessions WHERE user_id=?',id),audit(db,u,'user',id,'Cập nhật vai trò hoặc khóa tài khoản',old,{name,roles,active})]);return {ok:true};
}
export async function reports(db:Database,u:User,url:URL){
 const from=url.searchParams.get('from')??'2000-01-01',to=url.searchParams.get('to')??new Date().toISOString().slice(0,10);date(from);date(to);if(from>to)throw new ApiError(400,'Ngày bắt đầu không được sau ngày kết thúc.');const s=await augmentedState(db,u),lots=s.lots.filter(l=>!l.archived&&l.received_at>=from&&l.received_at<=to),batches=s.batches.filter(b=>b.produced_on>=from&&b.produced_on<=to);
 const qcs=await statement(db,"SELECT date(created_at,'+7 hours') date,result,moisture FROM qc_checks WHERE organization_id=? AND date(created_at,'+7 hours') BETWEEN ? AND ? ORDER BY created_at",u.organization_id,from,to).all<{date:string;result:string;moisture:number}>();
 const counts=await statement(db,"SELECT sum(iif(action='BLOCKED_OPERATION',1,0)) blocked_attempts,count(DISTINCT actor_id) active_users FROM audit_logs WHERE organization_id=? AND date(created_at,'+7 hours') BETWEEN ? AND ?",u.organization_id,from,to).first<{blocked_attempts:number;active_users:number}>();
 const activities=(await statement(db,"SELECT a.*,u.name actor_name FROM audit_logs a JOIN users u ON u.id=a.actor_id WHERE a.organization_id=? AND date(a.created_at,'+7 hours') BETWEEN ? AND ? ORDER BY a.created_at DESC,a.rowid DESC",u.organization_id,from,to).all<Audit>()).results;
 const released=lots.filter(l=>l.release_status==='RELEASED').length,blocked=lots.filter(l=>l.release_status==='BLOCKED').length;const fraction=(n:number,d:number)=>d?n/d*100:0;
 const daily=new Map<string,{date:string;passed:number;failed:number;average_moisture:number;total:number}>();for(const q of qcs.results){const d=daily.get(q.date)??{date:q.date,passed:0,failed:0,average_moisture:0,total:0};d[q.result==='PASSED'?'passed':'failed']++;d.average_moisture+=q.moisture;d.total++;daily.set(q.date,d);}
 const usedInputs=s.inputs.filter(i=>batches.some(b=>b.id===i.batch_id));const usedLots=[...new Set(usedInputs.map(i=>i.lot_id))];const controlledLots=usedLots.filter(id=>usedInputs.filter(i=>i.lot_id===id).every(i=>s.decisions.some(d=>d.id===i.release_id&&d.decision==='RELEASED')));
 const names=[...new Set(lots.map(l=>l.supplier))];return {summary:{lots:lots.length,released,blocked,pending:lots.length-released-blocked,available_grams:lots.reduce((n,l)=>n+l.available_grams,0),blends:batches.length,input_grams:batches.reduce((n,b)=>n+b.total_grams,0),controlled_inputs_rate:fraction(controlledLots.length,usedLots.length),qc_pass_rate:fraction(qcs.results.filter(q=>q.result==='PASSED').length,qcs.results.length),documents_complete_rate:fraction(lots.filter(l=>gate(l,s.documents,s.policy)[1].ok).length,lots.length),traceability_rate:fraction(batches.filter(b=>s.inputs.some(i=>i.batch_id===b.id)).length,batches.length),blocked_attempts:counts?.blocked_attempts??0,active_users:counts?.active_users??0},quality_trend:[...daily.values()].map(d=>({...d,average_moisture:d.average_moisture/d.total})),suppliers:names.map(name=>({name,lots:lots.filter(l=>l.supplier===name).length,failed:lots.filter(l=>l.supplier===name&&l.qc_status==='FAILED').length,available_grams:lots.filter(l=>l.supplier===name).reduce((n,l)=>n+l.available_grams,0)})),activities,from,to};
}
export async function handleManagement(db:Database,u:User,r:Request,parts:string[]):Promise<Response|null>{
 const [resource,id,action]=parts;
 if(resource==='management'&&r.method==='GET'){
  const [supplierRows,settings,users,notices,intakes]=await Promise.all([statement(db,'SELECT * FROM suppliers WHERE organization_id=? ORDER BY active DESC,name',u.organization_id).all(),getPolicy(db,u.organization_id),statement(db,'SELECT id,name,email,role,roles_json,active FROM users WHERE organization_id=? ORDER BY name',u.organization_id).all<MemberRow>(),notifications(db,u),statement(db,'SELECT i.*,s.name supplier_name FROM supplier_intakes i JOIN suppliers s ON s.id=i.supplier_id WHERE i.organization_id=? ORDER BY i.rowid DESC LIMIT 200',u.organization_id).all()]);
  return json({suppliers:supplierRows.results,settings:{...settings,name:u.organization_name},users:users.results.map(v=>{const {roles_json,...safe}=v;const roles=JSON.parse(roles_json);return {...safe,active:!!v.active,roles:roles.length?roles:[v.role]};}),notifications:notices,intakes:intakes.results});
 }
 if(resource==='suppliers'&&!action&&['POST','PATCH'].includes(r.method))return json(await supplierSave(db,u,id,await body(r)),r.method==='POST'?201:200);
 if(resource==='settings'&&r.method==='PATCH')return json(await settingsSave(db,u,await body(r)));
 if(resource==='users'&&id&&r.method==='PATCH')return json(await editUser(db,u,id,await body(r)));
 if(resource==='reports'&&r.method==='GET')return json(await reports(db,u,new URL(r.url)));
 if(resource==='notifications'&&r.method==='POST'){
  const notices=await notifications(db,u);const targets=id==='read-all'?notices:notices.filter(n=>n.id===id);if(id!=='read-all'&&action!=='read')return null;if(!targets.length&&id!=='read-all')throw new ApiError(404,'Không tìm thấy thông báo.');
  if(targets.length)await db.batch(targets.map(n=>statement(db,'INSERT INTO notification_reads(id,organization_id,user_id,notification_id) VALUES (?,?,?,?) ON CONFLICT(user_id,notification_id) DO NOTHING',crypto.randomUUID(),u.organization_id,u.id,n.id)));return json({ok:true});
 }
 return null;
}
