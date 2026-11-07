import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
test('SQLite migrations retain complete compound triggers without a platform-specific splitter',()=>{
 const db=new DatabaseSync(':memory:');
 for(const name of readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort())db.exec(readFileSync(`drizzle/${name}`,'utf8'));
 db.close();
});
