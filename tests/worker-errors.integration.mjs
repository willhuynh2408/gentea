import assert from 'node:assert/strict';
const base=process.env.TEST_BASE_URL??'http://127.0.0.1:8787';
const login=await fetch(base+'/api/session',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({role:'OPERATOR'})});
assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];await login.text();
for(let i=0;i<8;i++){
 const response=await fetch(base+'/api/lots/forbidden/qc',{method:'POST',headers:{Origin:base,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify({moisture:5.5,sensory:true,contaminants:true,note:'Permission test'})});
 const text=await response.text();assert.equal(response.status,403,`Repeated denied request ${i}: ${text}`);
}
console.log('PASS: 8 consecutive denied JSON writes preserve HTTP connections and return 403.');
