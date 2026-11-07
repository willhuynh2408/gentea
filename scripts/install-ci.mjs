import {spawnSync} from 'node:child_process';
if(!process.env.npm_execpath)throw new Error('Run this installer with npm run install:ci.');
const result=spawnSync(process.execPath,[process.env.npm_execpath,'ci',...process.argv.slice(2)],{stdio:'inherit'});
if(result.error)throw result.error;
process.exit(result.status??1);
