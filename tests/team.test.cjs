const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const crypto=require('node:crypto');const {Identity,Vault,can}=require('../server/identity.cjs');const {Store}=require('../electron/store.cjs');const {Controller}=require('../electron/controller.cjs');const {RfbPolicy}=require('../electron/rfb-policy.cjs');const {TeamClient,endpoint}=require('../electron/team-client.cjs');const {createServer}=require('../server/server.cjs');
const temp=t=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'amt-team-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir};const password='test-password-123456';

test('A viewer can query AMT decimation without permission to send clipboard or input',()=>{
  function viewer(){
    const policy=new RfbPolicy(()=>false);
    policy.accept(Buffer.concat([Buffer.from('RFB 003.008\n'),Buffer.of(1,1)]));
    return policy;
  }
  const query=Buffer.concat([Buffer.of(6,0,0,0,0,0,0,12,0),Buffer.from('KvmExtCmd'),Buffer.of(0,1)]);
  const policy=viewer();
  assert.deepEqual(policy.accept(query.subarray(0,9)),[]);
  assert.deepEqual(policy.accept(query.subarray(9)),[query]);
  const other=Buffer.from(query);
  other[other.length-1]=2;
  assert.throws(()=>viewer().accept(other),/Leserechte/);
  assert.throws(()=>viewer().accept(Buffer.concat([query,Buffer.of(5,1,0,0,0,0)])),/Leserechte/);
});

test('Device consoles hide other owners and only stop an authorized own session on that device',async t=>{
  const directory=temp(t),store=new Store(directory,new Vault(directory)),controller=new Controller(store);
  const group=controller.groups.save({name:'Test'});
  for(const name of ['First','Second']){
    store.save({host:'127.0.0.1',name,username:'admin',groupId:group.id,password});
  }
  const [first,second]=store.list();
  const context={user:{id:'viewer',role:'member',grants:[{groupId:group.id,role:'viewer'}]}};
  const add=(id,userId,deviceId,protocol)=>{
    const session={close:()=>controller.sessions.delete(id)};
    controller.sessions.set(id,{userId,deviceId,session,protocol,startedAt:'2026-01-01'});
  };
  add('own','viewer',first.id,'kvm');
  add('elsewhere','viewer',second.id,'kvm');
  assert.deepEqual(await controller.action(context,'consoleSessions',{id:first.id}),[
    {id:'own',protocol:'kvm',own:true,startedAt:'2026-01-01'}
  ]);
  await assert.rejects(controller.action(context,'consoleSessionStop',{id:first.id,sessionId:'elsewhere'}),/nur deine eigene/);
  assert.equal(await controller.action(context,'consoleSessionStop',{id:first.id,sessionId:'own'}),true);
  add('foreign','other-account',first.id,'kvm');
  add('serial','other-account',first.id,'sol');
  assert.deepEqual(JSON.parse(JSON.stringify(await controller.action(context,'consoleSessions',{id:first.id}))),[{protocol:'kvm',own:false}]);
  await assert.rejects(controller.action(context,'consoleSessionStop',{id:first.id,sessionId:'foreign'}),/nur deine eigene/);
  assert.ok(controller.sessions.has('foreign'));
});
test('Vault encrypts and authenticates device secrets; public device records never include ciphertext',t=>{const dir=temp(t),vault=new Vault(dir),store=new Store(dir,vault);store.save({name:'Test',host:'127.0.0.1',username:'admin',password,remember:true});assert.equal(JSON.stringify(store.list()).includes(password),false);assert.equal(JSON.stringify(store.list()).includes('encryptedPassword'),false);const encrypted=vault.encryptString(password);assert.equal(vault.decryptString(encrypted),password);encrypted[30]^=1;assert.throws(()=>vault.decryptString(encrypted));assert.equal(new Vault(dir).decryptString(vault.encryptString(password)),password)});
test('Setup runs once, password hashes are private, final administrator is protected',async t=>{const identity=new Identity(temp(t)),token=fs.readFileSync(identity.setupFile,'utf8');const results=await Promise.allSettled([identity.setup(token,'admin',password),identity.setup(token,'admin2',password)]);assert.equal(results.filter(x=>x.status==='fulfilled').length,1);const admin=identity.list()[0];assert.equal(admin.passwordHash,undefined);await assert.rejects(identity.save({...admin,enabled:false}),/Administrator/);assert.throws(()=>identity.remove(admin.id),/Administrator/);const login=await identity.login(admin.username,password);await identity.save({...admin,password:'another-password-123'});assert.throws(()=>identity.authenticate(login.token),/abgelaufen/);assert.equal(fs.readFileSync(identity.file,'utf8').includes(password),false)});
test('Concurrent users cannot claim the same name and login failures are limited by source',async t=>{const identity=new Identity(temp(t));await identity.save({username:'admin',role:'admin',password});const result=await Promise.allSettled([identity.save({username:'same',password}),identity.save({username:'same',password})]);assert.equal(result.filter(x=>x.status==='fulfilled').length,1);for(let i=0;i<8;i++)await assert.rejects(identity.login('missing'+i,password,'source'));await assert.rejects(identity.login('admin',password,'source'),/Zu viele/)});
test('Groups keep identity on rename; members cannot create groups through device save',async t=>{const dir=temp(t),c=new Controller(new Store(dir,new Vault(dir)));const a=c.groups.save({name:'A'}),b=c.groups.save({name:'B'});const ctx={owner:'local',notify(){}};await c.action(ctx,'save',{name:'Server',host:'127.0.0.1',username:'admin',groupId:a.id,password,remember:true});const device=c.store.list()[0];c.groups.save({...a,name:'Renamed'});assert.equal(c.store.get(device.id).group,'Renamed');assert.equal(c.store.get(device.id).groupId,a.id);const member={user:{id:'member',role:'member',enabled:true,grants:[{groupId:a.id,role:'viewer'}]}};await assert.rejects(c.action(member,'save',{name:'Bad',host:'127.0.0.2',username:'a',group:'unauthorized'}));assert.equal(c.groups.list().length,2);await assert.rejects(c.action(member,'power',{id:device.id,action:'off'}),/Berechtigungen/);assert.throws(()=>c.groups.remove(a.id),/andere Gruppe/);c.groups.remove(a.id,b.id);assert.equal(c.store.get(device.id).groupId,b.id);assert.equal(c.list(member.user).devices.length,0)});
test('Viewer RFB parser permits fragmented frame requests but rejects injected input and changed grants',()=>{let control=false;const policy=new RfbPolicy(()=>control);assert.equal(policy.accept(Buffer.from('RFB 003.')).length,0);assert.equal(policy.accept(Buffer.concat([Buffer.from('008\n'),Buffer.from([1,1])])).length,3);const request=Buffer.alloc(10);request[0]=3;assert.equal(policy.accept(request.subarray(0,5)).length,0);assert.equal(policy.accept(request.subarray(5)).length,1);assert.throws(()=>policy.accept(Buffer.from([4,1,0,0,0,0,0,65])),/Leserechte/);const operator=new RfbPolicy(()=>control);operator.accept(Buffer.concat([Buffer.from('RFB 003.008\n'),Buffer.from([1,1])]));control=true;assert.equal(operator.accept(Buffer.from([5,0,0,1,0,1])).length,1);control=false;assert.throws(()=>operator.accept(Buffer.from([5,0,0,1,0,1])),/Leserechte/);assert.equal(can({role:'member',grants:[{groupId:'x',role:'viewer'}]},'x','control'),false)});
test('Team client forbids plaintext remote endpoints and embedded credentials',()=>{for(const address of ['http://192.0.2.5:9443','http://localhost:9443','https://user:password@example.com','https://example.com/path'])assert.throws(()=>endpoint(address));assert.equal(endpoint('http://127.0.0.1:9443').port,'9443')});
test('Two team clients share groups; group permissions and session revocation are enforced by server',async t=>{const service=createServer({directory:temp(t)});const address=await service.listen(0),url=`http://127.0.0.1:${address.port}`,admin=new TeamClient(url,null,()=>{}),viewer=new TeamClient(url,null,()=>{});t.after(async()=>{await admin.logout();await viewer.logout();await service.close()});await admin.setup(fs.readFileSync(service.identity.setupFile,'utf8'),'admin',password);await admin.login('admin',password);const group=await admin.action('groupsSave',{name:'Shared'}),hidden=await admin.action('groupsSave',{name:'Hidden'});for(const g of [group,hidden])await admin.action('save',{name:g.name,host:'127.0.0.1',username:'admin',groupId:g.id,password,remember:true});const account=await admin.action('usersSave',{username:'reader',password,role:'member',grants:[{groupId:group.id,role:'viewer'}]});await viewer.login('reader',password);let list=await viewer.action('list');assert.deepEqual(list.devices.map(d=>d.name),['Shared']);assert.deepEqual(list.devices[0].permissions,['view']);assert.equal(list.devices[0].encryptedPassword,undefined);await assert.rejects(viewer.action('power',{id:list.devices[0].id,action:'off'}),/Berechtigungen/);await assert.rejects(viewer.action('groupsSave',{name:'Denied'}),/Administratoren/);await assert.rejects(viewer.action('usersList'),/Administratoren/);await admin.action('groupsSave',{...group,name:'Renamed'});list=await viewer.action('list');assert.equal(list.devices[0].group,'Renamed');await admin.action('usersSave',{...account,enabled:false});await assert.rejects(viewer.action('list'),/abgelaufen/);const audit=await admin.action('audit');assert.ok(audit.some(e=>e.action==='usersSave'));const response=await fetch(url+'/api/status',{headers:{Origin:'https://untrusted.example'}});assert.equal(response.status,403);assert.equal(JSON.stringify(audit).includes(password),false)});
test('Server uploads use group authorization and reject incomplete or unaligned images',async t=>{const service=createServer({directory:temp(t)});const address=await service.listen(0),client=new TeamClient(`http://127.0.0.1:${address.port}`,null,()=>{});t.after(async()=>{await client.logout();await service.close()});await client.setup(fs.readFileSync(service.identity.setupFile,'utf8'),'admin',password);await client.login('admin',password);const group=await client.action('groupsSave',{name:'Images'}),file=path.join(temp(t),'sample.iso');fs.writeFileSync(file,Buffer.alloc(4096,0x5a));const media=await client.upload(file,group.id);assert.equal(media.size,4096);assert.equal(media.sha256,crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'));assert.equal(media.file,undefined);assert.equal((await client.action('mediaList')).length,1);await client.action('mediaRemove',{id:media.id});assert.equal(fs.readdirSync(service.controller.media.blobs).length,0);fs.writeFileSync(file,Buffer.alloc(513));await assert.rejects(client.upload(file,group.id),/Vielfaches/);assert.equal(fs.readdirSync(service.controller.media.blobs).length,0)});

test('Team notes require manage, survive edits and reject stale writes without dropping a console',async t=>{
  const directory=temp(t),store=new Store(directory,new Vault(directory)),controller=new Controller(store);
  const group=controller.groups.save({name:'Test'});
  const [device]=store.save({name:'Console',host:'127.0.0.1',username:'admin',groupId:group.id,password,remember:true});
  const context=role=>({user:{id:'tester',username:'Tester',role:'member',grants:[{groupId:group.id,role}]}});
  const update=(role,note,previous='')=>controller.action(context(role),'saveNote',{id:device.id,note,previous});
  controller.sessions.set('test',{deviceId:device.id,session:{close(){assert.fail('unexpected disconnect')}}});
  for(const role of ['viewer','operator'])await assert.rejects(update(role,'test'),{code:'FORBIDDEN'});
  await assert.rejects(update('manager','x'.repeat(2001)),/2000/);
  await update('manager','Rack 12');
  await assert.rejects(update('manager','older'),/geändert/);
  assert.equal(controller.list(context('viewer').user).devices[0].note,'Rack 12');
  store.save({...device,name:'Updated',note:'bad'});
  assert.equal(new Store(directory,new Vault(directory)).list()[0].note,'Rack 12');
  assert.equal(await store.password(device.id),password);
  await update('manager','','Rack 12');
  assert.equal(store.list()[0].note,'');
});

test('AMT forwards the socket close reason but not a manual stop as a disconnect',async t=>{
  const {Redirection}=require('../electron/redirection.cjs');
  t.mock.method(Redirection.prototype,'start',async function(){this.ready()});
  const directory=temp(t),store=new Store(directory,new Vault(directory)),controller=new Controller(store);
  const group=controller.groups.save({name:'Lab'});
  const [{id}]=store.save({name:'Console',host:'127.0.0.1',username:'admin',groupId:group.id,password});
  const events=[],ctx={owner:'test',notify:event=>events.push(event)};
  for(const manual of [true,false]){
    const sessionId=crypto.randomUUID();
    await controller.action(ctx,'startKvm',{id,sessionId});
    if(manual)await controller.action(ctx,'stopKvm',{sessionId});
    else controller.sessions.get(sessionId).session.close('DISCONNECTED');
    assert.equal(events.at(-1).type,'closed');
    assert.equal(events.at(-1).reason,manual?undefined:'DISCONNECTED');
    assert.equal(controller.sessions.size,0);
  }
});

test('Shared rack: separate logins, stale revisions, access control, rename and group moves',async t=>{
  const directory=temp(t),service=createServer({directory});
  const {port}=await service.listen(0);
  const clients=Array.from({length:3},()=>new TeamClient('http://127.0.0.1:'+port,null,()=>{}));
  const [admin,manager,viewer]=clients;
  t.after(async()=>{for(const client of clients)await client.logout();await service.close()});
  await admin.setup(fs.readFileSync(service.identity.setupFile,'utf8'),'admin',password);
  await admin.login('admin',password);
  const group=await admin.action('groupsSave',{name:'Lab'}),groupId=group.id;
  const other=await admin.action('groupsSave',{name:'Office'});
  for(const [client,role] of [[manager,'manager'],[viewer,'viewer']]){
    await admin.action('usersSave',{username:role,password,role:'member',grants:[{groupId,role}]});
    await client.login(role,password);
  }
  await admin.action('save',{name:'Atlas',host:'192.0.2.1',username:'admin',groupId,password});
  const {devices,groups}=await manager.action('list');
  assert.equal(groups.length,1);
  const id=devices[0].id;
  const update={groupId,height:12,revision:groups[0].rack?.revision??null,slots:[{id,unit:10,size:3}]};
  const rack=await admin.action('saveRack',update);
  await assert.rejects(manager.action('saveRack',update),/neu laden/);
  const fresh=(await viewer.action('list')).groups[0].rack;
  assert.deepEqual(fresh,rack);
  await assert.rejects(viewer.action('saveRack',{groupId,...fresh}),/Berechtigungen/);
  await assert.rejects(manager.action('saveRack',{...update,groupId:other.id}),/Berechtigungen/);
  await assert.rejects(admin.action('saveRack',{...update,groupId:other.id}),/Geräteauswahl/);
  const resized=await manager.action('saveRack',{groupId,...fresh,height:20});
  await admin.action('groupsSave',{...group,name:'Studio'});
  assert.deepEqual((await manager.action('list')).groups[0].rack,resized);
  const restored=new Controller(new Store(directory,new Vault(directory)));
  assert.deepEqual(restored.groups.get(groupId).rack,resized);
  restored.close();
  await admin.action('groupsAssign',{ids:[id],groupId:other.id});
  const emptied=(await manager.action('list')).groups[0].rack;
  assert.deepEqual(emptied.slots,[]);
  assert.notEqual(emptied.revision,resized.revision);
  await admin.action('saveRack',{...update,groupId:other.id});
  await admin.action('remove',{id});
  assert.deepEqual((await admin.action('list')).groups.find(g=>g.id===other.id).rack.slots,[]);
});
