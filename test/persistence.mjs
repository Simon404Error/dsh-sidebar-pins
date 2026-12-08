import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createPersistence, InvalidPins } from '../persistence.js';
const here=os.tmpdir();
if(process.argv[2]==='child') {
 const state=createPersistence(process.argv[3]).snapshot();
 assert.deepEqual(state,{initialized:true,unpinned:['tasks','future-panel']});
 console.log('fresh-process-restore-ok');
} else {
 const root=fs.mkdtempSync(path.join(here,'test-owned-'));
 let tests=0;
 try {
  const file=path.join(root,'nested','pins.json');
  const store=createPersistence(file);
  assert.deepEqual(store.snapshot(),{initialized:false,unpinned:[]});tests++;
  store.update([{id:'tasks',pinned:false},{id:'future-panel',pinned:false}]);
  assert.equal(fs.existsSync(file),true);tests++;
  const child=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'child',file],{encoding:'utf8',env:{...process.env,ELECTRON_RUN_AS_NODE:'1'}});
  assert.equal(child.status,0,child.stderr);assert.match(child.stdout,/fresh-process-restore-ok/);tests++;
  store.update([{id:'tasks',pinned:true},{id:'future-panel',pinned:true}]);
  assert.deepEqual(createPersistence(file).snapshot(),{initialized:true,unpinned:[]});tests++;
  assert.throws(()=>store.update([{id:'plugins',pinned:false}]),InvalidPins);
  assert.throws(()=>store.update([{id:'tasks',pinned:'false'}]),InvalidPins);
  assert.throws(()=>store.update(Array.from({length:257},(_,i)=>({id:'id'+i,pinned:false}))),InvalidPins);tests++;
  fs.writeFileSync(file,'invalid-json');
  assert.throws(()=>createPersistence(file));assert.equal(fs.readFileSync(file,'utf8'),'invalid-json');tests++;
  console.log(JSON.stringify({persistenceTests:tests,result:'passed',freshProcess:true}));
 } finally {
  assert.ok(path.resolve(root).startsWith(path.resolve(here)+path.sep+'test-owned-'));
  fs.rmSync(root,{recursive:true});
 }
}
