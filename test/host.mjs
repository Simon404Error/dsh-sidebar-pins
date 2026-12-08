import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { apply } from '../index.js';
const original=process.env.DSH_PROFILE_DIR;
const profile=path.join(os.tmpdir(),'host-test-'+randomUUID());
process.env.DSH_PROFILE_DIR=profile;
const id=createHash('sha256').update(path.resolve(profile).toLowerCase()).digest('hex').slice(0,20);
const file=path.join(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'state'),id+'.json');
let route,disposed=false;
const ctx={effect:fn=>fn(),connection:{fetch:{register:value=>{route=value;return()=>{disposed=true;};}}}};
const request=(body,contentType='application/json')=>new Request('http://127.0.0.1:6479/api/local-sidebar-pins',{
 method:'POST',headers:{'content-type':contentType},body:typeof body==='string'?body:JSON.stringify(body),
});
try {
 assert.equal(fs.existsSync(file),false);
 apply(ctx);assert.deepEqual(route.methods,['GET','POST']);assert.equal(route.requestBody,'buffered');
 let response=await route.fetch(new Request('http://127.0.0.1:6479/api/local-sidebar-pins'));
 assert.deepEqual(await response.json(),{initialized:false,unpinned:[]});
 response=await route.fetch(request({changes:[{id:'tasks',pinned:false}]}));
 assert.equal(response.status,200);assert.deepEqual((await response.json()).unpinned,['tasks']);
 apply(ctx);
 response=await route.fetch(new Request('http://127.0.0.1:6550/api/local-sidebar-pins'));
 assert.deepEqual(await response.json(),{initialized:true,unpinned:['tasks']});
 assert.equal((await route.fetch(request('invalid-json'))).status,400);
 assert.equal((await route.fetch(request({changes:[{id:'plugins',pinned:false}]}))).status,400);
 assert.equal((await route.fetch(request('{}','text/plain'))).status,415);
 assert.equal((await route.fetch(request(' '.repeat(65537)))).status,413);
 assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')).unpinned,['tasks']);
 console.log(JSON.stringify({hostHandler:'passed',fileRestore:'passed',changedPort:'passed',invalidRequests:'passed',scope:'Production handler and filesystem with registration fixture; live authentication boundary verified from DSH source'}));
} finally {
 if(original===undefined)delete process.env.DSH_PROFILE_DIR;else process.env.DSH_PROFILE_DIR=original;
 assert.equal(path.basename(file),id+'.json');
 if(fs.existsSync(file))fs.unlinkSync(file);
}
