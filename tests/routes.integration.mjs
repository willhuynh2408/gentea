import assert from 'node:assert/strict';
const base=process.env.TEST_BASE_URL??'http://127.0.0.1:5173';
const paths=['/','/about','/solution','/demo','/login','/dashboard','/lots','/lots/new','/quality-control','/release-gate','/blending','/blending/new','/traceability','/reports','/settings','/suppliers','/users','/notifications','/history','/production','/integrations','/offline','/account','/trace/missing','/supplier-portal/missing'];
for(const path of paths){const response=await fetch(base+path);const html=await response.text();assert.equal(response.status,200,path);assert.match(response.headers.get('content-type')??'',/text\/html/,path);assert.match(html,/<html[^>]+lang="vi"/,path);assert.doesNotMatch(html,/"password_hash"|"token_hash"/,path);}
const unauthenticated=await fetch(base+'/api/state');assert.equal(unauthenticated.status,401);await unauthenticated.text();
console.log(`PASS: ${paths.length} SSR route responses and unauthenticated API isolation. This does not verify visual layout or browser interaction.`);
