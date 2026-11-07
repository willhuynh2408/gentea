import assert from 'node:assert/strict';

const base=process.env.TEST_BASE_URL??'http://127.0.0.1:8790';
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(base).hostname),'Run this no-storage smoke test against a local Next.js server.');
let checks=0;
for(const path of ['/','/about','/solution','/login','/dashboard','/lots','/lots/new','/quality-control','/release-gate','/blending','/blending/new','/production','/traceability','/reports','/settings','/suppliers','/users','/notifications','/history','/integrations','/offline','/account','/trace/missing','/supplier-portal/missing']){
 const response=await fetch(base+path),html=await response.text();assert.equal(response.status,200,path);assert.match(html,/<html[^>]+lang="vi"/,path);checks++;
}
const redirect=await fetch(base+'/demo',{redirect:'manual'});await redirect.text();assert.equal(redirect.status,307);assert.equal(redirect.headers.get('location'),'/login');checks++;
for(const [path,method,payload] of [['/api/state','GET'],['/api/auth/register','POST',{name:'Not stored'}],['/api/session','POST',{role:'ADMIN'}]]){
 const response=await fetch(base+path,{method,headers:{Origin:base,...(payload?{'Content-Type':'application/json'}:{})},body:payload?JSON.stringify(payload):undefined});assert.equal(response.status,503);const body=await response.json();assert.match(body.error,/cấu hình/i);assert.doesNotMatch(JSON.stringify(body),/cloudflare:workers|Cannot find module|stack/);checks++;
}
console.log(`PASS: ${checks} Next.js production HTTP checks; no-storage API fails safely with 503.`);
