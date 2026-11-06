/* GIU_LO_OFFLINE_EDITOR: static local-only editor. Keep schema compatible with lib/offline-store.ts. */
export const OFFLINE_DATABASE='giu-lo-local-drafts';
export const OFFLINE_STORE='lot-drafts';
export const OFFLINE_SCOPE_KEY='giu-lo:offline-scope';
const VERSION=1;

export function readOfflineScope(storage){
 try{const currentStorage=storage??globalThis.localStorage;const scope=JSON.parse(currentStorage.getItem(OFFLINE_SCOPE_KEY)||'null');if(typeof scope?.organizationId==='string'&&scope.organizationId.trim()&&typeof scope?.userId==='string'&&scope.userId.trim())return {organizationId:scope.organizationId,userId:scope.userId};}catch{/* Missing or unavailable browser storage means no account is selected. */}
 return null;
}
function sameScope(a,b){return !!a&&!!b&&a.organizationId===b.organizationId&&a.userId===b.userId;}
function requireScope(scope){if(!sameScope(scope,readOfflineScope()))throw new Error('Tài khoản đã thay đổi hoặc đã đăng xuất. Đăng nhập lại khi có mạng trước khi lưu bản nháp.');}
function database(){return new Promise((resolve,reject)=>{
 if(!globalThis.indexedDB){reject(new Error('Trình duyệt không hỗ trợ lưu bản nháp ngoại tuyến.'));return;}
 const request=indexedDB.open(OFFLINE_DATABASE,VERSION);
 request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(OFFLINE_STORE))request.result.createObjectStore(OFFLINE_STORE,{keyPath:'id'});};
 request.onsuccess=()=>resolve(request.result);
 request.onerror=()=>reject(new Error('Không mở được bộ nhớ bản nháp trên thiết bị.'));
 request.onblocked=()=>reject(new Error('Đóng các thẻ GIỮ LÔ khác rồi thử lại.'));
});}
async function transaction(mode,run){const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction(OFFLINE_STORE,mode);let result;const request=run(tx.objectStore(OFFLINE_STORE));request.onsuccess=()=>{result=request.result;};tx.oncomplete=()=>{db.close();resolve(result);};tx.onerror=tx.onabort=()=>{db.close();reject(new Error('Không lưu được thay đổi bản nháp trên thiết bị.'));};});}
export function validateOfflineInput(input){
 const payload={code:String(input.code||'').trim().toUpperCase(),tea_type:String(input.tea_type||'').trim(),supplier:String(input.supplier||'').trim(),origin:String(input.origin||'').trim(),received_at:String(input.received_at||''),weight:String(input.weight??'').trim()};
 if(!payload.code||!payload.tea_type||!payload.supplier||!payload.origin)throw new Error('Điền đủ mã lô, loại trà, nhà cung cấp và vùng nguyên liệu.');
 if(!/^[A-Z0-9][A-Z0-9_-]{0,39}$/.test(payload.code))throw new Error('Mã lô cần 1–40 ký tự chữ không dấu, số, gạch ngang hoặc gạch dưới.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(payload.received_at)||!Number.isFinite(Date.parse(payload.received_at))||new Date(payload.received_at).toISOString().slice(0,10)!==payload.received_at)throw new Error('Ngày tiếp nhận không hợp lệ.');
 if(!/^\d+(\.\d{1,3})?$/.test(payload.weight)||Number(payload.weight)<=0||Number(payload.weight)>10000000)throw new Error('Khối lượng phải lớn hơn 0 kg, tối đa 10.000.000 kg và tối đa 3 chữ số thập phân.');
 return payload;
}
export async function listLocalDrafts(scope){requireScope(scope);const rows=await transaction('readonly',store=>store.getAll());requireScope(scope);return rows.filter(d=>sameScope(scope,d)).sort((a,b)=>a.createdAt.localeCompare(b.createdAt));}
export async function saveLocalDraft(input,scope,id=null){
 requireScope(scope);const payload=validateOfflineInput(input);const rows=await listLocalDrafts(scope);const prior=id?rows.find(d=>d.id===id):null;
 if(id&&!prior)throw new Error('Không tìm thấy bản nháp của tài khoản hiện tại.');
 if(prior?.status==='conflict'&&prior.payload.code===payload.code)throw new Error('Đổi mã lô nếu đây là lô khác, hoặc xóa bản nháp sau khi kiểm tra lô đã có trên server.');
 if(rows.some(d=>d.id!==id&&d.payload.code===payload.code))throw new Error('Mã lô đã có trong bản nháp trên thiết bị. Chỉnh sửa bản nháp đó thay vì tạo thêm.');
 const now=new Date().toISOString();const draft={...scope,id:prior?.id||crypto.randomUUID(),payload,createdAt:prior?.createdAt||now,updatedAt:now,status:'pending'};
 requireScope(scope);await transaction('readwrite',store=>store.put(draft));return draft;
}
export async function deleteLocalDraft(id,scope){const rows=await listLocalDrafts(scope);if(!rows.some(d=>d.id===id))throw new Error('Không tìm thấy bản nháp của tài khoản hiện tại.');requireScope(scope);await transaction('readwrite',store=>store.delete(id));}

// This shell never calls fetch or syncs drafts. The authenticated application owns replay.
function startEditor(){
 const byId=id=>document.getElementById(id);const form=byId('draft-form');let scope=null,editing=null,busy=false,scopeVersion=0;
 function message(id,text=''){const element=byId(id);element.textContent=text;element.hidden=!text;}
 function reset(){editing=null;form.reset();byId('cancel-edit').hidden=true;byId('form-heading').textContent='Ghi nhận lô cục bộ';const now=new Date();form.elements.namedItem('received_at').value=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;}
 function node(tag,text,className){const element=document.createElement(tag);if(text!==undefined)element.textContent=text;if(className)element.className=className;return element;}
 function button(text,handler,className='secondary'){const element=node('button',text,className);element.type='button';element.disabled=busy;element.addEventListener('click',handler);return element;}
 async function run(operation){if(busy)return;busy=true;byId('form-fields').disabled=true;message('error');message('success');try{await operation();await render();}catch(error){message('error',error instanceof Error?error.message:'Không xử lý được bản nháp.');}finally{busy=false;byId('form-fields').disabled=!sameScope(scope,readOfflineScope());byId('drafts').querySelectorAll('button').forEach(element=>{element.disabled=false;});}}
 async function render(){
  const version=scopeVersion;const rows=await listLocalDrafts(scope);if(version!==scopeVersion)return;
  byId('drafts').replaceChildren();byId('empty').hidden=rows.length>0;byId('drafts-heading').textContent=`${rows.length} bản nháp trên thiết bị`;
  for(const draft of rows){
   const article=node('article',undefined,'draft'),top=node('div',undefined,'draft-top');top.append(node('h3',draft.payload.code),node('span',draft.status==='conflict'?'Trùng mã · Chưa đồng bộ':draft.status==='error'?'Cần thử lại · Chưa đồng bộ':'Cục bộ · Chưa đồng bộ','pill '+draft.status));article.append(top,node('p',`${draft.payload.tea_type} · ${draft.payload.weight} kg`),node('small',`${draft.payload.supplier} · ${draft.payload.origin} · Ngày tiếp nhận: ${draft.payload.received_at}`));
   if(draft.error)article.append(node('p',draft.error,'message error'));
   const actions=node('div',undefined,'actions');actions.append(button('Chỉnh sửa',()=>{if(busy)return;try{requireScope(scope);editing=draft.id;for(const [key,value] of Object.entries(draft.payload)){const input=form.elements.namedItem(key);if(input)input.value=value;}byId('form-heading').textContent='Chỉnh sửa bản nháp cục bộ';byId('cancel-edit').hidden=false;byId('form-section').scrollIntoView({block:'start'});form.elements.namedItem('code').focus();message('error');message('success');}catch(error){message('error',error.message);}}));
   actions.append(button('Xóa bản nháp',()=>{if(busy)return;const existing=article.querySelector('.confirm');if(existing)return;const confirm=node('div',undefined,'confirm');confirm.append(node('p',`Xóa ${draft.payload.code} khỏi thiết bị? Không tác động lô trên server.`));const confirmActions=node('div',undefined,'actions');confirmActions.append(button('Xác nhận xóa',()=>run(async()=>{await deleteLocalDraft(draft.id,scope);if(editing===draft.id)reset();message('success','Đã xóa bản nháp trên thiết bị.');}),'danger'),button('Giữ bản nháp',()=>confirm.remove()));confirm.append(confirmActions);article.append(confirm);},'danger'));article.append(actions);byId('drafts').append(article);
  }
 }
 async function selectScope(){scopeVersion++;scope=readOfflineScope();reset();message('error');message('success');byId('drafts').replaceChildren();byId('workspace').hidden=!scope;byId('no-scope').hidden=!!scope;byId('form-fields').disabled=!scope||busy;if(scope)try{await render();}catch(error){message('error',error.message);}}
 function network(){const online=navigator.onLine;byId('network-status').textContent=online?'Có kết nối · Chưa tự đồng bộ':'Ngoại tuyến · Chỉ lưu trên thiết bị';byId('network-status').className='status'+(online?'':' offline');}
 form.addEventListener('submit',event=>{event.preventDefault();const captured=scope;const input=Object.fromEntries(new FormData(form).entries());void run(async()=>{await saveLocalDraft(input,captured,editing);if(sameScope(captured,readOfflineScope())){reset();message('success','Đã lưu cục bộ. Chưa gửi lên server. Mở ứng dụng khi có mạng để đồng bộ.');}});});
 byId('cancel-edit').addEventListener('click',reset);window.addEventListener('storage',event=>{if(event.key===OFFLINE_SCOPE_KEY||event.key===null)void selectScope();});window.addEventListener('focus',()=>{if(!sameScope(scope,readOfflineScope()))void selectScope();});window.addEventListener('online',network);window.addEventListener('offline',network);network();void selectScope();
}
if(typeof document!=='undefined')startEditor();
