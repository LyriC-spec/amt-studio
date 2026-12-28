const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),assert=require('node:assert/strict'),{once}=require('node:events');
const {WebSocketServer}=require('ws'),{chromium,expect}=require('@playwright/test'),{createServer}=require('../server/server.cjs');
const {expectPictureFit,checkPopupFit}=require('./picture-fit.cjs');
const root=path.join(__dirname,'..'),directory=fs.mkdtempSync(path.join(os.tmpdir(),'amt-jet-browser-'));
(async()=>{
 const service=createServer({directory}),address=await service.listen(0);await service.identity.setup(fs.readFileSync(service.identity.setupFile,'utf8'),'admin','browser-test-password');
 const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1512,height:1080}}),peer=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{const Original=window.RTCPeerConnection;window.RTCPeerConnection=class extends Original{constructor(...args){super(...args);window.testJetPeer=this}}});
 await peer.route('**/fixture',route=>route.fulfill({contentType:'text/html',body:'<canvas id="testscreen" width="960" height="540"></canvas>'}));await peer.goto(`http://127.0.0.1:${address.port}/fixture`);
 let socket,sequence=Promise.resolve();
 const deviceState={files:[],mounted:null,extension:'',powerActions:[],mutations:[],uploads:new Map()};
 await peer.exposeFunction('deviceRPC',request=>{
  const {method,params={}}=request;let result=null;
  switch(method){
   case 'getVirtualMediaState':result=deviceState.mounted;break;
   case 'listStorageFiles':result={files:deviceState.files};break;
   case 'getStorageSpace':result={bytesFree:1024**3,bytesUsed:0};break;
   case 'getActiveExtension':result=deviceState.extension;break;
   case 'getATXState':result={power:true,hdd:false};break;
   case 'setActiveExtension':deviceState.extension=params.extensionId;deviceState.mutations.push(method);break;
   case 'setATXPowerAction':deviceState.powerActions.push(params.action);break;
   case 'startStorageFileUpload':{const id='upload_'+require('node:crypto').randomUUID();deviceState.uploads.set(id,params);result={dataChannel:id,alreadyUploadedBytes:0};break}
   case 'mountWithStorage':deviceState.mounted={source:'Storage',filename:params.filename,size:deviceState.files.find(f=>f.filename===params.filename)?.size,mode:params.mode};deviceState.mutations.push(method);break;
   case 'mountWithHTTP':deviceState.mounted={source:'HTTP',url:params.url,size:1024,mode:params.mode};deviceState.mutations.push(method);break;
   case 'unmountImage':deviceState.mounted=null;deviceState.mutations.push(method);break;
   case 'deleteStorageFile':deviceState.files=deviceState.files.filter(f=>f.filename!==params.filename);deviceState.mutations.push(method);break;
  }
  return {jsonrpc:'2.0',id:request.id,result};
 });await peer.exposeFunction('deviceSignal',message=>{if(socket?.readyState===1)socket.send(JSON.stringify(message))});
 await peer.evaluate(()=>{
  window.packets=[];window.rpcs=[];let pc,ice=[];
  window.receiveSignal=async message=>{
   if(message.type==='offer'){
    pc?.close();pc=new RTCPeerConnection({iceServers:[]});window.devicePeer=pc;
    pc.onicecandidate=({candidate})=>{if(candidate)window.deviceSignal({type:'new-ice-candidate',data:candidate.toJSON()})};
    pc.ondatachannel=({channel})=>{channel.binaryType='arraybuffer';channel.onmessage=e=>{if(channel.label==='hidrpc')window.packets.push(Array.from(new Uint8Array(e.data)));else {const message=JSON.parse(e.data);window.rpcs.push(message);void window.deviceRPC(message).then(reply=>{if(channel.readyState==='open')channel.send(JSON.stringify(reply))})}}};
    const canvas=document.getElementById('testscreen'),ctx=canvas.getContext('2d');ctx.fillStyle='#18414a';ctx.fillRect(0,0,960,540);ctx.fillStyle='white';ctx.font='40px sans-serif';ctx.fillText('JetKVM · WebRTC Testbild',80,230);pc.addTrack(canvas.captureStream(10).getVideoTracks()[0]);
    setInterval(()=>{ctx.fillStyle=Date.now()%200<100?'#18414a':'#18414b';ctx.fillRect(0,0,1,1)},100);
    await pc.setRemoteDescription(JSON.parse(atob(message.data.sd)));for(const c of ice)await pc.addIceCandidate(c);ice=[];await pc.setLocalDescription(await pc.createAnswer());await window.deviceSignal({type:'answer',data:btoa(JSON.stringify(pc.localDescription))});
   }else if(message.type==='new-ice-candidate'){if(pc?.remoteDescription)await pc.addIceCandidate(message.data);else ice.push(message.data)}
  };
 });
 const jet=http.createServer(async(req,res)=>{res.setHeader('Content-Type','application/json');if(req.url.startsWith('/storage/upload?')){assert.equal(req.headers.cookie,'authToken=fixture-cookie');const id=new URL(req.url,'http://fixture').searchParams.get('uploadId'),upload=deviceState.uploads.get(id);assert.ok(upload);let total=0;for await(const chunk of req){total+=chunk.length;assert.ok(chunk.every(b=>b===0x7f))}assert.equal(total,upload.size);deviceState.files.push({filename:upload.filename,size:total});deviceState.uploads.delete(id);res.end('{}')}else if(req.url==='/device'){res.statusCode=req.headers.cookie==='authToken=fixture-cookie'?200:401;res.end(JSON.stringify(res.statusCode===200?{authMode:'password',deviceId:'fixture'}:{error:'Unauthorized'}))}else if(req.url==='/auth/login-local'){let body='';for await(const b of req)body+=b;assert.equal(JSON.parse(body).password,'jet-fixture-password');res.setHeader('Set-Cookie','authToken=fixture-cookie; HttpOnly');res.end('{}')}else{res.writeHead(404);res.end('{}')}});
 const wss=new WebSocketServer({noServer:true});jet.on('upgrade',(req,s,head)=>{assert.equal(req.headers.cookie,'authToken=fixture-cookie');wss.handleUpgrade(req,s,head,ws=>{socket=ws;ws.send(JSON.stringify({type:'device-metadata',data:{deviceVersion:'test-fixture'}}));ws.on('message',bytes=>{if(bytes.toString()==='ping'){ws.send('pong');return}sequence=sequence.then(()=>peer.evaluate(message=>window.receiveSignal(message),JSON.parse(bytes.toString()))).catch(e=>errors.push(e.message))})})});jet.listen(0,'127.0.0.1');await once(jet,'listening');
 try{
  await page.goto(`http://127.0.0.1:${address.port}`);await page.getByLabel('Benutzername',{exact:true}).fill('admin');await page.getByLabel('Kennwort',{exact:true}).fill('browser-test-password');await page.getByRole('button',{name:'Workspace öffnen',exact:true}).click();
  await page.getByRole('button',{name:'Gerät hinzufügen',exact:true}).first().click();await page.getByLabel('Gerätetyp',{exact:true}).selectOption('jetkvm');await expect(page.getByLabel('Benutzername',{exact:true})).toHaveCount(0);await expect(page.getByLabel('AMT-TLS-Kompatibilitätsmodus')).toHaveCount(0);
  await page.getByLabel('Gerätename',{exact:true}).fill('JetKVM Test');await page.getByLabel('IP-Adresse oder Hostname',{exact:true}).fill('127.0.0.1');await page.getByLabel('Port',{exact:true}).fill(String(jet.address().port));await page.getByLabel('Lokales JetKVM-Kennwort',{exact:true}).fill('jet-fixture-password');await page.getByRole('button',{name:'Gerät speichern',exact:true}).click();
  await expect(page.locator('.device-row')).toHaveCount(1);await expect(page.getByRole('button',{name:'SOL-Konsole öffnen',exact:true})).toHaveCount(0);await page.getByRole('button',{name:'Prüfen',exact:true}).click();await expect(page.locator('.device-row .badge')).toHaveText('Erreichbar');assert.ok(!fs.readFileSync(path.join(directory,'devices.json'),'utf8').includes('jet-fixture-password'));
  await page.reload();await expect(page.locator('.device-row .badge')).toHaveText('Erreichbar');await page.getByRole('button',{name:'Gerät bearbeiten',exact:true}).click();await expect(page.getByLabel('Gerätetyp',{exact:true})).toHaveValue('jetkvm');await expect(page.getByLabel('Lokales JetKVM-Kennwort',{exact:true})).toHaveValue('');await page.getByRole('button',{name:'Schließen',exact:true}).click();
  await page.getByRole('button',{name:'KVM öffnen',exact:true}).click();await expect(page.locator('.kvm-status-text')).toHaveText('Verbunden',{timeout:20000});await expect.poll(()=>page.locator('video').evaluate(v=>v.videoWidth)).toBeGreaterThanOrEqual(320);
  await page.getByRole('button',{name:'Fokusmodus',exact:true}).click();
  await expect(page.locator('.focus-panel video')).toBeVisible();
  await page.getByRole('button',{name:'Fokusmodus beenden'}).click();
  await expect(page.locator('.focus-panel')).toHaveCount(0);
  await expect(page.locator('.kvm-status-text')).toHaveText('Verbunden');
  const tools=page.getByRole('button',{name:'KVM-Werkzeuge'});
  await tools.click();
  await expect(page.locator('.console-drawer')).toContainText('KiB/s',{timeout:6500});
  await tools.click();
  const picture=page.waitForEvent('download');
  await page.getByRole('button',{name:'Bild als PNG speichern'}).click();
  const data=fs.readFileSync(await (await picture).path());
  assert.equal(data.readUInt32BE(16),await page.locator('video').evaluate(v=>v.videoWidth));
  const popupPromise=page.waitForEvent('popup');
  await page.getByRole('button',{name:'In eigenem Fenster öffnen'}).click();
  const popup=await popupPromise;
  await expect.poll(()=>popup.locator('video').evaluate(v=>!v.paused&&v.videoWidth>=320)).toBe(true);
  await checkPopupFit(popup);
  await popup.close();
  await expectPictureFit(page);
  await expect.poll(()=>page.locator('video').evaluate(v=>!v.paused&&v.videoWidth>=320)).toBe(true);
  await page.locator('video').dispatchEvent('keydown',{key:'a',code:'KeyA'});assert.equal((await peer.evaluate(()=>window.packets)).filter(p=>p[0]===5).length,0);
  await page.getByRole('button',{name:'Tastatur & Maus aktivieren',exact:true}).click();await expect(page.locator('video')).toBeFocused();await page.locator('video').click();await page.locator('video').dispatchEvent('keydown',{key:'z',code:'KeyY'});await page.locator('video').dispatchEvent('keyup',{key:'z',code:'KeyY'});await expect.poll(()=>peer.evaluate(()=>window.packets.some(p=>p.join(',')==='5,28,1'))).toBe(true);
  const pointers=(await peer.evaluate(()=>window.packets)).filter(p=>p[0]===3);assert.ok(pointers.length);const v=new DataView(new Uint8Array(pointers.at(-1)).buffer);assert.ok(Math.abs(v.getInt32(1)-16384)<100);assert.ok(Math.abs(v.getInt32(5)-16384)<100);
  await page.locator('video').dispatchEvent('keydown',{code:'ControlLeft',key:'Control'});await page.getByRole('button',{name:'Einstellungen',exact:true}).click();await expect.poll(()=>peer.evaluate(()=>window.packets.some(p=>p.join(',')==='5,224,0'))).toBe(true);
  await page.locator('nav').getByRole('button',{name:/^KVM & SOL/}).click();
  await page.locator('.jet-toolbar').getByRole('button',{name:'Medien',exact:true}).click();const media=page.getByRole('region',{name:'JetKVM Medien',exact:true});
  await expect(media).toContainText('Kein Medium verbunden');await page.getByLabel('JetKVM-Mediendatei',{exact:true}).setInputFiles({name:'fixture.iso',mimeType:'application/octet-stream',buffer:Buffer.alloc(4096,0x7f)});await media.getByRole('button',{name:'Auf JetKVM hochladen',exact:true}).click();await expect(media).toContainText('Datei auf JetKVM gespeichert.');await page.screenshot({path:path.join(root,'artifacts/jetkvm-media-tools.png'),fullPage:true});assert.equal(deviceState.files[0].size,4096);assert.equal(deviceState.mounted,null);
  await media.getByRole('button',{name:'Verbinden',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'Abbrechen',exact:true}).click();assert.equal(deviceState.mounted,null);
  await media.getByRole('button',{name:'Verbinden',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'Medium verbinden',exact:true}).click();await expect(media).toContainText('Medium verbunden');await expect(media.getByRole('button',{name:'Datei fixture.iso löschen',exact:true})).toBeDisabled();assert.equal(deviceState.mounted.mode,'CDROM');
  async function eject(){await media.getByRole('button',{name:'Auswerfen',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'Auswerfen',exact:true}).click();await expect(media).toContainText('Kein Medium verbunden')}
  await eject();await page.getByLabel('JetKVM-Laufwerkstyp',{exact:true}).selectOption('Disk');await page.getByLabel('JetKVM-Medien-URL',{exact:true}).fill('https://images.example/rescue.img');await media.getByRole('button',{name:'URL verbinden',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'Medium verbinden',exact:true}).click();await expect(media).toContainText('https://images.example/rescue.img');assert.equal(deviceState.mounted.mode,'Disk');await eject();
  await media.getByRole('button',{name:'Datei fixture.iso löschen',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'Abbrechen',exact:true}).click();assert.equal(deviceState.files.length,1);await media.getByRole('button',{name:'Datei fixture.iso löschen',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'Datei löschen',exact:true}).click();await expect(media).toContainText('Noch keine Dateien');
  await page.locator('.jet-toolbar').getByRole('button',{name:'ATX',exact:true}).click();const atx=page.getByRole('region',{name:'JetKVM ATX-Steuerung',exact:true});await expect(atx.getByRole('button',{name:'Power-Taste kurz',exact:true})).toHaveCount(0);await atx.getByRole('button',{name:'ATX-Erweiterung auswählen',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'ATX auswählen',exact:true}).click();await expect(atx).toContainText('ATX ausgewählt');await expect(atx).toContainText('Power-LED: An');
  await atx.getByRole('button',{name:'Power-Taste kurz',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'Abbrechen',exact:true}).click();assert.equal(deviceState.powerActions.length,0);
  for(const [button,confirm]of [['Power-Taste kurz','Power-Taste drücken'],['Power-Taste 5 s','5 Sekunden drücken'],['Reset-Taste','Reset ausführen']]){await atx.getByRole('button',{name:button,exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:confirm,exact:true}).click();await expect(atx).toContainText('JetKVM hat den Tastendruck ausgeführt.')}
  await page.screenshot({path:path.join(root,'artifacts/jetkvm-atx-tools.png'),fullPage:true});assert.deepEqual(deviceState.powerActions,['power-short','power-long','reset']);await atx.getByRole('button',{name:'Werkzeuge schließen',exact:true}).click();
  for(const design of ['Serein','Luma','Orbit']){
   await page.setViewportSize({width:1512,height:1080});await page.getByRole('button',{name:'Design auswählen',exact:true}).click();await page.getByRole('dialog',{name:'Design auswählen',exact:true}).getByRole('button',{name:'Design '+design,exact:true}).click();await page.getByRole('button',{name:'Designauswahl schließen',exact:true}).click();
   await page.locator('nav').getByRole('button',{name:/^KVM & SOL/}).click();await expect(page.locator('.kvm-status-text')).toHaveText('Verbunden');await page.screenshot({path:path.join(root,`artifacts/jetkvm-${design.toLowerCase()}.png`),fullPage:true});
   await page.locator('nav').getByRole('button',{name:/^Geräte/}).click();await page.getByRole('button',{name:'Gerät hinzufügen',exact:true}).first().click();await page.getByLabel('Gerätetyp',{exact:true}).selectOption('jetkvm');await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await expect(page.getByRole('button',{name:'Gerät speichern',exact:true})).toBeVisible();await page.getByRole('button',{name:'Schließen',exact:true}).click();
  }
  await page.setViewportSize({width:1512,height:1080});await page.locator('nav').getByRole('button',{name:/^KVM & SOL/}).click();await page.getByRole('button',{name:'Verbindung trennen',exact:true}).click();await expect.poll(()=>service.controller.sessions.size).toBe(0);await expect.poll(()=>page.evaluate(()=>window.testJetPeer.connectionState)).toBe('closed');
  assert.deepEqual(errors,[]);const report={ok:true,actualWebRTC:true,video:'WebRTC-Testbild empfangen',deviceForm:true,encryptedPassword:true,persisted:true,germanKeyboard:true,pointerAt120Percent:true,releaseOnNavigation:true,designs:3,mobile:true,cleanup:true,mediaUpload:true,storedAndUrlMount:true,ejectAndDelete:true,atxActionsConfirmed:true,cancelPreventsAction:true};fs.writeFileSync(path.join(root,'artifacts/jetkvm-browser-check.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
 }catch(e){await page.screenshot({path:path.join(root,'artifacts/jetkvm-ui-failure.png'),fullPage:true});console.error(e.message);process.exitCode=1}
 finally{socket?.terminate();wss.close();jet.closeAllConnections();await new Promise(r=>jet.close(r));await browser.close();await service.close();fs.rmSync(directory,{recursive:true,force:true})}
})().catch(e=>{console.error(e.message);process.exitCode=1});
