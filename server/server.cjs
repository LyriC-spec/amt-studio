const http=require('node:http');const https=require('node:https');const fs=require('node:fs');const path=require('node:path');const {randomUUID}=require('node:crypto');const {pipeline}=require('node:stream/promises');const {Transform}=require('node:stream');const {WebSocketServer,WebSocket}=require('ws');
const {Identity,Vault,requirePermission}=require('./identity.cjs');const {Store}=require('../electron/store.cjs');const {Controller}=require('../electron/controller.cjs');
const {BrowserAccess}=require('./browser.cjs');
const {uploadJetMedia}=require('./jetkvm-upload.cjs');
const {createUpdateCheck}=require('./update-check.cjs');
const backup=require('./backup.cjs');
const {Readable}=require('node:stream');
const {version}=require('../package.json');
const {friendlyError}=require('../electron/security.cjs');
const ACTIONS=new Set(['list','saveRack','saveNote','save','remove','inspect','details','certificate','trust','power','boot','redirectionSettings','groupsList','groupsSave','groupsRemove','groupsAssign','audit','mediaList','mediaRemove','usersList','usersSave','usersRemove','changePassword','startJetKvm','startKvm','startSol','startMedia','stopKvm','stopSession','sessionsList','consoleSessions','consoleSessionStop']);
async function json(req){let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>1048576)throw new Error('Anfrage zu groß.');chunks.push(chunk)}return JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}')}
function createServer({directory,cert,key,host='127.0.0.1',publicOrigin,staticDirectory=path.join(__dirname,'../dist'),updateCheck=createUpdateCheck()}={}){
  if(!directory)throw new Error('Datenverzeichnis fehlt.');if(!cert&&!['127.0.0.1','::1'].includes(host))throw new Error('Ein im Netzwerk erreichbarer Server benötigt TLS-Zertifikat und Schlüssel.');
  backup.recover(directory);
  let exclusive=false,running=0;
  const identity=new Identity(directory),controller=new Controller(new Store(directory,new Vault(directory)),identity),connections=new Map();
  const browser=new BrowserAccess(identity,{secure:!!cert,publicOrigin,staticDirectory});
  const context=(token,client='')=>({owner:identity.tokenKey(token)+client,isAlive:()=>connections.has(identity.tokenKey(token)+client),currentUser:()=>identity.authenticate(token),notify:event=>{const socket=connections.get(identity.tokenKey(token)+client);if(!socket||socket.readyState!==WebSocket.OPEN)throw new Error('Ereignisverbindung fehlt.');if(socket.bufferedAmount>8*1024*1024){socket.terminate();throw new Error('Verbindung zu langsam.')}socket.send(JSON.stringify(event.data?{...event,data:Buffer.from(event.data).toString('base64')}:event))}});
  async function archive(req,res,token,user,restore){
    controller.admin(user);
    if(exclusive||running!==1||controller.sessions.size)throw new Error('Zuerst alle Konsolen und Medien schließen und laufende Anfragen abwarten.');
    exclusive=true;
    try{
      const stream=backup.reader(req);
      const n=(await stream.read(4)).readUInt32BE();
      if(!n||n>8192)throw new Error('Anfrage zu groß.');
      const {password,passphrase,confirm}=JSON.parse((await stream.read(n)).toString());
      if(typeof passphrase!=='string'||passphrase.length<12||passphrase.length>256||password===passphrase)
        throw new Error('Wähle ein eigenes Sicherungskennwort mit 12 bis 256 Zeichen.');
      const auth=await identity.login(user.username,password,req.socket.remoteAddress);
      identity.logout(auth.token);
      const authorize=()=>controller.admin(identity.authenticate(token));
      authorize();
      if(!restore){
        await stream.end();
        const data=backup.snapshot(directory);
        res.setHeader('Content-Type','application/octet-stream');
        res.setHeader('Content-Disposition','attachment; filename="amt-studio.amtbackup"');
        await pipeline(Readable.from(backup.encrypt(data,passphrase)),res);
        controller.audit.write(user,'backup');
      }else{
        if(confirm!=='RESTORE')throw new Error('Bestätigung fehlt.');
        await backup.restore(directory,stream,passphrase,authorize,()=>{
          const nextIdentity=new Identity(directory);
          const next=new Controller(new Store(directory,new Vault(directory)),identity);
          next.audit.write(user,'restore');
          return ()=>{
            identity.sessions.clear();identity.revision++;
            identity.users=nextIdentity.users;
            for(const ws of connections.values())ws.close(1000,'Restore');
            connections.clear();
            controller.close();
            Object.assign(controller,next);
          };
        });
        if(!req.headers.authorization)browser.setCookie(res,'');
        res.end(JSON.stringify({ok:true}));
      }
    }finally{exclusive=false}
  }
  const handler=async(req,res)=>{browser.headers(res);res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Type','application/json');const send=(status,data)=>{if(!res.destroyed){res.writeHead(status);res.end(JSON.stringify(data))}};let upload;
    if(exclusive&&req.method!=='GET'){
      send(409,{ok:false,error:'Sicherung oder Wiederherstellung läuft.'});return;
    }
    const mutation=req.method!=='GET';
    if(mutation)running++;
    try{browser.checkOrigin(req);const url=new URL(req.url,'http://local');if(await browser.static(req,res,url))return;
      if(req.method==='GET'&&url.pathname==='/api/status')return send(200,{ok:true,data:{name:'AMT Studio Teamserver',version,setupRequired:!identity.users.length}});
      if(req.method==='POST'&&url.pathname==='/api/setup'){if(req.headers['x-amt-browser'])browser.checkOrigin(req,true);const p=await json(req);await identity.setup(p.token,p.username,p.password);return send(200,{ok:true,data:{created:true}})}
      if(req.method==='POST'&&url.pathname==='/api/login'){const web=req.headers['x-amt-browser']==='1';if(web)browser.checkOrigin(req,true);const p=await json(req),result=await identity.login(p.username,p.password,req.socket.remoteAddress);if(web){browser.setCookie(res,result.token);return send(200,{ok:true,data:{user:result.user,csrf:browser.csrf(result.token)}})}return send(200,{ok:true,data:result})}
      if(req.method==='GET'&&url.pathname==='/api/session'){try{const {token,user}=browser.authenticate(req);return send(200,{ok:true,data:{authenticated:true,user,csrf:browser.csrf(token)}})}catch{return send(200,{ok:true,data:{authenticated:false,setupRequired:!identity.users.length}})}}
      const {token,user}=browser.authenticate(req,req.method!=='GET'),ctx=context(token,browser.client(req));
      if(req.method==='POST'&&['/api/backup','/api/restore'].includes(url.pathname)){
        await archive(req,res,token,user,url.pathname==='/api/restore');return;
      }
      if(req.method==='GET'&&url.pathname==='/api/update')return send(200,{ok:true,data:await updateCheck()});
      if(req.method==='POST'&&url.pathname==='/api/logout'){identity.logout(token);if(!req.headers.authorization)browser.setCookie(res,'');return send(200,{ok:true,data:true})}
      if(req.method==='POST'&&url.pathname==='/api/action'){const p=await json(req);if(!ACTIONS.has(p.action))throw new Error('Unbekannte Aktion.');if(p.action.startsWith('start')&&!connections.has(ctx.owner))throw new Error('Ereignisverbindung fehlt.');const data=await controller.action(ctx,p.action,p.payload);return send(200,{ok:true,data})}
      if(req.method==='POST'&&url.pathname==='/api/jetkvm/upload')return send(200,{ok:true,data:await uploadJetMedia(controller,ctx,req,url.searchParams)});
      if(req.method==='POST'&&url.pathname==='/api/media'){
        const groupId=url.searchParams.get('groupId');controller.groups.get(groupId);requirePermission(user,groupId,'manage');const name=url.searchParams.get('name')||'Medium.iso';if(!/\.(iso|img)$/i.test(name))throw new Error('Nur ISO- und IMG-Dateien sind erlaubt.');
        const length=Number(req.headers['content-length']);if(!Number.isSafeInteger(length)||length<512||length>64*1024**3)throw new Error('Ungültige Mediengröße (maximal 64 GiB).');
        upload=path.join(controller.media.blobs,randomUUID()+path.extname(name).toLowerCase());let received=0;const limit=new Transform({transform(chunk,_encoding,callback){received+=chunk.length;if(received>length)return callback(new Error('Upload überschreitet das Größenlimit.'));callback(null,chunk)}});
        await pipeline(req,limit,fs.createWriteStream(upload,{flags:'wx',mode:0o600}));if(received!==length)throw new Error('Upload unvollständig.');controller.groups.get(groupId);requirePermission(identity.authenticate(token),groupId,'manage');const item=await controller.media.add(upload,groupId,path.basename(name),()=>{controller.groups.get(groupId);requirePermission(identity.authenticate(token),groupId,'manage')});upload=null;controller.audit.write(user,'mediaAdd',item.id);return send(200,{ok:true,data:item});
      }
      send(404,{ok:false,error:'Endpunkt nicht gefunden.'});
    }catch(error){if(res.headersSent){res.destroy();return}if(upload)fs.rmSync(upload,{force:true});const failure=friendlyError(error);send(error.status||400,{ok:false,error:error.code&&['EACCES','ENOSPC','ENOENT'].includes(error.code)?'Dateizugriff fehlgeschlagen. Serverprotokoll und Speicherplatz prüfen.':failure.message,code:failure.code||undefined,pinChanged:error.pinChanged===true||undefined})}
    finally{if(mutation)running--}
  };
  const server=cert?https.createServer({cert,key,minVersion:'TLSv1.2'},handler):http.createServer(handler);server.requestTimeout=30*60*1000;server.headersTimeout=15000;
  const wss=new WebSocketServer({noServer:true,maxPayload:1500000,perMessageDeflate:false});
  server.on('upgrade',(req,socket,head)=>{try{const url=new URL(req.url,'http://local');if(url.pathname!=='/api/events')throw new Error('Unzulässig');browser.checkOrigin(req,!req.headers.authorization);const {token}=browser.authenticate(req),client=browser.client(req,url);wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,token,client))}catch{socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n')}});
  wss.on('connection',(ws,token,client)=>{const ctx=context(token,client),owner=ctx.owner;controller.closeOwner(owner);connections.get(owner)?.terminate();ws.tokenKey=identity.tokenKey(token);ws.alive=true;ws.on('pong',()=>{ws.alive=true});connections.set(owner,ws);ws.userId=identity.authenticate(token).id;ws.on('message',(data,binary)=>{try{identity.authenticate(token);if(binary)throw new Error('Ungültiges Format.');const p=JSON.parse(data.toString());if(p.type!=='input'||typeof p.data!=='string'||p.data.length>1400000)throw new Error('Ungültige Sitzungsdaten.');controller.input(ctx,p.sessionId,Buffer.from(p.data,'base64'))}catch(error){ws.send(JSON.stringify({type:'error',sessionId:undefined,error:error.message}));ws.close(1008)}});ws.on('close',()=>{if(connections.get(owner)===ws){connections.delete(owner);controller.closeOwner(owner)}});ws.on('error',()=>{});ws.send(JSON.stringify({type:'connected'}))});
  identity.onLogout=key=>{for(const[owner,ws]of connections)if(ws.tokenKey===key){controller.closeOwner(owner);ws.close(1000,'Abgemeldet')}};
  identity.onRevoke=userId=>{controller.closeUser(userId);for(const ws of connections.values())if(ws.userId===userId)ws.close(1008,'Anmeldung widerrufen')};
  const timer=setInterval(()=>{for(const[owner,ws]of connections){const session=identity.sessions.get(ws.tokenKey);if(!session||Date.now()-session.created>8*3600000||Date.now()-session.last>30*60000){identity.sessions.delete(ws.tokenKey);ws.close(1008,'Anmeldung abgelaufen')}else if(!ws.alive){connections.delete(owner);controller.closeOwner(owner);ws.terminate()}else{ws.alive=false;ws.ping()}}},30000);timer.unref();
  return {server,identity,controller,listen(port=9443){return new Promise(resolve=>server.listen(port,host,()=>resolve(server.address())))},async close(){clearInterval(timer);controller.close();for(const ws of connections.values())ws.terminate();wss.close();server.closeIdleConnections();await new Promise(resolve=>server.close(resolve))}};
}
if(require.main===module){const directory=path.resolve(process.env.AMT_DATA_DIR||'./team-data'),host=process.env.AMT_BIND||'127.0.0.1',cert=process.env.AMT_TLS_CERT&&fs.readFileSync(process.env.AMT_TLS_CERT),key=process.env.AMT_TLS_KEY&&fs.readFileSync(process.env.AMT_TLS_KEY);const service=createServer({directory,host,cert,key,publicOrigin:process.env.AMT_PUBLIC_ORIGIN});service.listen(Number(process.env.AMT_PORT||9443)).then(address=>console.log(`AMT Studio Teamserver: ${cert?'https':'http'}://${host}:${address.port}\nDaten: ${directory}\nErsteinrichtung: setup-token.txt im Datenverzeichnis.`));for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>void service.close().then(()=>process.exit(0)))}
module.exports={createServer};
