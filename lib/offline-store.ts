export type OfflineLotInput = {code:string;tea_type:string;supplier:string;origin:string;received_at:string;weight:string|number};
export type OfflineScope = {organizationId:string;userId:string};
export type OfflineLotDraft = OfflineScope & {id:string;payload:OfflineLotInput;createdAt:string;updatedAt:string;status:'pending'|'conflict'|'error';error?:string};
const DATABASE='giu-lo-local-drafts';
const TABLE='lot-drafts';
function database():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined'){reject(new Error('Trình duyệt không hỗ trợ lưu bản nháp ngoại tuyến.'));return;}
  const request=indexedDB.open(DATABASE,1);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(TABLE))request.result.createObjectStore(TABLE,{keyPath:'id'});};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(new Error('Không mở được bộ nhớ bản nháp trên thiết bị.'));
  request.onblocked=()=>reject(new Error('Hãy đóng các thẻ GIỮ LÔ khác rồi thử lại.'));
 });
}
async function transaction<T>(mode:IDBTransactionMode,run:(store:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
 const db=await database();
 return new Promise((resolve,reject)=>{const tx=db.transaction(TABLE,mode);const request=run(tx.objectStore(TABLE));let result:T;request.onsuccess=()=>{result=request.result;};tx.oncomplete=()=>{db.close();resolve(result);};tx.onerror=tx.onabort=()=>{db.close();reject(new Error('Không thể lưu thay đổi bản nháp trên thiết bị.'));};});
}
export function validateOfflineLot(input:OfflineLotInput):OfflineLotInput{
 const payload={code:input.code.trim().toUpperCase(),tea_type:input.tea_type.trim(),supplier:input.supplier.trim(),origin:input.origin.trim(),received_at:input.received_at,weight:String(input.weight).trim()};
 if(!payload.code||!payload.tea_type||!payload.supplier||!payload.origin)throw new Error('Điền đủ mã lô, loại trà, nhà cung cấp và vùng nguyên liệu.');
 if(!/^[A-Z0-9][A-Z0-9_-]{0,39}$/.test(payload.code))throw new Error('Mã lô cần 1–40 ký tự chữ không dấu, số, gạch ngang hoặc gạch dưới.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(payload.received_at)||!Number.isFinite(Date.parse(payload.received_at))||new Date(payload.received_at).toISOString().slice(0,10)!==payload.received_at)throw new Error('Ngày tiếp nhận không hợp lệ.');
 if(!/^\d+(\.\d{1,3})?$/.test(payload.weight)||Number(payload.weight)<=0||Number(payload.weight)>10000000)throw new Error('Khối lượng phải lớn hơn 0 kg, tối đa 10.000.000 kg và tối đa 3 chữ số thập phân.');
 return payload;
}
function assertScope(scope:OfflineScope){if(!scope.organizationId||!scope.userId)throw new Error('Cần xác định tài khoản và tổ chức trước khi lưu bản nháp.');}
export async function saveOfflineLotDraft(input:OfflineLotInput,scope:OfflineScope):Promise<OfflineLotDraft>{
 assertScope(scope);const payload=validateOfflineLot(input);const existing=(await listOfflineLotDrafts(scope)).find(d=>d.payload.code===payload.code);
 if(existing)throw new Error('Mã lô này đã có trong bản nháp trên thiết bị. Mở mục Bản nháp ngoại tuyến để chỉnh sửa.');
 const now=new Date().toISOString();const draft:OfflineLotDraft={...scope,id:crypto.randomUUID(),payload,createdAt:now,updatedAt:now,status:'pending'};
 await transaction('readwrite',s=>s.put(draft));return draft;
}
export async function listOfflineLotDrafts(scope:OfflineScope):Promise<OfflineLotDraft[]>{assertScope(scope);const rows=await transaction<OfflineLotDraft[]>('readonly',s=>s.getAll());return rows.filter(d=>d.organizationId===scope.organizationId&&d.userId===scope.userId).sort((a,b)=>a.createdAt.localeCompare(b.createdAt));}
async function scopedDraft(id:string,scope:OfflineScope){assertScope(scope);const draft=await transaction<OfflineLotDraft|undefined>('readonly',s=>s.get(id));if(!draft||draft.organizationId!==scope.organizationId||draft.userId!==scope.userId)throw new Error('Không tìm thấy bản nháp của tài khoản hiện tại.');return draft;}
export async function deleteOfflineLotDraft(id:string,scope:OfflineScope){await scopedDraft(id,scope);await transaction('readwrite',s=>s.delete(id));}
export async function updateOfflineLotDraft(id:string,input:OfflineLotInput,scope:OfflineScope){
 const draft=await scopedDraft(id,scope);const payload=validateOfflineLot(input);
 if(draft.status==='conflict'&&payload.code===draft.payload.code)throw new Error('Đổi mã lô nếu đây là lô khác, hoặc xóa bản nháp sau khi kiểm tra lô đã có trên server.');
 if((await listOfflineLotDrafts(scope)).some(d=>d.id!==id&&d.payload.code===payload.code))throw new Error('Mã lô trùng một bản nháp khác trên thiết bị.');
 const next:OfflineLotDraft={...draft,payload,status:'pending',error:undefined,updatedAt:new Date().toISOString()};await transaction('readwrite',s=>s.put(next));return next;
}
const syncing=new Set<string>();
export async function syncOfflineLotDraft(id:string,scope:OfflineScope):Promise<void>{
 if(syncing.has(id))throw new Error('Bản nháp đang được đồng bộ.');
 syncing.add(id);
 try{
  const draft=await scopedDraft(id,scope);
  if(draft.status==='conflict')throw new Error('Đổi mã lô hoặc xóa bản nháp trùng trước khi đồng bộ lại.');
  if(typeof navigator!=='undefined'&&!navigator.onLine)throw new Error('Thiết bị đang ngoại tuyến. Bản nháp vẫn được giữ trên thiết bị.');
  // Check the live session before replay: a draft must never move into another organization.
  const session=await fetch('/api/state',{cache:'no-store',credentials:'same-origin'});
  if(!session.ok)throw new Error('Hãy đăng nhập lại trước khi đồng bộ.');
  const state=await session.json() as {user?:{id:string;organization_id:string}};
  if(state.user?.id!==scope.userId||state.user?.organization_id!==scope.organizationId)throw new Error('Tài khoản hoặc tổ chức đã thay đổi. Hãy đăng nhập đúng tài khoản đã lưu bản nháp.');
  let response:Response;
  try{response=await fetch('/api/lots',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Giu-Lo-Organization':scope.organizationId,'X-Giu-Lo-User':scope.userId},body:JSON.stringify(draft.payload)});}catch{await transaction('readwrite',s=>s.put({...draft,status:'error',error:'Chưa xác nhận được kết quả gửi. Kiểm tra mã lô trên server trước khi thử lại.',updatedAt:new Date().toISOString()}));throw new Error('Kết nối bị gián đoạn. Bản nháp được giữ lại; hãy kiểm tra mã lô trước khi thử lại.');}
  if(response.ok){await deleteOfflineLotDraft(id,scope);return;}
  const body=await response.json().catch(()=>({})) as {error?:string};
  const status=response.status===409?'conflict':'error';
  const message=response.status===409?'Mã lô đã tồn tại trên server. Kiểm tra lô hiện có; đổi mã nếu đây là lô khác, hoặc xóa bản nháp nếu đã đồng bộ.':body.error||'Không thể đồng bộ. Bản nháp vẫn được giữ trên thiết bị.';
  await transaction('readwrite',s=>s.put({...draft,status,error:message,updatedAt:new Date().toISOString()}));
  throw new Error(message);
 }finally{syncing.delete(id);}
}
