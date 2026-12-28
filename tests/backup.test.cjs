const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createServer}=require('../server/server.cjs');
const {recover}=require('../server/backup.cjs');
const password='offline-fixture-admin',passphrase='different-backup-passphrase';
const temp=t=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-archive-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir};

async function fixture(t){
  const directory=temp(t),server=createServer({directory}),{port}=await server.listen(0);
  t.after(()=>server.close());
  const {identity,controller}=server;
  await identity.setup(fs.readFileSync(identity.setupFile,'utf8'),'admin',password);
  const {token}=await identity.login('admin',password);
  async function send({auth=token,archive,overrides={}}={}){
    const header=Buffer.from(JSON.stringify({password,passphrase,confirm:'RESTORE',...overrides}));
    const size=Buffer.alloc(4);size.writeUInt32BE(header.length);
    return fetch('http://127.0.0.1:'+port+'/api/'+(archive?'restore':'backup'),{
      method:'POST',headers:{Authorization:'Bearer '+auth},body:Buffer.concat([size,header,archive||Buffer.alloc(0)])});
  }
  return {directory,controller,identity,send,token};
}
test('An authenticated backup restores inventory, vault, racks, audit, media and accounts on another volume',async t=>{
  const a=await fixture(t),b=await fixture(t);
  const c=a.controller;
  const group=c.groups.save({name:'Backup rack'});
  const [device]=c.store.save({name:'Demo',host:'192.0.2.15',username:'demo',password,remember:true,groupId:group.id,group:group.name});
  c.store.trust(device.id,'ab'.repeat(32));
  await c.action({user:a.identity.list()[0]},'saveRack',{groupId:group.id,revision:null,height:12,slots:[{id:device.id,unit:2,size:1}]});
  const iso=crypto.randomBytes(2*1024*1024+2048),target=path.join(c.media.blobs,crypto.randomUUID()+'.iso');
  fs.writeFileSync(target,iso);
  const media=await c.media.add(target,group.id,'demo.iso');
  const res=await a.send();assert.equal(res.status,200);
  const archive=Buffer.from(await res.arrayBuffer());
  assert.equal(archive.includes('Backup rack'),false);
  assert.equal(archive.includes(iso.subarray(0,256)),false);
  assert.equal(archive.includes(fs.readFileSync(path.join(a.directory,'vault.key'))),false);
  const response=await b.send({archive});
  assert.equal(response.status,200,await response.text());
  assert.throws(()=>b.identity.authenticate(b.token));
  const login=await b.identity.login('admin',password);
  assert.equal(login.user.id,a.identity.list()[0].id);
  assert.equal(await b.controller.store.password(device.id),password);
  assert.deepEqual(b.controller.groups.get(group.id).rack,c.groups.get(group.id).rack);
  assert.ok(b.controller.audit.list().some(e=>e.action==='restore'));
  const restored=b.controller.media.get(media.id);
  assert.equal(path.dirname(restored.file),b.controller.media.blobs);
  assert.deepEqual(fs.readFileSync(restored.file),iso);
  assert.equal(fs.existsSync(path.join(b.directory,'.restore-pending')),false);
});
test('Reject damaged or incomplete backups, wrong password, viewer and active console without changing data',async t=>{
  const {identity,send,directory,controller}=await fixture(t);
  await identity.save({username:'reader',role:'member',password});
  const {token:auth}=await identity.login('reader',password);
  const original=fs.readFileSync(path.join(directory,'users.json'));
  const archive=Buffer.from(await (await send()).arrayBuffer());
  const damaged=Buffer.from(archive);damaged[44]^=1;
  for(const payload of [{auth},{auth,archive},{overrides:{password:'the-wrong-password'}},{archive,overrides:{confirm:''}},
    {archive,overrides:{passphrase:'not-the-right-phrase'}},{archive:damaged},{archive:archive.subarray(0,-1)},
    {archive:Buffer.concat([archive,Buffer.from('x')])}]){
    const result=await send(payload);assert.equal(result.ok,false);await result.text();
    assert.deepEqual(fs.readFileSync(path.join(directory,'users.json')),original);
    assert.ok(!fs.existsSync(path.join(directory,'.restore-pending')));
  }
  controller.sessions.set('test',{session:{close(){}}});
  assert.equal((await send({archive})).ok,false);
  controller.sessions.clear();
});
test('Interrupted replacement restores previous files before reopening the volume',t=>{
  const dir=temp(t),stage=path.join(dir,'.restore-pending');
  for(const part of ['new','old'])fs.mkdirSync(path.join(stage,part),{recursive:true});
  fs.writeFileSync(path.join(stage,'journal'),'["users.json"]');
  fs.writeFileSync(path.join(stage,'old','users.json'),'original');
  fs.writeFileSync(path.join(dir,'users.json'),'replacement');
  recover(dir);assert.equal(fs.readFileSync(path.join(dir,'users.json'),'utf8'),'original');
});

test('Legacy devices get their default ports and unrelated directories survive startup',async t=>{
  const a=await fixture(t),b=await fixture(t),c=a.controller;
  const group=c.groups.save({name:'Legacy rack'});
  const [device]=c.store.save({name:'Legacy',host:'192.0.2.16',username:'demo',groupId:group.id,group:group.name});
  const old=c.store.get(device.id);
  delete old.managementPort;delete old.redirectionPort;delete old.kind;c.store.persist();
  const archive=Buffer.from(await (await a.send()).arrayBuffer());
  assert.equal((await b.send({archive})).status,200);
  assert.equal(b.controller.store.get(device.id).managementPort,16993);
  assert.equal(b.controller.store.get(device.id).redirectionPort,16995);
  const pending=path.join(b.directory,'.restore-pending');
  fs.mkdirSync(pending);fs.writeFileSync(path.join(pending,'unexpected'),'other');
  assert.throws(()=>recover(b.directory));
  assert.equal(fs.readFileSync(path.join(pending,'unexpected'),'utf8'),'other');
});
