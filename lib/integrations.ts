import type {Database} from './storage';
import {ApiError,audit,date,grams,json,statement,str} from './server';
import {hasRole,type Role,type User} from './types';

type ObjectBody=Record<string,unknown>;
type IntegrationKey={id:string;organization_id:string;scope:'READ'|'IMPORT';created_by:string};
type IntegrationActor={user:User;key?:IntegrationKey};
type ImportedLot={code:string;tea_type:string;supplier:string;origin:string;received_at:string;weight:number;grams:number};
type SettingsRow={endpoint:string;secret:string;enabled:number;updated_at?:string};
type OutboxRow={id:string;payload:string;status:string;attempts:number;locked_at:string|null};
const digest=async(value:string)=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
const hex=(value:ArrayBuffer)=>Array.from(new Uint8Array(value),n=>n.toString(16).padStart(2,'0')).join('');
const adminSQL="u.active=1 AND ((json_array_length(u.roles_json)=0 AND u.role='ADMIN') OR EXISTS(SELECT 1 FROM json_each(u.roles_json) WHERE value='ADMIN'))";
const maximumAttempts=5;

/** Only public DNS names over HTTPS are accepted; IP literals and local naming zones are excluded. */
export function validateIntegrationEndpoint(value:unknown){
 const text=str(value,'Địa chỉ webhook',2000);let url:URL;try{url=new URL(text);}catch{throw new ApiError(400,'Địa chỉ webhook không hợp lệ.');}
 const host=url.hostname.toLowerCase();
 const local=/(^|\.)(localhost|local|internal|lan|home|corp|intranet|invalid|test|onion)$/.test(host)||host.endsWith('.home.arpa')||['localtest.me','lvh.me','vcap.me','nip.io','sslip.io'].some(zone=>host===zone||host.endsWith('.'+zone));
 if(url.protocol!=='https:'||url.username||url.password||url.hash||(url.port&&url.port!=='443')||!host.includes('.')||host.length>253||host.endsWith('.')||host.includes(':')||/^\d+(\.\d+)*$/.test(host)||!host.split('.').every(part=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))||local)throw new ApiError(400,'Webhook phải dùng HTTPS cổng 443 và tên miền công khai; không dùng IP, địa chỉ nội bộ hoặc thông tin đăng nhập trong URL.');
 return url.href;
}
async function readBody(r:Request):Promise<ObjectBody>{
 const limit=256*1024;if(Number(r.headers.get('content-length'))>limit)throw new ApiError(413,'Tệp nhập tối đa 256 KB.');const reader=r.body?.getReader();if(!reader)throw new ApiError(400,'Thiếu nội dung yêu cầu.');
 const chunks:Uint8Array[]=[];let length=0;for(;;){const {value,done}=await reader.read();if(done)break;length+=value.byteLength;if(length>limit){await reader.cancel();throw new ApiError(413,'Tệp nhập tối đa 256 KB.');}chunks.push(value);}
 const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}let parsed:unknown;try{parsed=JSON.parse(new TextDecoder().decode(bytes));}catch{throw new ApiError(400,'Nội dung JSON không hợp lệ.');}
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new ApiError(400,'Nội dung phải là một đối tượng JSON.');return parsed as ObjectBody;
}
function parseRoles(value:string,role:Role):Role[]{try{const roles:unknown=JSON.parse(value);if(Array.isArray(roles)&&roles.length)return roles.filter((r):r is Role=>['ADMIN','QC','OPERATOR'].includes(r));}catch{/* Invalid stored roles do not grant additional permissions. */}return [role];}
async function requireAdmin(db:Database,u:User){
 if(!hasRole(u,['ADMIN']))throw new ApiError(403,'Chỉ quản trị viên được quản lý tích hợp ERP.');
 const found=await statement(db,`SELECT u.id FROM users u WHERE u.id=? AND u.organization_id=? AND ${adminSQL}`,u.id,u.organization_id).first();if(!found)throw new ApiError(403,'Quyền quản trị đã thay đổi. Vui lòng đăng nhập lại.');
}
function authorizationGuard(db:Database,actor:IntegrationActor,scope:'READ'|'IMPORT'='IMPORT'){
 const {user:u,key}=actor;const keyClause=key?` AND EXISTS(SELECT 1 FROM integration_keys k WHERE k.id=? AND k.organization_id=u.organization_id AND k.created_by=u.id AND k.revoked=0${scope==='IMPORT'?" AND k.scope='IMPORT'":''})`:'';
 // A failing guard is inside the same atomic D1 batch as every import write.
 return statement(db,`SELECT CASE WHEN EXISTS(SELECT 1 FROM users u WHERE u.id=? AND u.organization_id=? AND ${adminSQL}${keyClause}) THEN 1 ELSE json('INTEGRATION_AUTHORIZATION_CHANGED') END authorized`,u.id,u.organization_id,...(key?[key.id]:[]));
}
async function authenticate(db:Database,r:Request):Promise<IntegrationActor>{
 const token=r.headers.get('authorization')?.match(/^Bearer (glk_[a-f0-9]{64})$/i)?.[1];if(!token)throw new ApiError(401,'Cần API key hợp lệ trong Authorization: Bearer.');
 const row=await statement(db,"SELECT k.id key_id,k.organization_id,k.scope,k.created_by,u.id,u.name,u.role,u.roles_json,o.name organization_name,o.is_demo FROM integration_keys k JOIN users u ON u.id=k.created_by AND u.organization_id=k.organization_id JOIN organizations o ON o.id=k.organization_id WHERE k.token_hash=? AND k.revoked=0 AND u.active=1",await digest(token)).first<{key_id:string;organization_id:string;scope:'READ'|'IMPORT';created_by:string;id:string;name:string;role:Role;roles_json:string;organization_name:string;is_demo:number}>();
 if(!row||!hasRole({role:row.role,roles:parseRoles(row.roles_json,row.role)},['ADMIN'])||!['READ','IMPORT'].includes(row.scope))throw new ApiError(401,'API key đã bị thu hồi hoặc người tạo không còn quyền Admin.');
 return {user:{id:row.id,name:row.name,role:row.role,roles:parseRoles(row.roles_json,row.role),organization_id:row.organization_id,organization_name:row.organization_name,is_demo:row.is_demo},key:{id:row.key_id,organization_id:row.organization_id,scope:row.scope,created_by:row.created_by}};
}
function validateLots(value:unknown):ImportedLot[]{
 if(!Array.isArray(value)||value.length<1||value.length>100)throw new ApiError(400,'Mỗi lần nhập từ 1 đến 100 lô trà.');const seen=new Set<string>();const fields=new Set(['code','tea_type','supplier','origin','received_at','weight']);
 return value.map((raw,index)=>{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new ApiError(400,`Dòng ${index+1}: thông tin lô không hợp lệ.`);const row=raw as ObjectBody;if(Object.keys(row).some(key=>!fields.has(key)))throw new ApiError(400,`Dòng ${index+1}: chỉ nhập code, tea_type, supplier, origin, received_at, weight; trạng thái QC và tồn kho không được nhập trực tiếp.`);
  try{const code=str(row.code,'Mã lô',40).toUpperCase();if(!/^[A-Z0-9][A-Z0-9_-]*$/.test(code))throw new ApiError(400,'Mã lô chỉ dùng chữ Latin, số, dấu gạch nối hoặc gạch dưới.');if(seen.has(code))throw new ApiError(400,`Mã ${code} bị lặp trong tệp nhập.`);seen.add(code);const amount=grams(row.weight);return {code,tea_type:str(row.tea_type,'Loại trà',60),supplier:str(row.supplier,'Nhà cung cấp',200),origin:str(row.origin,'Vùng nguyên liệu',200),received_at:date(row.received_at),weight:amount/1000,grams:amount};}catch(e){if(e instanceof ApiError)throw new ApiError(e.status,`Dòng ${index+1}: ${e.message}`);throw e;}
 });
}
async function importLots(db:Database,actor:IntegrationActor,b:ObjectBody){
 if(actor.key&&actor.key.scope!=='IMPORT')throw new ApiError(403,'API key READ chỉ được xuất dữ liệu.');if(b.dry_run!==undefined&&typeof b.dry_run!=='boolean')throw new ApiError(400,'dry_run phải là true hoặc false.');
 const lots=validateLots(b.lots),u=actor.user;
 const conflicts=await statement(db,`SELECT code FROM lots WHERE organization_id=? AND code IN (${lots.map(()=>'?').join(',')})`,u.organization_id,...lots.map(l=>l.code)).all<{code:string}>();if(conflicts.results.length)throw new ApiError(409,'Mã lô đã tồn tại: '+conflicts.results.map(l=>l.code).join(', ')+'. Không có lô nào được nhập.');
 if(b.dry_run)return {dry_run:true,count:lots.length,lots};
 const ids=lots.map(()=>crypto.randomUUID());const statements=[authorizationGuard(db,actor)];
 lots.forEach((l,index)=>{const id=ids[index];statements.push(statement(db,'INSERT INTO lots(id,organization_id,code,tea_type,supplier,origin,received_at,initial_grams,available_grams,created_by) VALUES (?,?,?,?,?,?,?,?,?,?)',id,u.organization_id,l.code,l.tea_type,l.supplier,l.origin,l.received_at,l.grams,l.grams,u.id),audit(db,u,'lot',id,'Nhập lô từ tích hợp ERP',null,{...l,integration_key_id:actor.key?.id??null}));});
 try{await db.batch(statements);}catch(e){const detail=e instanceof Error?e.message:String(e);if(/malformed JSON|INTEGRATION_AUTHORIZATION_CHANGED/i.test(detail))throw new ApiError(403,'Quyền truy cập hoặc API key đã thay đổi. Không có lô nào được nhập.');if(/UNIQUE|constraint.*lot_code|lot_code_org/i.test(detail))throw new ApiError(409,'Mã lô vừa được sử dụng. Không có lô nào được nhập; hãy xem trước lại tệp.');throw e;}
 return {dry_run:false,count:lots.length,ids};
}
export async function integrationSnapshot(db:Database,u:User){
 const [lots,batches,inputs,finished,stages]=await db.batch([
  statement(db,'SELECT l.id,l.code,l.tea_type,l.supplier,l.origin,l.received_at,l.initial_grams,l.available_grams,l.qc_status,l.release_status,EXISTS(SELECT 1 FROM operation_archived_lots a WHERE a.lot_id=l.id) archived FROM lots l WHERE l.organization_id=? ORDER BY l.created_at,l.id',u.organization_id),
  statement(db,'SELECT b.id,b.code,COALESCE(r.name,b.name) name,b.produced_on,b.note,COALESCE(r.total_grams,b.total_grams) total_grams,COALESCE(r.revision,0) revision FROM blend_batches b LEFT JOIN blend_revisions r ON r.batch_id=b.id AND r.organization_id=b.organization_id AND r.revision=(SELECT max(r2.revision) FROM blend_revisions r2 WHERE r2.batch_id=b.id) WHERE b.organization_id=? ORDER BY b.created_at,b.id',u.organization_id),
  statement(db,'SELECT batch_id,lot_id,grams,release_id FROM operation_current_inputs WHERE organization_id=? ORDER BY batch_id,lot_id',u.organization_id),
  statement(db,'SELECT id,batch_id,batch_revision,code,name,grams,notes,created_at FROM finished_lots WHERE organization_id=? ORDER BY created_at,id',u.organization_id),statement(db,'SELECT id,batch_id,stage,note,created_at FROM production_stages WHERE organization_id=? ORDER BY created_at,id',u.organization_id),
 ]);
 return {schema_version:1,event:'organization.snapshot',generated_at:new Date().toISOString(),organization:{id:u.organization_id,name:u.organization_name},lots:lots.results,batches:batches.results,inputs:inputs.results,finished:finished.results,stages:stages.results};
}
async function safeSettings(db:Database,u:User){const settings=await statement(db,'SELECT endpoint,enabled,secret,updated_at FROM integration_settings WHERE organization_id=?',u.organization_id).first<SettingsRow>();return {endpoint:settings?.endpoint??'',enabled:!!settings?.enabled,has_secret:!!settings?.secret,updated_at:settings?.updated_at??null};}
async function saveSettings(db:Database,u:User,b:ObjectBody){
 const old=await statement(db,'SELECT endpoint,secret,enabled FROM integration_settings WHERE organization_id=?',u.organization_id).first<SettingsRow>();if(b.enabled!==undefined&&typeof b.enabled!=='boolean')throw new ApiError(400,'Trạng thái webhook không hợp lệ.');if(b.secret!==undefined&&typeof b.secret!=='string')throw new ApiError(400,'Khóa ký webhook không hợp lệ.');
 const endpoint=b.endpoint===undefined?old?.endpoint??'':b.endpoint===''?'':validateIntegrationEndpoint(b.endpoint),secret=b.secret===undefined||b.secret===''?old?.secret??'':str(b.secret,'Khóa ký webhook',256),enabled=b.enabled===undefined?!!old?.enabled:b.enabled;
 if(secret&&secret.length<16)throw new ApiError(400,'Khóa ký webhook cần ít nhất 16 ký tự.');if(enabled&&(!endpoint||!secret))throw new ApiError(400,'Cần địa chỉ HTTPS và khóa ký trước khi bật gửi webhook.');
 await db.batch([authorizationGuard(db,{user:u}),statement(db,'INSERT INTO integration_settings(organization_id,endpoint,secret,enabled,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(organization_id) DO UPDATE SET endpoint=excluded.endpoint,secret=excluded.secret,enabled=excluded.enabled,updated_at=excluded.updated_at',u.organization_id,endpoint,secret,enabled?1:0,new Date().toISOString()),audit(db,u,'integration',u.organization_id,'Đổi cấu hình webhook ERP',old?{endpoint:old.endpoint,enabled:!!old.enabled,has_secret:!!old.secret}:null,{endpoint,enabled,has_secret:!!secret,secret_rotated:!!b.secret})]);return {ok:true};
}
async function deliver(db:Database,u:User,id:string){
 const row=await statement(db,'SELECT id,payload,status,attempts,locked_at FROM integration_outbox WHERE id=? AND organization_id=?',id,u.organization_id).first<OutboxRow>();if(!row)throw new ApiError(404,'Không tìm thấy bản ghi xuất dữ liệu.');
 const config=await statement(db,'SELECT endpoint,secret,enabled FROM integration_settings WHERE organization_id=?',u.organization_id).first<SettingsRow>();if(!config?.enabled||!config.endpoint||!config.secret)throw new ApiError(409,'Webhook chưa được bật và cấu hình đầy đủ.');const endpoint=validateIntegrationEndpoint(config.endpoint);
 const lock=new Date().toISOString(),stale=new Date(Date.now()-60_000).toISOString();
 if(row.status==='SENT'||row.attempts>=maximumAttempts||(row.status==='DELIVERING'&&(!row.locked_at||row.locked_at>stale)))throw new ApiError(409,'Bản ghi đã gửi, đang gửi hoặc đã hết 5 lần thử.');
 const claim=await statement(db,`UPDATE integration_outbox SET status='DELIVERING',attempts=attempts+1,last_error=NULL,locked_at=? WHERE id=? AND organization_id=? AND attempts<5 AND (status IN ('PENDING','FAILED') OR (status='DELIVERING' AND locked_at<=?)) AND EXISTS(SELECT 1 FROM users u WHERE u.id=? AND u.organization_id=integration_outbox.organization_id AND ${adminSQL})`,lock,id,u.organization_id,stale,u.id).run();if(claim.meta.changes!==1)throw new ApiError(409,'Bản ghi vừa được xử lý hoặc quyền truy cập đã thay đổi.');
 const timestamp=Math.floor(Date.now()/1000).toString(),key=await crypto.subtle.importKey('raw',new TextEncoder().encode(config.secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);const signature=hex(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(timestamp+'.'+row.payload)));
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10_000);let sent=false,lastError:string|null=null;
 try{const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':row.id,'X-Giu-Lo-Event':'organization.snapshot.v1','X-Giu-Lo-Timestamp':timestamp,'X-Giu-Lo-Signature':'sha256='+signature},body:row.payload,redirect:'manual',signal:controller.signal});sent=response.ok;lastError=sent?null:`Máy chủ nhận trả về HTTP ${response.status}${response.status>=300&&response.status<400?' (không đi theo chuyển hướng)':''}.`;await response.body?.cancel().catch(()=>{});}catch{lastError=controller.signal.aborted?'Hết thời gian chờ sau 10 giây.':'Không kết nối được đến máy chủ nhận.';}finally{clearTimeout(timer);}
 const status=sent?'SENT':'FAILED',attempts=row.attempts+1;
 await db.batch([statement(db,"UPDATE integration_outbox SET status=?,last_error=?,sent_at=?,locked_at=NULL WHERE id=? AND organization_id=? AND status='DELIVERING' AND locked_at=? AND attempts=?",status,lastError,sent?new Date().toISOString():null,id,u.organization_id,lock,attempts),audit(db,u,'integration_outbox',id,sent?'Đã gửi bản xuất ERP':'Gửi bản xuất ERP chưa thành công',null,{status,attempts,last_error:lastError})]);return {ok:sent,status,attempts,last_error:lastError};
}
export async function handleIntegrations(db:Database,u:User,r:Request,parts:string[]):Promise<Response|null>{
 const [resource,section,id,action]=parts;if(resource!=='integrations')return null;await requireAdmin(db,u);
 if(parts.length===1&&r.method==='GET'){
  const [settings,keys,outbox,snapshot]=await Promise.all([safeSettings(db,u),statement(db,'SELECT id,name,scope,revoked,created_at,created_by FROM integration_keys WHERE organization_id=? ORDER BY created_at DESC,rowid DESC',u.organization_id).all(),statement(db,'SELECT id,status,attempts,last_error,locked_at,sent_at,created_at FROM integration_outbox WHERE organization_id=? ORDER BY created_at DESC,rowid DESC LIMIT 100',u.organization_id).all(),integrationSnapshot(db,u)]);return json({settings,keys:keys.results,outbox:outbox.results,snapshot,maximum_attempts:maximumAttempts});
 }
 if(section==='keys'&&parts.length===2&&r.method==='POST'){
  const b=await readBody(r),name=str(b.name,'Tên API key',100);if(b.scope!=='READ'&&b.scope!=='IMPORT')throw new ApiError(400,'Phạm vi API key chỉ được là READ hoặc IMPORT.');const keyId=crypto.randomUUID(),secret='glk_'+Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
  await db.batch([authorizationGuard(db,{user:u}),statement(db,'INSERT INTO integration_keys(id,organization_id,name,token_hash,scope,created_by) VALUES (?,?,?,?,?,?)',keyId,u.organization_id,name,await digest(secret),b.scope,u.id),audit(db,u,'integration_key',keyId,'Tạo API key ERP',null,{name,scope:b.scope})]);return json({id:keyId,name,scope:b.scope,secret},201);
 }
 if(section==='keys'&&id&&parts.length===3&&r.method==='DELETE'){
  const key=await statement(db,'SELECT id,name,scope FROM integration_keys WHERE id=? AND organization_id=?',id,u.organization_id).first();if(!key)throw new ApiError(404,'Không tìm thấy API key.');await db.batch([authorizationGuard(db,{user:u}),statement(db,'UPDATE integration_keys SET revoked=1 WHERE id=? AND organization_id=?',id,u.organization_id),audit(db,u,'integration_key',id,'Thu hồi API key ERP',key,{revoked:true})]);return json({ok:true});
 }
 if(section==='settings'&&parts.length===2&&r.method==='PATCH')return json(await saveSettings(db,u,await readBody(r)));
 if(section==='import'&&parts.length===2&&r.method==='POST'){const b=await readBody(r);return json(await importLots(db,{user:u},b),b.dry_run?200:201);}
 if(section==='export-queue'&&parts.length===2&&r.method==='POST'){
  const snapshot=await integrationSnapshot(db,u),payload=JSON.stringify(snapshot);if(new TextEncoder().encode(payload).length>1_500_000)throw new ApiError(413,'Bản xuất vượt giới hạn 1,5 MB; cần chia dữ liệu trước khi gửi ERP.');const outboxId=crypto.randomUUID();await db.batch([authorizationGuard(db,{user:u}),statement(db,'INSERT INTO integration_outbox(id,organization_id,payload,created_by) VALUES (?,?,?,?)',outboxId,u.organization_id,payload,u.id),audit(db,u,'integration_outbox',outboxId,'Tạo bản xuất ERP trong hàng đợi',null,{lots:snapshot.lots.length,batches:snapshot.batches.length})]);return json({id:outboxId,status:'PENDING',snapshot},201);
 }
 if(section==='outbox'&&id&&action==='deliver'&&parts.length===4&&r.method==='POST')return json(await deliver(db,u,id));
 throw new ApiError(404,'Không tìm thấy chức năng tích hợp.');
}
export async function handleIntegrationPublic(db:Database,r:Request,parts:string[],allowTestData=false):Promise<Response|null>{
 if(parts[0]!=='integration'||parts[1]!=='v1')return null;const actor=await authenticate(db,r);
 if(actor.user.is_demo&&!allowTestData)throw new ApiError(401,'Khóa API không hợp lệ.');
 if(parts.length===3&&parts[2]==='export'&&r.method==='GET')return json(await integrationSnapshot(db,actor.user));
 if(parts.length===3&&parts[2]==='lots'&&r.method==='POST'){const b=await readBody(r);return json(await importLots(db,actor,b),b.dry_run?200:201);}
 throw new ApiError(404,'Không tìm thấy API tích hợp v1.');
}
