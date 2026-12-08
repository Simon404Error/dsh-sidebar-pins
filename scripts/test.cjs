const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const root=path.join(__dirname,'..');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
assert.equal(manifest.version,'0.1.0');
assert.equal(manifest.name,'dsh-sidebar-pins');
for(const name of ['index.js','client.js','persistence.js']) {
 const check=spawnSync(process.execPath,['--check',path.join(root,name)],{encoding:'utf8'});
 assert.equal(check.status,0,check.stderr);
}
for(const rel of ['index.js','client.js','persistence.js','cordis.patch.yml','icon.svg','LICENSE','README.md','README.en.md']) assert.ok(fs.statSync(path.join(root,rel)).isFile());
for(const locale of ['en','zh']) {
 const dictionary=JSON.parse(fs.readFileSync(path.join(root,'locale',locale+'.json'),'utf8'));
 assert.ok(dictionary.meta.title&&dictionary.meta.description);
}
const client=fs.readFileSync(path.join(root,'client.js'),'utf8');
assert.ok(client.includes("id: 'dsh-sidebar-pins'"));
assert.ok(!client.includes('options.inject'));
assert.ok(fs.readFileSync(path.join(root,'cordis.patch.yml'),'utf8').includes("name: 'dsh-sidebar-pins'"));
for(const file of ['client.cjs','persistence.mjs','host.mjs']) {
 const result=spawnSync(process.execPath,[path.join(root,'test',file)],{encoding:'utf8',timeout:20000});
 process.stdout.write(result.stdout);
 if(result.status!==0){process.stderr.write(result.stderr);process.exit(result.status||1);}
}
console.log('Manifest, syntax, localization, client, persistence and Host checks passed.');
