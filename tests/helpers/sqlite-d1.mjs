export function sqliteD1(sqlite){
 function prepare(query,args=[]){
  return {query,args,bind(...values){return prepare(query,values);},async first(){return sqlite.prepare(query).get(...args)??null;},async all(){return {results:sqlite.prepare(query).all(...args)};},async run(){return {meta:{changes:sqlite.prepare(query).run(...args).changes},results:[]};}};
 }
 return {prepare,async batch(items){
  sqlite.exec('BEGIN IMMEDIATE');
  try{const results=items.map(s=>{const q=sqlite.prepare(s.query);return q.columns().length?{results:q.all(...s.args),meta:{changes:0}}:{results:[],meta:{changes:q.run(...s.args).changes}};});sqlite.exec('COMMIT');return results;}
  catch(error){sqlite.exec('ROLLBACK');throw error;}
 }};
}
