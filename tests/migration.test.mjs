import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
import {unstable_splitSqlQuery} from 'wrangler';
test('migration executes through the deployment SQL splitter, including compound triggers',()=>{
 const db=new DatabaseSync(':memory:');
 for(const name of readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort())for(const query of unstable_splitSqlQuery(readFileSync(`drizzle/${name}`,'utf8')))db.exec(query);
 db.close();
});
