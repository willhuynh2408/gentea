import {AsyncLocalStorage} from 'node:async_hooks';
import {createClient} from '@libsql/client/http';
import {ApiError} from './server';
import {createLibsqlDatabase} from './libsql-database';
import {createPrivateBlobBucket} from './vercel-blob';
import type {Database,RuntimeBindings} from './storage';

const bindings=new AsyncLocalStorage<RuntimeBindings>();
let cached:{url:string;token:string;database:Database}|undefined;
export function runWithRuntimeBindings<T>(env:RuntimeBindings,run:()=>T):T{return bindings.run(env,run);}
const configurationError=()=>new ApiError(503,'Cấu hình database hoặc kho hồ sơ chưa đầy đủ hay không hợp lệ. Vui lòng liên hệ quản trị viên.');
export function getRuntimeBindings():RuntimeBindings{
  const trusted=bindings.getStore();if(trusted)return trusted;
  const env=process.env,result:RuntimeBindings={GIU_ENVIRONMENT:env.GIU_ENVIRONMENT};
  const url=env.TURSO_DATABASE_URL,token=env.TURSO_AUTH_TOKEN;
  if(url||token){
    if(!url||!token||/[\r\n]/.test(token))throw configurationError();
    let parsed:URL;try{parsed=new URL(url);}catch{throw configurationError();}
    if(!['libsql:','https:'].includes(parsed.protocol)||!parsed.hostname||parsed.username||parsed.password||parsed.search||parsed.hash)throw configurationError();
    if(!cached||cached.url!==url||cached.token!==token){
      try{cached={url,token,database:createLibsqlDatabase(createClient({url,authToken:token,intMode:'number'}))};}catch{throw configurationError();}
    }
    result.DB=cached.database;
  }
  if(env.BLOB_READ_WRITE_TOKEN)result.BUCKET=createPrivateBlobBucket(env.BLOB_READ_WRITE_TOKEN);
  return result;
}
