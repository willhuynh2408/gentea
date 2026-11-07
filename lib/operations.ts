import type {Database} from './storage';
import type {User,Batch,BlendInput} from './types';
import {hasRole} from './types';
import {ApiError,body,json,str,grams,statement,getLot} from './server';

type RevisionInput={lot_id:string;grams:number;release_id:string};
export type BlendRevision={id:string;organization_id:string;batch_id:string;revision:number;expected_revision:number;reason:string;name:string;inputs_json:string;total_grams:number;created_by:string;created_at:string};
export type ProductionStage={id:string;batch_id:string;stage:string;note:string;created_by:string;created_at:string};
export type FinishedLot={id:string;batch_id:string;batch_revision:number;code:string;name:string;grams:number;notes:string;created_by:string;created_at:string};
const requireOperator=(u:User)=>{if(!hasRole(u,['ADMIN','OPERATOR']))throw new ApiError(403,'Chỉ Admin hoặc nhân viên vận hành được thực hiện thao tác này.');};
async function batch(db:Database,u:User,id:string){const b=await statement(db,'SELECT * FROM blend_batches WHERE id=? AND organization_id=?',id,u.organization_id).first<Batch>();if(!b)throw new ApiError(404,'Không tìm thấy mẻ trong tổ chức của bạn.');return b;}
export async function effectiveBlendData(db:Database,organizationId:string){
 const results=await db.batch([
  statement(db,`SELECT b.*,COALESCE(r.revision,0) revision,COALESCE(r.name,b.name) effective_name,COALESCE(r.total_grams,b.total_grams) effective_total_grams FROM blend_batches b LEFT JOIN blend_revisions r ON r.batch_id=b.id AND r.revision=(SELECT max(r2.revision) FROM blend_revisions r2 WHERE r2.batch_id=b.id) WHERE b.organization_id=? ORDER BY b.created_at DESC,b.rowid DESC`,organizationId),
  statement(db,`SELECT c.*,COALESCE((SELECT r.created_at FROM blend_revisions r WHERE r.batch_id=c.batch_id ORDER BY r.revision DESC LIMIT 1),(SELECT i.created_at FROM blend_inputs i WHERE i.batch_id=c.batch_id AND i.lot_id=c.lot_id)) created_at FROM operation_current_inputs c JOIN blend_batches b ON b.id=c.batch_id WHERE c.organization_id=? ORDER BY b.created_at,c.lot_id`,organizationId),
  statement(db,'SELECT * FROM blend_batches WHERE organization_id=? ORDER BY created_at DESC,rowid DESC',organizationId),
  statement(db,'SELECT * FROM blend_inputs WHERE organization_id=? ORDER BY rowid',organizationId),
 ]);
 return {batches:(results[0].results as (Batch&{revision:number;effective_name:string;effective_total_grams:number})[]).map(b=>({...b,original_name:b.name,original_total_grams:b.total_grams,name:b.effective_name,total_grams:b.effective_total_grams})),inputs:(results[1].results as (BlendInput&{organization_id:string})[]).map(i=>({...i,id:`${i.batch_id}:${i.lot_id}`})),original_batches:results[2].results as Batch[],original_inputs:results[3].results as BlendInput[]};
}
export async function operationsState(db:Database,u:User){const results=await db.batch([
 statement(db,`SELECT l.*,e.reason archive_reason,e.created_at archived_at FROM lots l JOIN operation_archived_lots a ON a.lot_id=l.id JOIN lot_lifecycle_events e ON e.lot_id=l.id AND e.rowid=(SELECT max(e2.rowid) FROM lot_lifecycle_events e2 WHERE e2.lot_id=l.id) WHERE l.organization_id=? ORDER BY e.rowid DESC`,u.organization_id),
 statement(db,'SELECT * FROM blend_revisions WHERE organization_id=? ORDER BY batch_id,revision DESC',u.organization_id),
 statement(db,'SELECT * FROM production_stages WHERE organization_id=? ORDER BY rowid',u.organization_id),
 statement(db,'SELECT * FROM finished_lots WHERE organization_id=? ORDER BY rowid DESC',u.organization_id),
 statement(db,'SELECT * FROM lot_lifecycle_events WHERE organization_id=? ORDER BY rowid DESC',u.organization_id),
 statement(db,'SELECT * FROM blend_batches WHERE organization_id=? ORDER BY created_at DESC,rowid DESC',u.organization_id),
 statement(db,'SELECT * FROM blend_inputs WHERE organization_id=? ORDER BY rowid',u.organization_id),
 ]);return {archived_lots:results[0].results,revisions:results[1].results,stages:results[2].results,finished:results[3].results,lifecycle:results[4].results,original_batches:results[5].results,original_inputs:results[6].results};}

async function adjust(db:Database,u:User,id:string,b:{reason?:unknown;name?:unknown;expected_revision?:unknown;inputs?:unknown}){
 const original=await batch(db,u,id);const reason=str(b.reason,'Lý do điều chỉnh',2000),name=b.name===undefined?null:str(b.name,'Tên mẻ',200);
 if(typeof b.expected_revision!=='number'||!Number.isSafeInteger(b.expected_revision)||b.expected_revision<0)throw new ApiError(400,'Phiên bản mẻ không hợp lệ. Vui lòng tải lại dữ liệu.');
 if(!Array.isArray(b.inputs)||!b.inputs.length||b.inputs.length>30)throw new ApiError(400,'Chọn từ 1 đến 30 lô đầu vào.');
 const prior=await statement(db,'SELECT * FROM blend_revisions WHERE batch_id=? AND organization_id=? ORDER BY revision DESC LIMIT 1',id,u.organization_id).first<BlendRevision>();
 if((prior?.revision??0)!==b.expected_revision)throw new ApiError(409,'Mẻ đã được điều chỉnh bởi người khác. Vui lòng tải lại dữ liệu.');
 const current=await statement(db,'SELECT * FROM operation_current_inputs WHERE batch_id=? AND organization_id=?',id,u.organization_id).all<RevisionInput>();
 const seen=new Set<string>();const inputs:RevisionInput[]=[];
 for(const item of b.inputs){if(!item||typeof item!=='object'||Array.isArray(item))throw new ApiError(400,'Mỗi đầu vào phải là một lô có mã và khối lượng hợp lệ.');const lotId=str(item.lot_id,'Lô nguyên liệu');if(seen.has(lotId))throw new ApiError(400,'Mỗi lô chỉ xuất hiện một lần.');seen.add(lotId);await getLot(db,u,lotId);const weight=grams(item.weight),old=current.results.find(i=>i.lot_id===lotId);let releaseId=old?.release_id;
  if(!old||weight>old.grams){const release=await statement(db,"SELECT id FROM release_decisions WHERE lot_id=? AND organization_id=? AND decision='RELEASED' ORDER BY rowid DESC LIMIT 1",lotId,u.organization_id).first<{id:string}>();releaseId=release?.id;}
  if(!releaseId)throw new ApiError(409,'Lô nguyên liệu chưa được phê duyệt sử dụng.');inputs.push({lot_id:lotId,grams:weight,release_id:releaseId});
 }
 const revision=b.expected_revision+1,rid=crypto.randomUUID();
 await statement(db,'INSERT INTO blend_revisions(id,organization_id,batch_id,revision,expected_revision,reason,name,inputs_json,total_grams,created_by) VALUES (?,?,?,?,?,?,?,?,?,?)',rid,u.organization_id,id,revision,b.expected_revision,reason,name??prior?.name??original.name,JSON.stringify(inputs),inputs.reduce((s,i)=>s+i.grams,0),u.id).run();return {id,revision};
}
export async function handleOperations(db:Database,u:User,r:Request,parts:string[]):Promise<Response|null>{
 const [resource,id,action]=parts;
 if(resource==='operations'&&parts.length===1&&r.method==='GET')return json(await operationsState(db,u));
 const lifecycle=resource==='lots'&&!!id&&['archive','restore'].includes(action)&&parts.length===3;
 const production=resource==='blends'&&!!id&&['adjust','stages','finished'].includes(action)&&parts.length===3;
 if(!lifecycle&&!production)return null;
 if(r.method!=='POST')throw new ApiError(405,'Thao tác này yêu cầu POST.');
 requireOperator(u);const b=await body(r);
 try{
  if(lifecycle){await getLot(db,u,id);await statement(db,'INSERT INTO lot_lifecycle_events(id,organization_id,lot_id,action,reason,actor_id) VALUES (?,?,?,?,?,?)',crypto.randomUUID(),u.organization_id,id,action==='archive'?'ARCHIVE':'RESTORE',str(b.reason,'Lý do',2000),u.id).run();return json({ok:true});}
  if(action==='adjust')return json(await adjust(db,u,id,b));
  await batch(db,u,id);const recordId=crypto.randomUUID();
  if(action==='stages'){const stage=str(b.stage,'Công đoạn',20);if(!['RECEIPT','BLENDING','DRYING','PACKING'].includes(stage))throw new ApiError(400,'Công đoạn không hợp lệ.');await statement(db,'INSERT INTO production_stages(id,organization_id,batch_id,stage,note,created_by) VALUES (?,?,?,?,?,?)',recordId,u.organization_id,id,stage,str(b.note,'Ghi nhận thực tế',2000),u.id).run();return json({id:recordId});}
  const code=str(b.code,'Mã thành phẩm',40).toUpperCase();if(!/^[A-Z0-9][A-Z0-9_-]*$/.test(code))throw new ApiError(400,'Mã chỉ gồm chữ Latin, số, dấu gạch nối hoặc gạch dưới.');
  const revision=await statement(db,'SELECT COALESCE(max(revision),0) revision FROM blend_revisions WHERE batch_id=? AND organization_id=?',id,u.organization_id).first<{revision:number}>();
  await statement(db,'INSERT INTO finished_lots(id,organization_id,batch_id,batch_revision,code,name,grams,notes,created_by) VALUES (?,?,?,?,?,?,?,?,?)',recordId,u.organization_id,id,revision?.revision??0,code,str(b.name,'Tên thành phẩm'),grams(b.weight),typeof b.notes==='string'?b.notes.trim().slice(0,2000):'',u.id).run();return json({id:recordId});
 }catch(error){if(error instanceof ApiError)throw error;const message=String(error);if(/ROLE_/.test(message))throw new ApiError(403,'Bạn không có quyền thực hiện thao tác này.');if(/REVISION_CONFLICT/.test(message))throw new ApiError(409,'Mẻ đã thay đổi. Vui lòng tải lại và thử lại.');if(/GATE_|LOT_ARCHIVED/.test(message))throw new ApiError(409,'Lô bổ sung chưa đủ điều kiện sử dụng hoặc đã lưu trữ. Kiểm tra QC, hồ sơ và phê duyệt.');if(/STOCK_EXCEEDED/.test(message))throw new ApiError(409,'Khối lượng vượt tồn kho hiện có.');if(/PRODUCTION_STARTED/.test(message))throw new ApiError(409,'Mẻ đã bắt đầu sản xuất và không thể điều chỉnh nguyên liệu.');if(/STAGE_/.test(message))throw new ApiError(409,'Ghi nhận lần lượt Tiếp nhận → Phối trộn → Sấy → Đóng gói trước khi tạo thành phẩm.');if(/MASS_BALANCE/.test(message))throw new ApiError(409,'Khối lượng thành phẩm vượt phần khối lượng còn lại của mẻ.');if(/LIFECYCLE_CONFLICT/.test(message))throw new ApiError(409,'Trạng thái lưu trữ đã thay đổi. Vui lòng tải lại.');if(/UNIQUE/.test(message))throw new ApiError(409,'Mã hoặc công đoạn đã tồn tại.');throw error;}
}
