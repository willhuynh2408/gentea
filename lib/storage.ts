export type DocumentBucket={
  get(key:string):Promise<{body:ReadableStream<Uint8Array>}|null>;
  put(key:string,value:Uint8Array,options?:{httpMetadata?:{contentType?:string}}):Promise<unknown>;
  delete(key:string):Promise<void>;
};
export type SqlResult<T=unknown>={success:true;results:T[];meta:{changes:number;duration?:number}};
export interface PreparedStatement{
  bind(...values:unknown[]):PreparedStatement;
  first<T=Record<string,unknown>>(column?:string):Promise<T|null>;
  all<T=Record<string,unknown>>():Promise<SqlResult<T>>;
  run<T=Record<string,unknown>>():Promise<SqlResult<T>>;
}
export interface Database{
  prepare(sql:string):PreparedStatement;
  batch<T=unknown>(statements:PreparedStatement[]):Promise<SqlResult<T>[]>;
  atomic?<T>(operation:(transaction:Database)=>Promise<T>):Promise<T>;
}
export type RuntimeBindings={DB?:Database;BUCKET?:DocumentBucket;GIU_ENVIRONMENT?:string};
