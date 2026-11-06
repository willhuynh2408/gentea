import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import ts from 'typescript';
const cache=new Map();
export async function moduleURL(file){file=resolve(file);if(cache.has(file))return cache.get(file);let source=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;for(const match of [...source.matchAll(/from\s+['"](\.[^'"]+)['"]/g)]){const target=resolve(dirname(file),match[1]+(match[1].endsWith('.ts')?'':'.ts'));source=source.replace(match[0],`from '${await moduleURL(target)}'`);}const url='data:text/javascript;base64,'+Buffer.from(source).toString('base64');cache.set(file,url);return url;}
export async function loadTS(file){return import(await moduleURL(file));}
