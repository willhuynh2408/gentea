import type {Client,InValue,ResultSet,Transaction,Value} from '@libsql/client';
import {ApiError} from './server';
import type {Database,PreparedStatement,SqlResult} from './storage';

const unavailable=()=>new ApiError(503,'Không thể kết nối cơ sở dữ liệu. Vui lòng thử lại hoặc liên hệ quản trị viên.');
const rolledBack=(message:string)=>Object.assign(new Error(message),{confirmedRollback:true});
// Only application-owned identifiers may leave the database boundary.
const guards=new Set([
  'ROLE_QC','ROLE_DOCUMENT','VERIFY_SEPARATELY','ROLE_VERIFY','ROLE_RELEASE',
  'INVALID_DECISION','GATE_NOT_READY','ROLE_BLEND','GATE_NOT_RELEASED',
  'STOCK_EXCEEDED','BATCH_TOTAL','HISTORY_IMMUTABLE','GATE_POLICY',
  'QC_POLICY_VERSION','QC_RESULT_INVALID','QC_CRITERIA_REQUIRED',
  'POLICY_VERSION_CONFLICT','LAST_ADMIN','ROLE_LIFECYCLE','REASON_REQUIRED',
  'LIFECYCLE_CONFLICT','LOT_ARCHIVED','ROLE_REVISION','REVISION_CONFLICT',
  'PRODUCTION_STARTED','INVALID_REVISION_INPUT','DUPLICATE_REVISION_INPUT',
  'GATE_REVISION_TENANT','GATE_POLICY_NOT_READY','GATE_REVISION_NOT_RELEASED',
  'ROLE_PRODUCTION','STAGE_ORDER','BATCH_INCOMPLETE','ROLE_FINISHED',
  'STAGE_PACKING_REQUIRED','MASS_BALANCE_EXCEEDED','INTAKE_CONFLICT',
  'ROLE_INTAKE','INTAKE_LOT','ROLE_MUTATION_CHANGED','INTAKE_SUPPLIER_INACTIVE',
  'CONTROL_LOT_NOT_FOUND','ROLE_CONTROL','CONTROL_PENDING',
  'GATE_MANAGED_LOT','ROLE_MANAGED_QC','GATE_MANAGED_POLICY','STOCK_MANAGED_LOT','GATE_MANAGED_ASSET',
]);

function databaseError(error:unknown):Error{
  if(error&&typeof error==='object'&&'code' in error&&typeof error.code==='string'){
    const message=error instanceof Error?error.message:'';
    if(error.code==='TRANSACTION_ACTIVE'||error.code.startsWith('SQLITE_BUSY')||error.code.startsWith('SQLITE_LOCKED')){
      return new ApiError(409,'Dữ liệu đang được cập nhật. Hãy tải lại hồ sơ trước khi thử lại.');
    }
    if(error.code.startsWith('SQLITE_CONSTRAINT')){
      const guard=message.match(/\b[A-Z][A-Z0-9_]+\b/g)?.find(token=>guards.has(token));
      if(guard)return rolledBack(guard);
      const constraint=message.match(/\b(?:UNIQUE|NOT NULL) constraint failed: [A-Za-z_]\w*\.[A-Za-z_]\w*(?:, [A-Za-z_]\w*\.[A-Za-z_]\w*)*/)?.[0]
        ??message.match(/\bCHECK constraint failed: [A-Za-z_]\w*\b/)?.[0]
        ??message.match(/\bFOREIGN KEY constraint failed\b/)?.[0];
      if(constraint)return rolledBack(constraint);
    }
    // Integration authorization deliberately uses SQLite's JSON validation failure.
    if(error.code==='SQLITE_ERROR'&&/\bmalformed JSON\b/.test(message))return rolledBack('malformed JSON');
  }
  return unavailable();
}

function binding(value:unknown):InValue{
  if(value===null||typeof value==='string'||typeof value==='boolean'||typeof value==='bigint')return value;
  if(typeof value==='number'&&Number.isFinite(value))return value;
  if(value instanceof ArrayBuffer)return value.slice(0);
  if(ArrayBuffer.isView(value))return new Uint8Array(value.buffer,value.byteOffset,value.byteLength).slice();
  throw new TypeError('Unsupported database parameter type.');
}

function output(value:Value):Value{
  if(typeof value==='bigint'){
    const number=Number(value);
    if(!Number.isSafeInteger(number))throw unavailable();
    return number;
  }
  return value;
}

function result<T>(source:ResultSet):SqlResult<T>{
  // SDK rows also expose positional fields; API consumers receive named columns only.
  const results=source.rows.map(row=>Object.fromEntries(source.columns.map((column,index)=>[column,output(row[index])])) as T);
  return {success:true,results,meta:{changes:source.rowsAffected}};
}

class SqlStatement implements PreparedStatement{
  constructor(readonly owner:LibsqlDatabase,readonly sql:string,readonly args:InValue[]=[]){ }
  bind(...values:unknown[]):PreparedStatement{return new SqlStatement(this.owner,this.sql,values.map(binding));}
  async first<T=Record<string,unknown>>(column?:string):Promise<T|null>{
    const row=(await this.all<Record<string,unknown>>()).results[0];
    if(!row)return null;
    if(column===undefined)return row as T;
    if(!Object.hasOwn(row,column))throw new Error('Database result column was not found.');
    return row[column] as T;
  }
  all<T=Record<string,unknown>>():Promise<SqlResult<T>>{return this.owner.execute<T>(this);}
  run<T=Record<string,unknown>>():Promise<SqlResult<T>>{return this.all<T>();}
}

class LibsqlDatabase implements Database{
  constructor(private readonly client:Client,private readonly transaction?:Transaction){ }
  prepare(sql:string):PreparedStatement{return new SqlStatement(this,sql);}
  async execute<T>(statement:SqlStatement):Promise<SqlResult<T>>{
    try{return result<T>(await (this.transaction??this.client).execute({sql:statement.sql,args:statement.args}));}
    catch(error){throw databaseError(error);}
  }
  async batch<T=unknown>(statements:PreparedStatement[]):Promise<SqlResult<T>[]>{
    if(!statements.length)return [];
    const queries=statements.map(statement=>{
      if(!(statement instanceof SqlStatement)||statement.owner!==this)throw new Error('Batch statements must belong to the same database.');
      return {sql:statement.sql,args:statement.args};
    });
    // One client call owns the transaction. A failed write is never retried.
    try{return (await (this.transaction?this.transaction.batch(queries):this.client.batch(queries,'write'))).map(source=>result<T>(source));}
    catch(error){throw databaseError(error);}
  }
  async atomic<T>(operation:(transaction:Database)=>Promise<T>):Promise<T>{
    if(this.transaction)return operation(this);
    let transaction:Transaction;
    try{transaction=await this.client.transaction('write');}catch(error){throw databaseError(error);}
    try{
      const value=await operation(new LibsqlDatabase(this.client,transaction));
      try{await transaction.commit();}catch(error){throw databaseError(error);}
      return value;
    }catch(error){
      try{await transaction.rollback();}catch{ /* Preserve the original failure. */ }
      throw error;
    }finally{transaction.close();}
  }
}

export function createLibsqlDatabase(client:Client):Database{return new LibsqlDatabase(client);}
