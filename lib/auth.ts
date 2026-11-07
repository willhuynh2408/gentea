import type {Database} from './storage';
import {ApiError,audit,statement,str,newSession,logout,mutationGuard} from './server';
import {hasRole,isRole,type User,type Role,type JsonObject} from './types';

const hex=(a:Uint8Array)=>Array.from(a).map(b=>b.toString(16).padStart(2,'0')).join('');
function email(value:unknown){const s=str(value,'Email',254).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))throw new ApiError(400,'Địa chỉ email không hợp lệ.');return s;}
function password(value:unknown){if(typeof value!=='string'||value.length<12||value.length>128)throw new ApiError(400,'Mật khẩu phải có từ 12 đến 128 ký tự.');return value;}
async function derive(value:string,salt:Uint8Array){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(value),'PBKDF2',false,['deriveBits']);return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new Uint8Array(salt),iterations:100000},key,256)));}
async function encodePassword(value:string){const salt=crypto.getRandomValues(new Uint8Array(16));return `pbkdf2$100000$${hex(salt)}$${await derive(value,salt)}`;}
async function verifyPassword(value:string,encoded:string){const [algorithm,iterations,saltHex,expected]=encoded.split('$');if(algorithm!=='pbkdf2'||iterations!=='100000'||!saltHex||!expected)return false;const salt=new Uint8Array(saltHex.match(/../g)!.map(x=>parseInt(x,16)));const actual=await derive(value,salt);let difference=actual.length^expected.length;for(let i=0;i<actual.length;i++)difference|=actual.charCodeAt(i)^(expected.charCodeAt(i)||0);return difference===0;}

export async function register(db:Database,r:Request,b:JsonObject){
 const name=str(b.name,'Họ tên',100),organization=str(b.organization,'Tên tổ chức',150),address=email(b.email),encoded=await encodePassword(password(b.password));
 const org=crypto.randomUUID(),id=crypto.randomUUID();const u={id,organization_id:org} as User;
 try{await db.batch([
   statement(db,'INSERT INTO organizations(id,name,is_demo) VALUES (?,?,0)',org,organization),
   statement(db,'INSERT INTO users(id,organization_id,name,role,email,password_hash) VALUES (?,?,?,?,?,?)',id,org,name,'ADMIN',address,encoded),
   audit(db,u,'organization',org,'Khởi tạo tổ chức và tài khoản quản trị',null,{name:organization}),
 ]);}catch(e){if(String(e).includes('unique_user_email')||String(e).includes('users.email'))throw new ApiError(409,'Không thể đăng ký bằng địa chỉ này. Vui lòng dùng email khác hoặc đăng nhập.');throw e;}
 return newSession(db,r,id);
}
export async function login(db:Database,r:Request,b:JsonObject){
 const address=email(b.email);if(typeof b.password!=='string'||b.password.length>128)throw new ApiError(401,'Email hoặc mật khẩu không đúng.');
 const digest=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(address))));
 const bucket=Math.floor(Date.now()/900000),key=`${bucket}:${digest}`;
 const attempts=await statement(db,'INSERT INTO login_attempts(id,attempts) VALUES (?,1) ON CONFLICT(id) DO UPDATE SET attempts=attempts+1 RETURNING attempts',key).first<{attempts:number}>();
 if((attempts?.attempts??0)>10)throw new ApiError(429,'Quá nhiều lần đăng nhập. Vui lòng thử lại sau 15 phút.');
 const u=await statement(db,'SELECT id,password_hash FROM users WHERE email=? AND active=1',address).first<{id:string;password_hash:string}>();
 const dummy='pbkdf2$100000$00000000000000000000000000000000$'+'0'.repeat(64);
 const valid=await verifyPassword(b.password,u?.password_hash??dummy);
 if(!u||!valid)throw new ApiError(401,'Email hoặc mật khẩu không đúng.');
 await db.batch([statement(db,'DELETE FROM login_attempts WHERE id=?',key),statement(db,'DELETE FROM login_attempts WHERE id<?',`${bucket}:`)]);
 return newSession(db,r,u.id,u.password_hash);
}
export async function createUser(db:Database,u:User,b:JsonObject){
 if(!hasRole(u,['ADMIN']))throw new ApiError(403,'Chỉ quản trị viên được quản lý nhân sự.');
 if(u.is_demo)throw new ApiError(403,'Không tạo tài khoản thật trong không gian minh họa.');
 const name=str(b.name,'Họ tên',100),address=email(b.email);const candidateRoles:unknown[]=Array.isArray(b.roles)?[...new Set<unknown>(b.roles)]:[b.role];if(!candidateRoles.length||!candidateRoles.every(isRole))throw new ApiError(400,'Vai trò không hợp lệ.');const roles:Role[]=candidateRoles;const role:Role=roles.includes('ADMIN')?'ADMIN':roles.includes('QC')?'QC':'OPERATOR';
 const encoded=await encodePassword(password(b.password)),id=crypto.randomUUID();
 try{await db.batch([mutationGuard(db,u,['ADMIN']),statement(db,'INSERT INTO users(id,organization_id,name,role,roles_json,email,password_hash) VALUES (?,?,?,?,?,?,?)',id,u.organization_id,name,role,JSON.stringify(roles),address,encoded),audit(db,u,'user',id,'Tạo tài khoản nhân sự',null,{name,email:address,role,roles})]);}catch(e){if(String(e).includes('users.email'))throw new ApiError(409,'Địa chỉ email đã được sử dụng.');throw e;}
 return {id};
}
export async function changePassword(db:Database,r:Request,u:User,b:JsonObject){
 if(u.is_demo)throw new ApiError(403,'Tài khoản minh họa không sử dụng mật khẩu.');
 if(typeof b.current_password!=='string'||b.current_password.length>128)throw new ApiError(401,'Mật khẩu hiện tại không đúng.');
 const account=await statement(db,'SELECT password_hash FROM users WHERE id=?',u.id).first<{password_hash:string}>();
 if(!account||!await verifyPassword(b.current_password,account.password_hash))throw new ApiError(401,'Mật khẩu hiện tại không đúng.');
 const encoded=await encodePassword(password(b.new_password));
 const results=await db.batch([
   statement(db,'UPDATE users SET password_hash=? WHERE id=? AND organization_id=? AND password_hash=?',encoded,u.id,u.organization_id,account.password_hash),
   statement(db,'DELETE FROM sessions WHERE user_id=? AND EXISTS(SELECT 1 FROM users WHERE id=? AND password_hash=?)',u.id,u.id,encoded),
   statement(db,"INSERT INTO audit_logs(id,organization_id,entity_type,entity_id,action,actor_id) SELECT ?,?,'user',?,'Đổi mật khẩu và đăng xuất tất cả phiên',? FROM users WHERE id=? AND password_hash=?",crypto.randomUUID(),u.organization_id,u.id,u.id,u.id,encoded),
 ]);
 if(results[0].meta.changes!==1)throw new ApiError(409,'Mật khẩu đã được đổi trong một phiên khác. Vui lòng đăng nhập lại.');
 return logout(db,r);
}
