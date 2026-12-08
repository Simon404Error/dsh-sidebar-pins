const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const code = fs.readFileSync(require('node:path').join(__dirname, '..', 'client.js'), 'utf8');
const settle = async () => { for (let i=0;i<12;i++) await new Promise(resolve=>setImmediate(resolve)); };
function pins(initial=[]) {
 let values=[...initial]; const listeners=new Set();
 const source={getSnapshot:()=>values,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);}};
 return {source,listeners,setPinned:(id,pinned)=>{
  if(id==='plugins'||pinned!==values.includes(id)) return;
  values=pinned?values.filter(x=>x!==id):[...values,id];
  for(const fn of [...listeners])fn();
 }};
}
function backend(initial=[],initialized=false) {
 const state={unpinned:new Set(initial),initialized,posts:[],failNext:false,holdGet:null};
 state.fetch=async(url,options)=>{
  if(options.method==='POST') {
   const body=JSON.parse(options.body);
   if(state.failNext){state.failNext=false;throw new Error('Simulated network error');}
   state.posts.push(body);
   for(const {id,pinned} of body.changes)pinned?state.unpinned.delete(id):state.unpinned.add(id);
   state.initialized=true;
  } else if(state.holdGet) await state.holdGet;
  const result={initialized:state.initialized,unpinned:[...state.unpinned]};
  return {ok:true,json:async()=>result};
 };
 return state;
}
function mount(api,initial=[],base='http://127.0.0.1:6479/') {
 let plugin,cleanup,disposed=false;
 const timers=new Map();let timerId=0;
 const warnings=[]; const changes=new Set(); let model=pins(initial);
 // The shipped registry stores injection separately from the options metadata.
 const entry=()=>({options:{},inject:()=>({hooks:{entryPins:model.source},setPinned:model.setPinned})});
 const sandbox={window:{__ModuleLoader__:{load:x=>{plugin=x.factory();}}},document:{baseURI:base},
  URL,AbortController,fetch:api.fetch,console:{warn:(...x)=>warnings.push(x)},
  setTimeout:fn=>{const id=++timerId;timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id)};
 vm.runInNewContext(code,sandbox,{filename:'client.js'});
 plugin.apply({effect:fn=>{cleanup=fn();},slots:{
  entriesOfSlot:key=>{assert.equal(key,'sidebar');return disposed?[]:[entry()];},
  subscribe:(key,fn)=>{assert.equal(key,'sidebar');changes.add(fn);return()=>changes.delete(fn);},
 }});
 return {get model(){return model;},warnings,timers,changes,
  reloadSidebar(){model=pins();for(const fn of [...changes])fn();},
  retry(){const current=[...timers.values()];timers.clear();for(const fn of current)fn();},
  dispose(){cleanup();disposed=true;},
 };
}
(async()=>{
 let tests=0;
 {
  const api=backend();const app=mount(api,['tasks']);await settle();
  assert.deepEqual([...api.unpinned],['tasks']);assert.equal(api.posts.length,1);
  app.model.setPinned('skills',false);await settle();
  assert.deepEqual([...api.unpinned],['tasks','skills']);
  app.dispose();tests++;
  const reload=mount(api,[],'http://127.0.0.1:6500/');await settle();
  assert.deepEqual([...reload.model.source.getSnapshot()],['tasks','skills']);
  assert.equal(api.posts.length,2,'Restoring must not cause a write loop');tests++;
  reload.model.setPinned('tasks',true);reload.model.setPinned('skills',true);await settle();
  assert.deepEqual([...api.unpinned],[]);reload.dispose();
  const again=mount(api);await settle();assert.deepEqual([...again.model.source.getSnapshot()],[]);
  again.dispose();tests++;
 }
 {
  const api=backend(['not-currently-installed'],true);const app=mount(api);await settle();
  app.reloadSidebar();await settle();
  assert.deepEqual([...app.model.source.getSnapshot()],['not-currently-installed']);
  assert.equal(api.posts.length,0);app.dispose();tests++;
 }
 {
  const api=backend(['tasks'],true);let release;api.holdGet=new Promise(resolve=>{release=resolve;});
  const app=mount(api);app.model.setPinned('skills',false);release();await settle();
  assert.deepEqual([...app.model.source.getSnapshot()].sort(),['skills','tasks']);
  assert.deepEqual([...api.unpinned].sort(),['skills','tasks']);app.dispose();tests++;
 }
 {
  const api=backend([],true);const app=mount(api);await settle();api.failNext=true;
  app.model.setPinned('tasks',false);await settle();assert.equal(app.timers.size,1);
  app.model.setPinned('tasks',true);await settle();app.retry();await settle();
  assert.deepEqual([...api.unpinned],[],'An old retry must not restore a superseded unpin');
  assert.ok(app.warnings.length);app.dispose();tests++;
 }
 {
  const api=backend();api.fetch=async()=>{throw new Error('Offline');};
  const app=mount(api);await settle();assert.equal(app.timers.size,1);
  app.dispose();assert.equal(app.timers.size,0);assert.equal(app.changes.size,0);
  assert.equal(app.model.listeners.size,0);tests++;
 }
 console.log(JSON.stringify({clientTests:tests,result:'passed',scope:'Client behavior with external-store and transport fixtures; no rendered UI test'}));
})().catch(e=>{console.error(e);process.exitCode=1;});
