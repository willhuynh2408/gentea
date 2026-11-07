import {get,put,del} from '@vercel/blob';
import {ApiError} from './server';
import type {DocumentBucket} from './storage';

type BlobSdk=Pick<typeof import('@vercel/blob'),'get'|'put'|'del'>;
// A failed response may follow a completed upload; never replay writes blindly.
process.env.VERCEL_BLOB_RETRIES='0';
const unavailable=()=>new ApiError(503,'Không thể kết nối kho hồ sơ. Vui lòng thử lại hoặc liên hệ quản trị viên.');
function pathname(key:string){
  if(!key||key.includes('\\')||key.includes(':')||key.split('/').some(part=>!part||part==='.'||part==='..'))throw unavailable();
  return key;
}
export function createPrivateBlobBucket(token:string,sdk:BlobSdk={get,put,del}):DocumentBucket{
  return {
    async get(key){try{const result=await sdk.get(pathname(key),{access:'private',token,useCache:false});if(!result)return null;if(result.statusCode!==200||!result.stream)throw unavailable();return {body:result.stream};}catch{throw unavailable();}},
    async put(key,bytes,options){try{await sdk.put(pathname(key),new Blob([new Uint8Array(bytes)]),{access:'private',token,addRandomSuffix:false,allowOverwrite:false,multipart:false,contentType:options?.httpMetadata?.contentType});}catch{throw unavailable();}},
    async delete(key){try{await sdk.del(pathname(key),{token});}catch{throw unavailable();}},
  };
}
