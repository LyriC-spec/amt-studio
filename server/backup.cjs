const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {promisify}=require('node:util');
const {Readable}=require('node:stream');
const {pipeline}=require('node:stream/promises');
const {Vault}=require('./identity.cjs');
const {validateRack}=require('../electron/rack.cjs');
const {validateDevice}=require('../electron/security.cjs');

const magic=Buffer.from('AMTSBK01'),block=1024**2,maxMeta=48*block;
const files=['devices.json','groups.json','users.json','media.json','vault.key','activity.jsonl','activity.jsonl.previous','media'];
const invalid=()=>new Error('Sicherung ungültig oder Kennwort falsch.');
const requireValid=ok=>{if(!ok)throw invalid()};
function number(n){const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
async function derive(password,header){
  requireValid(typeof password==='string'&&password.length>=12&&password.length<=256);
  return promisify(crypto.scrypt)(password,header.subarray(8,24),32,{N:65536,r:8,p:1,maxmem:96*block});
}
// Each record is independently authenticated before use. The authenticated empty
// record ends the archive. The counter binds records to their stream position.
async function* encrypt(source,password){
  const header=Buffer.concat([magic,crypto.randomBytes(24)]);
  const key=await derive(password,header);
  yield header;
  let index=0;
  function seal(data){
    const len=number(data.length),nonce=Buffer.concat([header.subarray(24),number(index++)]);
    const cipher=crypto.createCipheriv('aes-256-gcm',key,nonce);
    cipher.setAAD(Buffer.concat([header,len]));
    return Buffer.concat([len,cipher.update(data),cipher.final(),cipher.getAuthTag()]);
  }
  for await(const buf of source)for(let offset=0;offset<buf.length;offset+=block)
    yield seal(buf.subarray(offset,offset+block));
  yield seal(Buffer.alloc(0));
}
function reader(iterable){
  const it=iterable[Symbol.asyncIterator]();
  let leftover=Buffer.alloc(0);
  return {
    async read(n){
      const parts=[];
      while(n>0){
        if(!leftover.length){
          const {done,value}=await it.next();requireValid(!done);leftover=value;
        }
        const amount=Math.min(n,leftover.length);
        parts.push(leftover.subarray(0,amount));leftover=leftover.subarray(amount);n-=amount;
      }
      return Buffer.concat(parts);
    },
    async end(){requireValid(!leftover.length&&(await it.next()).done)}
  };
}
async function* decrypt(stream,password){
  const header=await stream.read(32);
  requireValid(header.subarray(0,8).equals(magic));
  const key=await derive(password,header);
  for(let i=0;;i++){
    const len=await stream.read(4),n=len.readUInt32BE();
    requireValid(n<=block);
    const decipher=crypto.createDecipheriv('aes-256-gcm',key,Buffer.concat([header.subarray(24),number(i)]));
    decipher.setAAD(Buffer.concat([header,len]));
    const cipher=await stream.read(n);
    decipher.setAuthTag(await stream.read(16));
    const data=Buffer.concat([decipher.update(cipher),decipher.final()]);
    if(!n){await stream.end();return}
    yield data;
  }
}
function snapshot(directory){
  const meta={};
  let total=0;
  for(const name of files.slice(0,-1)){
    const file=path.join(directory,name);
    if(!fs.existsSync(file))continue;
    const stat=fs.lstatSync(file);
    total+=stat.size;
    requireValid(stat.isFile()&&total<=maxMeta);
    meta[name]=fs.readFileSync(file).toString('base64');
  }
  const header=Buffer.from(JSON.stringify(meta));
  requireValid(header.length<=maxMeta);
  const items=JSON.parse(Buffer.from(meta['media.json']||'W10=','base64').toString());
  const paths=items.map(item=>{
    const file=path.resolve(item.file),stat=fs.lstatSync(file);
    requireValid(path.dirname(file)===path.resolve(directory,'media')&&stat.isFile()&&stat.size===item.size);
    return file;
  });
  return (async function*(){
    yield number(header.length);yield header;
    for(const [i,file] of paths.entries()){
      const hash=crypto.createHash('sha256');
      for await(const chunk of fs.createReadStream(file,{highWaterMark:block})){
        hash.update(chunk);yield chunk;
      }
      requireValid(hash.digest('hex')===items[i].sha256);
    }
  })();
}
const write=(file,data)=>fs.writeFileSync(file,data,{mode:0o600,flag:'wx'});
function records(meta,name){
  const rows=JSON.parse(Buffer.from(meta[name]||'W10=','base64').toString());
  requireValid(Array.isArray(rows)&&rows.every(x=>typeof x.id==='string'&&/^[a-f0-9-]{36}$/i.test(x.id)));
  requireValid(new Set(rows.map(x=>x.id)).size===rows.length);
  return rows;
}
async function unpack(input,directory,stage){
  const size=(await input.read(4)).readUInt32BE();
  requireValid(size<=maxMeta);
  const meta=JSON.parse((await input.read(size)).toString());
  for(const name of ['users.json','devices.json','groups.json','vault.key'])requireValid(typeof meta[name]==='string');
  const users=records(meta,'users.json'),groups=records(meta,'groups.json');
  const devices=records(meta,'devices.json'),items=records(meta,'media.json');
  requireValid(users.some(u=>u.enabled&&u.role==='admin'));
  for(const u of users)requireValid(typeof u.username==='string'&&/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(u.passwordHash)&&Array.isArray(u.grants)&&['member','admin'].includes(u.role));
  for(const name of files.slice(0,-1)){
    if(name==='media.json'||name==='devices.json'||meta[name]===undefined)continue;
    const buf=Buffer.from(meta[name],'base64');
    if(name.startsWith('activity'))for(const line of buf.toString().split('\n'))if(line)JSON.parse(line);
    write(path.join(stage,name),buf);
  }
  const vault=new Vault(stage),ids=new Set(groups.map(g=>g.id));
  for(const d of devices){
    const valid=validateDevice(d);
    requireValid(ids.has(d.groupId)&&valid.id===d.id);
    for(const key of ['managementPort','redirectionPort']){
      requireValid(d[key]===undefined||d[key]===valid[key]);
      d[key]=valid[key];
    }
    if(d.encryptedPassword)vault.decryptString(Buffer.from(d.encryptedPassword,'base64'));
  }
  write(path.join(stage,'devices.json'),JSON.stringify(devices,null,2));
  for(const g of groups){
    requireValid(typeof g.name==='string');
    if(g.rack)validateRack(g.rack,new Set(devices.filter(d=>d.groupId===g.id).map(d=>d.id)));
  }
  fs.mkdirSync(path.join(stage,'media'),{mode:0o700});
  for(const item of items){
    requireValid(ids.has(item.groupId)&&['iso','img'].includes(item.kind)&&Number.isSafeInteger(item.size)&&item.size>=512&&item.size<=64*1024**3);
    const filename=crypto.randomUUID()+'.'+item.kind;
    item.file=path.resolve(directory,'media',filename);
    const hash=crypto.createHash('sha256');
    async function* content(){
      for(let left=item.size;left>0;left-=block){
        const buf=await input.read(Math.min(left,block));hash.update(buf);yield buf;
      }
    }
    await pipeline(Readable.from(content()),fs.createWriteStream(path.join(stage,'media',filename),{mode:0o600,flags:'wx'}));
    requireValid(hash.digest('hex')===item.sha256);
  }
  await input.end();
  write(path.join(stage,'media.json'),JSON.stringify(items,null,2));
}

// All renames remain on the data volume. On an interrupted swap roll back
// before opening the store. A directory without a journal was never activated.
function recover(directory){
  const pending=path.join(directory,'.restore-pending');
  if(!fs.existsSync(pending))return;
  // Never recursively delete an unrelated path on a mounted volume.
  requireValid(fs.lstatSync(pending).isDirectory());
  const allowed=new Set(['journal','journal.tmp','new','old']);
  for(const entry of fs.readdirSync(pending,{withFileTypes:true})){
    requireValid(allowed.has(entry.name)&&!entry.isSymbolicLink());
    if(entry.isDirectory())requireValid(fs.readdirSync(path.join(pending,entry.name)).every(name=>files.includes(name)||['devices.json.tmp','groups.json.tmp'].includes(name)));
  }
  const journal=path.join(pending,'journal');
  if(fs.existsSync(journal)){
    const original=JSON.parse(fs.readFileSync(journal));
    for(const name of files){
      const file=path.join(directory,name),saved=path.join(pending,'old',name);
      if(fs.existsSync(saved)){
        if(fs.existsSync(file))fs.renameSync(file,path.join(pending,'new',name));
        fs.renameSync(saved,file);
      }else if(!original.includes(name)&&fs.existsSync(file))fs.renameSync(file,path.join(pending,'new',name));
    }
  }
  fs.rmSync(pending,{recursive:true,force:true});
}
async function restore(directory,stream,password,authorize,activate){
  const pending=path.join(directory,'.restore-pending'),stage=path.join(pending,'new'),old=path.join(pending,'old');
  fs.mkdirSync(pending,{mode:0o700});
  try{
    fs.mkdirSync(stage);fs.mkdirSync(old);
    try{await unpack(reader(decrypt(stream,password)),directory,stage)}
    catch(e){if(e.code==='ENOSPC')throw e;throw invalid()}
    authorize();
    const original=files.filter(name=>fs.existsSync(path.join(directory,name)));
    const journal=path.join(pending,'journal');
    write(journal+'.tmp',JSON.stringify(original));
    fs.renameSync(journal+'.tmp',journal);
    for(const name of original)fs.renameSync(path.join(directory,name),path.join(old,name));
    for(const name of files){
      const file=path.join(stage,name);
      if(fs.existsSync(file))fs.renameSync(file,path.join(directory,name));
    }
    const finish=activate();
    fs.unlinkSync(journal);
    finish();
  }finally{recover(directory)}
}
module.exports={encrypt,snapshot,reader,restore,recover};
