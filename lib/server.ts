import type {Database} from './storage';
import type { User, Role, Lot, Document, JsonObject, OrganizationSettingsRow } from './types';
import { gate,hasRole,isRole,defaultPolicy,type Policy } from './types';
import type {DocumentBucket} from './storage';

export class ApiError extends Error { constructor(public status:number,message:string){super(message);} }
const uid=()=>crypto.randomUUID();
export const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(b=>b.toString(16).padStart(2,'0')).join('');
export const statement=(db:Database,sql:string,...values:unknown[])=>db.prepare(sql).bind(...values);
export async function currentUser(db:Database,request:Request,allowTestData=false):Promise<User|null>{
  const token=request.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith('giu_session='))?.slice(12);
  if(!token)return null;
  const user=await statement(db,`SELECT u.id,u.name,u.role,u.roles_json,u.active,u.organization_id,u.email,o.name organization_name,o.is_demo FROM sessions s JOIN users u ON u.id=s.user_id JOIN organizations o ON o.id=u.organization_id WHERE s.id=? AND s.expires_at>? AND u.active=1`,await hash(token),new Date().toISOString()).first<User&{roles_json:string}>();
  if(!user||user.is_demo&&!allowTestData)return null;let roles:Role[]=[];try{roles=JSON.parse(user.roles_json);}catch{}const {roles_json,...safe}=user;void roles_json;return {...safe,roles:roles.length?roles:[user.role]};
}
export async function requireUser(db:Database,r:Request,roles?:Role[],allowTestData=false){
  const user=await currentUser(db,r,allowTestData);if(!user)throw new ApiError(401,'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  if(roles&&!hasRole(user,roles))throw new ApiError(403,'Vai trò hiện tại không có quyền thực hiện thao tác này.');return user;
}
export function checkOrigin(r:Request){if(r.headers.get('origin')!==new URL(r.url).origin)throw new ApiError(403,'Yêu cầu không hợp lệ. Vui lòng tải lại trang.');}
export async function discardRequestBody(r:Request){
  if(!r.body||r.bodyUsed)return;
  const reader=r.body.getReader();let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>32768){await reader.cancel();break;}}}catch{/* Do not replace the original authorization/validation error. */}
}
export async function limitedBytes(r:Request,max:number){
  if(Number(r.headers.get('content-length'))>max)throw new ApiError(413,'Nội dung vượt giới hạn cho phép.');
  const reader=r.body?.getReader();if(!reader)return new Uint8Array();const chunks:Uint8Array[]=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new ApiError(413,'Nội dung vượt giới hạn cho phép.');}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}return bytes;
}
export async function body(r:Request){const text=new TextDecoder().decode(await limitedBytes(r,32000));let value:unknown;try{value=JSON.parse(text);}catch{throw new ApiError(400,'Dữ liệu gửi lên không hợp lệ.');}if(!value||Array.isArray(value)||typeof value!=='object')throw new ApiError(400,'Dữ liệu gửi lên phải là một đối tượng hợp lệ.');return value as JsonObject;}
export function str(value:unknown,label:string,max=200){if(typeof value!=='string'||!value.trim()||value.trim().length>max)throw new ApiError(400,`${label} là bắt buộc và tối đa ${max} ký tự.`);return value.trim();}
export function date(value:unknown){const s=str(value,'Ngày',10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||Number.isNaN(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)throw new ApiError(400,'Ngày không hợp lệ.');return s;}
function decimal(value:unknown){if(typeof value==='number')return value;if(typeof value==='string'&&/^-?\d+(\.\d+)?$/.test(value))return Number(value);return NaN;}
export function grams(value:unknown){const n=decimal(value);if(!Number.isFinite(n)||n<=0||n>10000000||Math.abs(n*1000-Math.round(n*1000))>0.000001)throw new ApiError(400,'Khối lượng phải lớn hơn 0, tối đa 10.000.000 kg và tối đa 3 chữ số thập phân.');return Math.round(n*1000);}
function code(value:unknown){const s=str(value,'Mã',40).toUpperCase();if(!/^[A-Z0-9][A-Z0-9_-]*$/.test(s))throw new ApiError(400,'Mã chỉ gồm chữ Latin, số, dấu gạch nối hoặc gạch dưới.');return s;}
export function audit(db:Database,u:User,type:string,id:string,action:string,before:unknown,after:unknown){return statement(db,'INSERT INTO audit_logs(id,organization_id,entity_type,entity_id,action,actor_id,previous_value,new_value) VALUES (?,?,?,?,?,?,?,?)',uid(),u.organization_id,type,id,action,u.id,before==null?null:JSON.stringify(before),after==null?null:JSON.stringify(after));}
export function mutationGuard(db:Database,u:User,roles:Role[]){return statement(db,'INSERT INTO authorization_checks(id,organization_id,actor_id,allowed_roles) VALUES (?,?,?,?)',uid(),u.organization_id,u.id,JSON.stringify(roles));}
export async function getPolicy(db:Database,org:string):Promise<Policy>{const row=await statement(db,'SELECT * FROM organization_settings WHERE organization_id=?',org).first<OrganizationSettingsRow>();return row?{moisture_max:row.moisture_max,required_document_types:JSON.parse(row.required_document_types),criteria:JSON.parse(row.criteria),version:row.version}:defaultPolicy;}
export async function getLot(db:Database,u:User,id:string){const l=await statement(db,'SELECT * FROM lots WHERE id=? AND organization_id=?',id,u.organization_id).first<Lot>();if(!l)throw new ApiError(404,'Không tìm thấy lô trà trong tổ chức của bạn.');return l;}

export async function openDemo(db:Database,r:Request,allowTestData=false){
  if(!allowTestData)throw new ApiError(404,'Không tìm thấy thao tác yêu cầu.');
  const b=await body(r);if(b.role!==undefined&&!isRole(b.role))throw new ApiError(400,'Vai trò demo không hợp lệ.');const role:Role=b.role??'ADMIN';
  const old=await currentUser(db,r,true);if(old&&!old.is_demo)throw new ApiError(403,'Không thể đổi vai trò của tài khoản nhân sự qua chế độ demo.');let org=old?.organization_id;
  if(!org){org=uid();await seedDemo(db,org);}
  const user=await statement(db,'SELECT * FROM users WHERE organization_id=? AND role=?',org,role).first<User>();
  if(!user)throw new ApiError(500,'Không thể mở không gian minh họa.');
  return newSession(db,r,user.id);
}
export async function newSession(db:Database,r:Request,userId:string,expectedPasswordHash?:string){
  const token=uid()+uid();const cookieHash=await hash(token);
  const expires=new Date(Date.now()+7*86400000).toISOString();
  const items=[expectedPasswordHash?statement(db,'INSERT INTO sessions(id,user_id,expires_at) SELECT ?,id,? FROM users WHERE id=? AND password_hash=? AND active=1',cookieHash,expires,userId,expectedPasswordHash):statement(db,'INSERT INTO sessions(id,user_id,expires_at) SELECT ?,id,? FROM users WHERE id=? AND active=1',cookieHash,expires,userId)];
  const previous=r.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith('giu_session='))?.slice(12);
  if(previous)items.push(statement(db,'DELETE FROM sessions WHERE id=?',await hash(previous)));
  const result=await db.batch(items);if(result[0].meta.changes!==1)throw new ApiError(401,'Thông tin đăng nhập đã thay đổi. Vui lòng đăng nhập lại bằng mật khẩu mới.');
  const response=json({ok:true});response.headers.set('Set-Cookie',`giu_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=604800${new URL(r.url).protocol==='https:'?'; Secure':''}`);return response;
}
export async function logout(db:Database,r:Request){const t=r.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith('giu_session='))?.slice(12);if(t)await statement(db,'DELETE FROM sessions WHERE id=?',await hash(t)).run();const res=json({ok:true});res.headers.set('Set-Cookie','giu_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');return res;}
export async function getState(db:Database,u:User){
  const queries=[
    statement(db,'SELECT * FROM lots WHERE organization_id=? ORDER BY created_at DESC,rowid DESC',u.organization_id),
    statement(db,'SELECT id,lot_id,name,document_type,mime,size,verified,uploaded_by,verified_by,created_at FROM documents WHERE organization_id=? ORDER BY created_at DESC,rowid DESC',u.organization_id),
    statement(db,'SELECT * FROM qc_checks WHERE organization_id=? ORDER BY created_at DESC,rowid DESC',u.organization_id),
    statement(db,'SELECT * FROM release_decisions WHERE organization_id=? ORDER BY created_at DESC,rowid DESC',u.organization_id),
    statement(db,'SELECT * FROM blend_batches WHERE organization_id=? ORDER BY created_at DESC,rowid DESC',u.organization_id),
    statement(db,'SELECT * FROM blend_inputs WHERE organization_id=? ORDER BY rowid',u.organization_id),
    statement(db,'SELECT a.*,u.name actor_name FROM audit_logs a JOIN users u ON u.id=a.actor_id WHERE a.organization_id=? ORDER BY a.created_at DESC,a.rowid DESC LIMIT 300',u.organization_id),
    statement(db,'SELECT id,name,role,roles_json,active FROM users WHERE organization_id=?',u.organization_id),
  ];const result=await db.batch(queries);return {user:u,policy:await getPolicy(db,u.organization_id),...Object.fromEntries(['lots','documents','checks','decisions','batches','inputs','audit','users'].map((k,i)=>[k,result[i].results]))};
}
export async function createLot(db:Database,u:User,b:JsonObject){
  const id=uid(),data={code:code(b.code),tea_type:str(b.tea_type,'Loại trà',60),supplier:str(b.supplier,'Nhà cung cấp'),origin:str(b.origin,'Vùng nguyên liệu'),received_at:date(b.received_at),grams:grams(b.weight)};
  await db.batch([mutationGuard(db,u,['ADMIN','QC','OPERATOR']),statement(db,`INSERT INTO lots(id,organization_id,code,tea_type,supplier,origin,received_at,initial_grams,available_grams,created_by) VALUES (?,?,?,?,?,?,?,?,?,?)`,id,u.organization_id,data.code,data.tea_type,data.supplier,data.origin,data.received_at,data.grams,data.grams,u.id),audit(db,u,'lot',id,'Tạo lô trà',null,data)]);return {id};
}
export async function editLot(db:Database,u:User,id:string,b:JsonObject){const l=await getLot(db,u,id);const next={tea_type:str(b.tea_type,'Loại trà',60),supplier:str(b.supplier,'Nhà cung cấp'),origin:str(b.origin,'Vùng nguyên liệu'),received_at:date(b.received_at)};await db.batch([mutationGuard(db,u,['ADMIN','QC','OPERATOR']),statement(db,'UPDATE lots SET tea_type=?,supplier=?,origin=?,received_at=?,updated_at=? WHERE id=? AND organization_id=?',next.tea_type,next.supplier,next.origin,next.received_at,new Date().toISOString(),id,u.organization_id),audit(db,u,'lot',id,'Cập nhật thông tin nguồn gốc; yêu cầu xét duyệt lại',l,next)]);return {id};}
export async function addQC(db:Database,u:User,id:string,b:JsonObject){
  const l=await getLot(db,u,id);const moisture=decimal(b.moisture);
  if(!Number.isFinite(moisture)||moisture<0||moisture>100||typeof b.sensory!=='boolean'||typeof b.contaminants!=='boolean')throw new ApiError(400,'Nhập độ ẩm từ 0–100% và hoàn tất các tiêu chí QC.');
  const policy=await getPolicy(db,u.organization_id);const extraValue=b.extra_results??{};if(typeof extraValue!=='object'||extraValue===null||Array.isArray(extraValue))throw new ApiError(400,'Kết quả tiêu chí bổ sung không hợp lệ.');const extra=extraValue as JsonObject;let customPass=true;
  for(const criterion of policy.criteria){const v=extra[criterion.id];if((v===undefined||v===null||v==='')&&!criterion.required){delete extra[criterion.id];continue;}if(criterion.kind==='boolean'){if(typeof v!=='boolean')throw new ApiError(400,`Hoàn tất tiêu chí: ${criterion.label}.`);if(!v)customPass=false;}else{const n=decimal(v);if(!Number.isFinite(n))throw new ApiError(400,`Nhập giá trị số cho ${criterion.label}.`);extra[criterion.id]=n;if(criterion.max!==undefined&&n>criterion.max)customPass=false;}}
  const result=moisture<=policy.moisture_max&&b.sensory&&b.contaminants&&customPass?'PASSED':'FAILED';const note=str(b.note,'Ghi chú kiểm tra',2000);
  await db.batch([statement(db,'INSERT INTO qc_checks(id,lot_id,organization_id,moisture,sensory,contaminants,result,note,policy_version,extra_results,checked_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)',uid(),id,u.organization_id,moisture,b.sensory?1:0,b.contaminants?1:0,result,note,policy.version,JSON.stringify(extra),u.id),audit(db,u,'lot',id,'Ghi nhận QC — '+(result==='PASSED'?'Đạt':'Không đạt')+'; thu hồi phê duyệt cũ',{qc_status:l.qc_status,release_status:l.release_status},{moisture,sensory:b.sensory,contaminants:b.contaminants,result,note,extra_results:extra,policy_version:policy.version})]);return {result};
}
export async function decide(db:Database,u:User,id:string,b:JsonObject){
  const l=await getLot(db,u,id);const decision=b.decision;if(typeof decision!=='string'||!['RELEASED','BLOCKED','REVIEW'].includes(decision))throw new ApiError(400,'Quyết định không hợp lệ.');
  const reason=str(b.reason,'Lý do quyết định',2000);
  if(decision==='RELEASED'){
    const docs=await statement(db,'SELECT * FROM documents WHERE lot_id=? AND organization_id=?',id,u.organization_id).all<Document>();
    const failed=gate(l,docs.results,await getPolicy(db,u.organization_id)).filter(g=>!g.ok);if(failed.length)throw new ApiError(409,failed.map(f=>f.reason).join(' '));
    if(l.release_status==='RELEASED')throw new ApiError(409,'Lô đã được phê duyệt. Vui lòng tải lại dữ liệu.');
  }
  const action=decision==='RELEASED'?'Phê duyệt sử dụng':decision==='BLOCKED'?'Giữ lô / chặn sử dụng':'Gỡ quyết định giữ lô; chờ xét duyệt lại';
  await db.batch([statement(db,'INSERT INTO release_decisions(id,lot_id,organization_id,decision,reason,decided_by) VALUES (?,?,?,?,?,?)',uid(),id,u.organization_id,decision,reason,u.id),audit(db,u,'lot',id,action,{release_status:l.release_status,hold_reason:l.hold_reason},{decision,reason})]);return {ok:true};
}
export async function createBlend(db:Database,u:User,b:JsonObject){
  if(!Array.isArray(b.inputs)||!b.inputs.length||b.inputs.length>30)throw new ApiError(400,'Chọn từ 1 đến 30 lô nguyên liệu.');
  const seen=new Set<string>();const items:{lot:Lot;weight:number;releaseId:string}[]=[];
  for(const rawInput of b.inputs as unknown[]){if(!rawInput||typeof rawInput!=='object'||Array.isArray(rawInput))throw new ApiError(400,'Invalid blend input.');const input=rawInput as JsonObject;const id=str(input.lot_id,'Lô nguyên liệu');if(seen.has(id))throw new ApiError(400,'Một lô chỉ được xuất hiện một lần trong mẻ.');seen.add(id);
    const l=await getLot(db,u,id);const weight=grams(input.weight);
    if(l.release_status!=='RELEASED')throw new ApiError(409,`${l.code} chưa được phê duyệt sử dụng hoặc trạng thái đã thay đổi.`);
    if(weight>l.available_grams)throw new ApiError(409,`${l.code} chỉ còn ${(l.available_grams/1000).toLocaleString('vi-VN')} kg khả dụng.`);
    const release=await statement(db,"SELECT id FROM release_decisions WHERE lot_id=? AND organization_id=? AND decision='RELEASED' ORDER BY rowid DESC LIMIT 1",id,u.organization_id).first<{id:string}>();
    if(!release)throw new ApiError(409,`${l.code} chưa có quyết định phê duyệt hợp lệ.`);items.push({lot:l,weight,releaseId:release.id});
  }
  const id=uid(),batch={code:code(b.code),name:str(b.name,'Tên sản phẩm / công thức'),produced_on:date(b.produced_on),note:typeof b.note==='string'?b.note.trim().slice(0,2000):'',total_grams:items.reduce((s,i)=>s+i.weight,0)};
  await db.batch([
    statement(db,'INSERT INTO blend_batches(id,organization_id,code,name,produced_on,note,total_grams,created_by) VALUES (?,?,?,?,?,?,?,?)',id,u.organization_id,batch.code,batch.name,batch.produced_on,batch.note,batch.total_grams,u.id),
    ...items.map(i=>statement(db,'INSERT INTO blend_inputs(id,batch_id,lot_id,organization_id,grams,release_id) VALUES (?,?,?,?,?,?)',uid(),id,i.lot.id,u.organization_id,i.weight,i.releaseId)),
    audit(db,u,'batch',id,'Tạo mẻ phối trộn',null,{...batch,inputs:items.map(i=>({lot_id:i.lot.id,code:i.lot.code,grams:i.weight,release_id:i.releaseId,release_status:'RELEASED'}))}),
    ...items.map(i=>audit(db,u,'lot',i.lot.id,`Sử dụng trong ${batch.code}`,null,{batch_id:id,grams:i.weight,release_id:i.releaseId})),
  ]);return {id};
}
export async function uploadDocument(db:Database,bucket:DocumentBucket,u:User,id:string,r:Request){
  await getLot(db,u,id);if(Number(r.headers.get('content-length'))>6*1024*1024)throw new ApiError(413,'Hồ sơ tối đa 5 MB.');
  const bytesBody=await limitedBytes(r,6*1024*1024);const form=await new Response(bytesBody,{headers:r.headers}).formData();const file=form.get('file');if(!(file instanceof File)||!file.size)throw new ApiError(400,'Chọn hồ sơ PDF, PNG hoặc JPEG, tối đa 5 MB.');if(file.size>5*1024*1024)throw new ApiError(413,'Hồ sơ tối đa 5 MB.');
  if(!['application/pdf','image/png','image/jpeg'].includes(file.type))throw new ApiError(400,'Chỉ hỗ trợ PDF, PNG và JPEG.');
  const bytes=new Uint8Array(await file.arrayBuffer());const magic=file.type==='application/pdf'?String.fromCharCode(...bytes.slice(0,5))==='%PDF-':file.type==='image/png'?bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71:bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  if(!magic)throw new ApiError(400,'Nội dung tệp không khớp định dạng đã chọn.');
  const did=uid(),key=`${u.organization_id}/${id}/${did}`;const name=file.name.replace(/[\r\n<>]/g,'').slice(0,180)||'Hồ sơ';const documentType=String(form.get('document_type')??'SOURCE').trim().toUpperCase();if(!/^[A-Z][A-Z0-9_]{0,39}$/.test(documentType))throw new ApiError(400,'Loại hồ sơ không hợp lệ.');
  await bucket.put(key,bytes,{httpMetadata:{contentType:file.type}});
  try{await db.batch([mutationGuard(db,u,['ADMIN','QC','OPERATOR']),statement(db,'INSERT INTO documents(id,lot_id,organization_id,name,document_type,mime,size,storage_key,uploaded_by) VALUES (?,?,?,?,?,?,?,?,?)',did,id,u.organization_id,name,documentType,file.type,file.size,key,u.id),audit(db,u,'lot',id,'Tải lên hồ sơ; yêu cầu xác minh lại',null,{document_id:did,name,document_type:documentType,size:file.size})]);}catch(e){
    // An unavailable response may follow a successful commit; retain bytes until reconciled.
    if(e&&typeof e==='object'&&'confirmedRollback' in e&&e.confirmedRollback===true)await bucket.delete(key);
    throw e;
  }
  return {id:did};
}
export async function verifyDocument(db:Database,u:User,id:string){const d=await statement(db,'SELECT * FROM documents WHERE id=? AND organization_id=?',id,u.organization_id).first<Document>();if(!d)throw new ApiError(404,'Không tìm thấy hồ sơ.');if(d.verified)throw new ApiError(409,'Hồ sơ đã được xác minh.');await db.batch([statement(db,'UPDATE documents SET verified=1,verified_by=? WHERE id=? AND organization_id=?',u.id,id,u.organization_id),audit(db,u,'lot',d.lot_id,'Xác minh hồ sơ nguồn gốc',{document_id:id,verified:0},{document_id:id,verified:1})]);return {ok:true};}

async function seedDemo(db:Database,org:string){
  const user=(role:string)=>`${org}:${role}`;const lot=(n:number)=>`${org}:LOT-${String(n).padStart(3,'0')}`;
  const queries=[statement(db,'INSERT INTO organizations(id,name) VALUES (?,?)',org,'HTX Trà Việt · Minh họa')];
  for(const [role,name] of [['ADMIN','Ngọc Anh'],['QC','Minh Châu'],['OPERATOR','Hoàng Nam']])queries.push(statement(db,'INSERT INTO users(id,organization_id,name,role) VALUES (?,?,?,?)',user(role),org,name,role));
  const seed=[['Trà xanh','HTX Tân Cương','Thái Nguyên',320],['Trà đen','HTX Suối Giàng','Yên Bái',150],['Trà Shan Tuyết','HTX Bản Liền','Lào Cai',250],['Trà Ô long','Nông trại Cầu Đất','Lâm Đồng',180],['Trà xanh','HTX La Bằng','Thái Nguyên',210],['Trà đen','HTX Mộc Châu','Sơn La',95],['Trà Shan Tuyết','HTX Tả Xùa','Sơn La',120],['Trà Ô long','HTX Bảo Lộc','Lâm Đồng',160]];
  const actor={id:user('ADMIN'),organization_id:org} as User;
  for(let i=0;i<seed.length;i++){
    const n=i+1,[tea,supplier,origin,kg]=seed[i],code=`LOT-${String(n).padStart(3,'0')}`,at=`2026-11-${String(n<5?n:4).padStart(2,'0')}T0${i+1}:00:00.000Z`;
    queries.push(statement(db,'INSERT INTO lots(id,organization_id,code,tea_type,supplier,origin,received_at,initial_grams,available_grams,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',lot(n),org,code,tea,supplier,origin,at.slice(0,10),Number(kg)*1000,Number(kg)*1000,user('OPERATOR'),at,at));
    queries.push(audit(db,actor,'lot',lot(n),'Tạo lô trà minh họa',null,{code}));
    if(n!==2){
      queries.push(statement(db,"INSERT INTO documents(id,lot_id,organization_id,name,mime,size,storage_key,uploaded_by) VALUES (?,?,?,?,?,?,?,?)",`${lot(n)}:doc`,lot(n),org,`Nguồn gốc ${code} — MINH HỌA.txt`,'text/plain',240,'__demo__',user('OPERATOR')));
      if(n!==8)queries.push(statement(db,'UPDATE documents SET verified=1,verified_by=? WHERE id=?',user('QC'),`${lot(n)}:doc`));
    }
    if([1,3,4,6,7].includes(n)){
      queries.push(statement(db,'INSERT INTO qc_checks(id,lot_id,organization_id,moisture,sensory,contaminants,result,note,checked_by) VALUES (?,?,?,?,?,?,?,?,?)',uid(),lot(n),org,n===6?9.2:5.6,1,1,n===6?'FAILED':'PASSED','Kết quả minh họa, không phải chứng nhận chất lượng.',user('QC')));
      queries.push(audit(db,actor,'lot',lot(n),n===6?'QC không đạt — độ ẩm vượt ngưỡng minh họa':'QC đạt yêu cầu minh họa',null,null));
    }
    if([1,3,4].includes(n)){
      queries.push(statement(db,'INSERT INTO release_decisions(id,lot_id,organization_id,decision,reason,decided_by) VALUES (?,?,?,?,?,?)',`${lot(n)}:release`,lot(n),org,'RELEASED','Phê duyệt minh họa theo hồ sơ demo.',user('QC')));
      queries.push(audit(db,actor,'lot',lot(n),'Phê duyệt sử dụng — minh họa',null,null));
    }
  }
  const bid=`${org}:BLEND-001`;queries.push(statement(db,'INSERT INTO blend_batches(id,organization_id,code,name,produced_on,note,total_grams,created_by) VALUES (?,?,?,?,?,?,?,?)',bid,org,'BLEND-001','Trà Việt · Công thức mùa thu','2026-11-04','Mẻ phối trộn minh họa.',100000,user('OPERATOR')));
  for(const [n,g] of [[1,60000],[3,40000]])queries.push(statement(db,'INSERT INTO blend_inputs(id,batch_id,lot_id,organization_id,grams,release_id) VALUES (?,?,?,?,?,?)',uid(),bid,lot(n),org,g,`${lot(n)}:release`));
  queries.push(audit(db,actor,'batch',bid,'Tạo mẻ phối trộn minh họa BLEND-001',null,{grams:100000}));
  await db.batch(queries);
}
