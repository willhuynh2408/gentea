import {readFileSync,appendFileSync} from 'node:fs';
const path='drizzle/0003_premium_bromley.sql';
if(readFileSync(path,'utf8').includes('COMPLETION_GUARDS'))throw new Error('Guards already assembled; append a new migration for later changes.');
const names=['qc_role','document_org','document_verify','release_guard','batch_role','input_gate'];
const original=readFileSync('db/invariants.sql','utf8').split('--> statement-breakpoint');
const roleGuards=names.map(name=>{
 let sql=original.find(s=>s.includes(`CREATE TRIGGER ${name} `));if(!sql)throw new Error(name);
 sql=sql.replace(/u\.role IN \(([^)]+)\)/g,(_,allowed)=>`(u.active=1 AND (u.role IN (${allowed}) OR EXISTS(SELECT 1 FROM json_each(u.roles_json) WHERE value IN (${allowed}))))`);
 sql=sql.replace(/(?<![\w.])role IN \(([^)]+)\)/g,(_,allowed)=>`(active=1 AND (role IN (${allowed}) OR EXISTS(SELECT 1 FROM json_each(roles_json) WHERE value IN (${allowed}))))`);
 if(name==='document_org')sql=sql.replace('u.organization_id=l.organization_id','u.organization_id=l.organization_id AND u.active=1');
 return `DROP TRIGGER ${name};\n--> statement-breakpoint\n${sql.trim()}`;
}).join('\n--> statement-breakpoint\n');
const intakes=`CREATE TRIGGER intake_decision_guard BEFORE UPDATE OF status ON supplier_intakes BEGIN
 SELECT RAISE(ABORT,'INTAKE_CONFLICT') WHERE OLD.status<>'PENDING' OR NEW.status NOT IN ('ACCEPTED','REJECTED');
 SELECT RAISE(ABORT,'ROLE_INTAKE') WHERE NOT EXISTS(SELECT 1 FROM users u WHERE u.id=NEW.decided_by AND u.organization_id=NEW.organization_id AND u.active=1 AND (u.role IN ('ADMIN','OPERATOR') OR EXISTS(SELECT 1 FROM json_each(u.roles_json) WHERE value IN ('ADMIN','OPERATOR'))));
 SELECT RAISE(ABORT,'INTAKE_LOT') WHERE NEW.status='ACCEPTED' AND NOT EXISTS(SELECT 1 FROM lots l WHERE l.id=NEW.lot_id AND l.organization_id=NEW.organization_id);
END;`;
const all=['-- COMPLETION_GUARDS',roleGuards,readFileSync('db/policy-guards.sql','utf8'),readFileSync('db/operations-guards.sql','utf8'),intakes].join('\n--> statement-breakpoint\n').replace(/=CASE/g,'= CASE').replace(/<>CASE/g,'<> CASE');
appendFileSync(path,'\n--> statement-breakpoint\n'+all+'\n');
console.log('Appended full policy, multi-role, lifecycle, production and intake guards to unapplied migration.');
