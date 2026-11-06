import type {FinishedLot,ProductionStage,BlendRevision} from './operations';
export type Role = 'ADMIN' | 'QC' | 'OPERATOR';
export type User = { id:string; name:string; role:Role;roles?:Role[];active?:number; organization_id:string; organization_name:string; is_demo:number;email?:string|null };
export type Lot = { id:string; organization_id:string; code:string; tea_type:string; supplier:string; origin:string; received_at:string; initial_grams:number; available_grams:number; qc_status:string; release_status:string; hold_reason:string; created_by:string; created_at:string; updated_at:string;archived?:boolean|number };
export type Document = { id:string; lot_id:string; name:string;document_type?:string; mime:string; size:number; verified:number; uploaded_by:string; verified_by:string|null; created_at:string };
export type QC = { id:string; lot_id:string; moisture:number; sensory:number; contaminants:number; result:string; note:string;policy_version?:number;extra_results?:string; checked_by:string; created_at:string };
export type Decision = { id:string; lot_id:string; decision:string; reason:string; decided_by:string; created_at:string };
export type Batch = { id:string; code:string; name:string; produced_on:string; note:string; total_grams:number; created_by:string; created_at:string;revision?:number };
export type BlendInput = { id:string; batch_id:string; lot_id:string; grams:number; release_id:string; created_at:string };
export type Audit = { id:string; entity_type:string; entity_id:string; action:string; actor_id:string; actor_name:string; previous_value:string|null; new_value:string|null; created_at:string };
export type AppData = { user:User; lots:Lot[]; documents:Document[]; checks:QC[]; decisions:Decision[]; batches:Batch[]; inputs:BlendInput[]; audit:Audit[]; users:{id:string;name:string;role:Role}[];policy?:Policy;finished?:FinishedLot[];stages?:ProductionStage[];revisions?:BlendRevision[];original_inputs?:BlendInput[];original_batches?:Batch[] };
export type GateItem = { label:string; ok:boolean; reason:string };
export type QCCriterion={id:string;label:string;kind:'boolean'|'number';max?:number;required:boolean};
export type Policy={moisture_max:number;required_document_types:string[];criteria:QCCriterion[];version:number};
export const defaultPolicy:Policy={moisture_max:7,required_document_types:['SOURCE'],criteria:[],version:1};
export function hasRole(user:Pick<User,'role'|'roles'>,allowed:Role[]){return allowed.some(r=>(user.roles?.length?user.roles:[user.role]).includes(r));}
export function gate(lot:Lot, documents:Document[],policy:Policy=defaultPolicy):GateItem[] {
  const docs=documents.filter(d=>d.lot_id===lot.id);
  return [
    {label:'Thông tin nguồn gốc đầy đủ',ok:!!lot.supplier.trim()&&!!lot.origin.trim(),reason:'Bổ sung nhà cung cấp và vùng nguyên liệu.'},
    {label:'Hồ sơ bắt buộc đã được xác minh',ok:policy.required_document_types.every(t=>docs.some(d=>(d.document_type??'SOURCE')===t&&d.verified===1))&&docs.every(d=>d.verified===1),reason:docs.length?'Thiếu loại hồ sơ bắt buộc hoặc còn hồ sơ chưa được QC xác minh.':'Chưa có hồ sơ nguồn gốc.'},
    {label:'Kết quả kiểm tra QC đạt yêu cầu',ok:lot.qc_status==='PASSED',reason:lot.qc_status==='FAILED'?'Kết quả QC mới nhất không đạt.':'Chưa ghi nhận kết quả QC đạt yêu cầu.'},
    {label:'Không có quyết định giữ/lưu trữ lô',ok:!lot.hold_reason&&!lot.archived,reason:lot.archived?'Lô đã được lưu trữ.':lot.hold_reason||'Không có cảnh báo chặn.'},
    {label:'Còn khối lượng khả dụng',ok:lot.available_grams>0,reason:'Lô đã hết khối lượng khả dụng.'},
  ];
}

export type JsonObject=Record<string,unknown>;
export function isRole(value:unknown):value is Role{return value==='ADMIN'||value==='QC'||value==='OPERATOR';}
export type OrganizationSettingsRow={moisture_max:number;required_document_types:string;criteria:string;version:number};
export type Supplier={id:string;organization_id:string;name:string;region:string;contact_information:string;active:number};
export type PortalToken={id:string;organization_id:string;supplier_id:string;token_hash:string;revoked:number;expires_at:string;created_by:string;name:string;region:string};
export type SupplierIntake={id:string;organization_id:string;supplier_id:string;code:string;tea_type:string;origin:string;received_at:string;weight_grams:number;status:'PENDING'|'ACCEPTED'|'REJECTED';created_at:string;decision_reason:string;lot_id:string|null;note:string};
export type TraceShare={id:string;organization_id:string;entity_type:'lot'|'batch'|'finished';entity_id:string;revoked:number;token_hash:string};
