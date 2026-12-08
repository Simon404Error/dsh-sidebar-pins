const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const asset=process.argv[2];
assert.ok(asset, 'Pass the DSH 0.2.2-rc.5 frontend index asset as the first argument');
const size=fs.statSync(asset).size;
assert.ok(size<2*1024*1024);
const text=fs.readFileSync(asset,'utf8');
function method(begin,end) {
 const start=text.indexOf(begin);assert.ok(start>=0,'Production method not found');
 const finish=text.indexOf(end,start+begin.length);assert.ok(finish>start);
 return Function('du','return ({'+text.slice(start,finish)+'})')([]);
}
const register=method('register(e,t){const r=this.records.get(e.name);','isLive(e){').register;
const entriesOfSlot=method('entriesOfSlot(e){const t=this.records.get(e);','spec(e){').entriesOfSlot;
const listeners=new Set();let unpinned=[];let factory,disposeEffect;
const source={getSnapshot:()=>unpinned,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);}};
const setPinned=(id,pinned)=>{
 if(id==='plugins'||pinned!==unpinned.includes(id))return;
 unpinned=pinned?unpinned.filter(x=>x!==id):[...unpinned,id];
 for(const listener of [...listeners])listener();
};
const inject=()=>({hooks:{entryPins:source},setPinned});
const registry={records:new Map([['sidebar',{spec:{kind:'single'},entries:[]}]]),abdicated:new WeakSet(),
 handleScopes:new Map(),markDirty(){},releaseEntry(){}};
const unregister=register.call(registry,{name:'sidebar',inject},()=>null);
const actual=entriesOfSlot.call(registry,'sidebar')[0];
assert.equal(actual.inject,inject);assert.equal(actual.options.inject,undefined);
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname, '..', 'client.js'),'utf8'),{
 window:{__ModuleLoader__:{load:value=>{factory=value.factory;}}},document:{baseURI:'http://127.0.0.1:6479/'},
 URL,AbortController,setTimeout,clearTimeout,console,
 fetch:async()=>({ok:true,json:async()=>({initialized:true,unpinned:['tasks']})}),
});
factory().apply({effect:fn=>{disposeEffect=fn();},slots:{entriesOfSlot:name=>entriesOfSlot.call(registry,name),subscribe:()=>()=>{}}});
setImmediate(()=>{
 try {
  assert.deepEqual(unpinned,['tasks'],'Client must restore through the real shipped registry entry shape');
  assert.equal(listeners.size,1);disposeEffect();assert.equal(listeners.size,0);
  unregister();assert.equal(entriesOfSlot.call(registry,'sidebar').length,0);
  console.log(JSON.stringify({productionRegistry:'passed',clientRestore:'passed',cleanup:'passed',source:asset}));
 } catch(error){console.error(error);process.exitCode=1;}
});
