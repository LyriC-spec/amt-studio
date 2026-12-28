const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {chromium,expect}=require('@playwright/test'),{createServer}=require('../server/server.cjs');
const root=path.join(__dirname,'..'),directory=fs.mkdtempSync(path.join(os.tmpdir(),'amt-consoles-ui-'));
(async()=>{
 const service=createServer({directory}),address=await service.listen(0),browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1512,height:1080}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  const device={id:'11111111-1111-4111-8111-111111111111',name:'Console Test',host:'127.0.0.1',username:'admin',group:'Lab',permissions:['view','control','sol']},listeners=new Set(),sessions=new Map();
  window.consoleTest={packets:[],starts:[],stops:[],rejects:0,stopDelay:0,startDelay:0,completedStarts:0,activeKvm:()=>[...sessions.values()].filter(s=>s.protocol==='kvm').length,failKvm:()=>{for(const [id,s]of sessions)if(s.protocol==='kvm')emit(id,'error',{message:'Simulierter Verbindungsabbruch'})}};
  const emit=(sessionId,type,extra={})=>listeners.forEach(fn=>fn({sessionId,type,...extra}));
  const data=(id,bytes)=>queueMicrotask(()=>emit(id,'data',{data:new Uint8Array(bytes)}));
  window.amt={browser:true,onKvm:fn=>{listeners.add(fn);return()=>listeners.delete(fn)},list:async()=>({ok:true,data:{devices:[device],groups:[],user:{username:'tester',role:'admin'},encryptionAvailable:true}}),
   startKvm:async(_,id)=>{if([...sessions.values()].some(s=>s.protocol==='kvm')){window.consoleTest.rejects++;return{ok:false,error:'Sitzung bereits aktiv.'}}window.consoleTest.starts.push({id,protocol:'kvm'});await new Promise(resolve=>setTimeout(resolve,window.consoleTest.startDelay));sessions.set(id,{protocol:'kvm',stage:0});window.consoleTest.completedStarts++;queueMicrotask(()=>{emit(id,'ready');data(id,new TextEncoder().encode('RFB 003.008\n'))});return{ok:true,data:{decimationSupported:true}}},
   stopKvm:async id=>{await new Promise(resolve=>setTimeout(resolve,window.consoleTest.stopDelay));sessions.delete(id);window.consoleTest.stops.push(id);return{ok:true}},
   action:async(action,p={})=>{
    if(action==='checkUpdate')return{ok:true,data:{installed:'0.3.3',available:'0.10.0',hasUpdate:true,platform:'arm64',release:'https://github.com/LyriC-spec/amt-studio/releases/tag/v0.10.0',download:'https://github.com/LyriC-spec/amt-studio/releases/download/v0.10.0/amt-studio-0.10.0-linux-arm64.tar.gz',checksum:'https://github.com/LyriC-spec/amt-studio/releases/download/v0.10.0/amt-studio-0.10.0-linux-arm64.tar.gz.sha256'}};
    if(action==='startSol'){sessions.set(p.sessionId,{protocol:'sol'});window.consoleTest.starts.push({id:p.sessionId,protocol:'sol'});queueMicrotask(()=>{emit(p.sessionId,'ready');data(p.sessionId,new TextEncoder().encode('Serielle Testkonsole\r\n> '))})}
    if(action==='stopSession'){sessions.delete(p.sessionId);window.consoleTest.stops.push(p.sessionId)}
    return{ok:true,data:[]};
   },
   sendKvm:(id,bytes)=>{const session=sessions.get(id);if(!session)return;if(session.protocol==='sol'){window.consoleTest.packets.push({protocol:'sol',bytes:Array.from(bytes)});data(id,bytes);return}
    if(session.stage===0){session.stage=1;data(id,[1,1]);return}if(session.stage===1){session.stage=2;data(id,[0,0,0,0]);return}if(session.stage===2){session.stage=3;const init=new Uint8Array(24),v=new DataView(init.buffer);v.setUint16(0,640);v.setUint16(2,360);init.set([16,16,0,1,0,31,0,63,0,31,11,5,0,0,0,0],4);data(id,init);return}
    if(bytes[0]===4||bytes[0]===5)window.consoleTest.packets.push({protocol:'kvm',bytes:Array.from(bytes)});
    if(bytes[0]===6){data(id,[3,0,0,0,0,0,0,14,0,75,118]);data(id,[109,69,120,116,67,109,100,0,1,2,1])}
   }};
 });
 async function key(code,key,type='keydown',extra={}){await page.locator('canvas').dispatchEvent(type,{code,key,bubbles:true,cancelable:true,...extra})}
 try{
  await page.goto(`http://127.0.0.1:${address.port}`);await page.getByRole('button',{name:'KVM öffnen',exact:true}).click();await expect(page.locator('.kvm-status-text')).toHaveText('Verbunden');
  await expect(page.getByText('Pixelreduktion aktiv', {exact:false})).toBeVisible();
  await key('KeyA','a');assert.equal((await page.evaluate(()=>window.consoleTest.packets)).length,0);
  await page.getByRole('button',{name:'Tastatur & Maus aktivieren',exact:true}).click();await expect(page.locator('canvas')).toBeFocused();
  await page.locator('canvas').click();
  const pointer=await page.evaluate(()=>window.consoleTest.packets.filter(p=>p.bytes[0]===5).at(-1).bytes);
  const position=new DataView(new Uint8Array(pointer).buffer);assert.ok(Math.abs(position.getUint16(2)-320)<=1);assert.ok(Math.abs(position.getUint16(4)-180)<=1);
  for(const [code,char] of [['KeyY','z'],['KeyZ','y'],['Quote','ä'],['Semicolon','ö'],['BracketLeft','ü'],['Minus','ß'],['KeyQ','@'],['IntlBackslash','|']]){await key(code,char);await key(code,char,'keyup')}
  const down=await page.evaluate(()=>window.consoleTest.packets.filter(p=>p.protocol==='kvm'&&p.bytes[0]===4&&p.bytes[1]===1).map(p=>new DataView(new Uint8Array(p.bytes).buffer).getUint32(4)));for(const symbol of [121,122,39,59,91,45,113,0xffea,0x17170056])assert.ok(down.includes(symbol));
  await key('ControlLeft','Control');await page.getByRole('button',{name:'Einstellungen',exact:true}).click();const packets=await page.evaluate(()=>window.consoleTest.packets);assert.ok(packets.some(p=>p.bytes[0]===4&&p.bytes[1]===0&&new DataView(new Uint8Array(p.bytes).buffer).getUint32(4)===0xffe3));
  await page.getByRole('button',{name:'Auf Updates prüfen'}).click();
  await expect(page.getByRole('link',{name:'Docker-Archiv für ARM64'})).toHaveAttribute('href',/linux-arm64\.tar\.gz$/);
  await expect(page.getByRole('link',{name:'SHA-256-Prüfsumme'})).toHaveAttribute('href',/linux-arm64\.tar\.gz\.sha256$/);
  const startsBeforeLanguageChange=await page.evaluate(()=>window.consoleTest.starts.length);
  await page.getByLabel('Sprache',{exact:true}).selectOption('en');
  await expect(page.getByRole('heading',{name:'Workspace settings.'})).toBeVisible();
  await page.locator('nav').getByRole('button',{name:/^KVM & SOL/}).click();
  await expect(page.locator('.kvm-status-text')).toHaveText('Connected');
  await expect(page.getByLabel('KVM image size')).toBeVisible();
  await expect(page.getByText('Pixel reduction active', {exact:false})).toBeVisible();
  assert.equal(await page.evaluate(()=>window.consoleTest.starts.length),startsBeforeLanguageChange);
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByLabel('Language',{exact:true}).selectOption('de');
  await expect(page.getByRole('heading',{name:'So, wie du arbeitest.'})).toBeVisible();
  await page.locator('nav').getByRole('button',{name:/^Geräte/}).click();await page.getByRole('button',{name:'SOL-Konsole öffnen',exact:true}).click();await expect(page.locator('.sol-session [role=status]')).toHaveText('Verbunden');await expect(page.locator('.sol-session')).toContainText('Bytes empfangen');
  await page.locator('.sol-session .xterm-helper-textarea').fill('');await page.keyboard.type('SOL-Test');await expect.poll(async()=>await page.evaluate(()=>window.consoleTest.packets.filter(p=>p.protocol==='sol').flatMap(p=>p.bytes).length)).toBeGreaterThan(0);
  await page.getByRole('button',{name:'Einstellungen',exact:true}).click();await page.locator('nav').getByRole('button',{name:/^KVM & SOL/}).click();assert.equal((await page.evaluate(()=>window.consoleTest.starts.filter(s=>s.protocol==='sol'))).length,1);
  for(const design of ['Serein','Luma','Orbit']){await page.setViewportSize({width:1512,height:1080});await page.getByRole('button',{name:'Design auswählen',exact:true}).click();await page.getByRole('button',{name:'Design '+design,exact:true}).click();await page.getByRole('button',{name:'Designauswahl schließen',exact:true}).click();for(const width of [1512,390]){await page.setViewportSize({width,height:1080});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,design+' SOL '+width)}}
  await page.setViewportSize({width:1512,height:1080});await page.screenshot({path:path.join(root,'artifacts/sol-console.png'),fullPage:true});
  await page.getByRole('button',{name:'SOL trennen',exact:true}).click();assert.equal((await page.evaluate(()=>window.consoleTest.stops)).length,1);
  await page.locator('.session-tabs button').filter({hasText:'KVM'}).click();await page.screenshot({path:path.join(root,'artifacts/kvm-keyboard.png'),fullPage:true});
  for(const width of [1512,390]){await page.setViewportSize({width,height:1080});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'KVM '+width)}
  // Keep the server session reserved until a deliberately delayed stop finishes.
  await page.evaluate(()=>{window.consoleTest.stopDelay=300;window.consoleTest.failKvm()});
  await page.getByRole('button',{name:'Erneut verbinden',exact:true}).click();
  await expect(page.locator('.kvm-status-text')).toHaveText('Verbunden');
  assert.equal(await page.evaluate(()=>window.consoleTest.rejects),0);
  await page.getByLabel('Farbtiefe',{exact:true}).selectOption('8');
  await expect.poll(()=>page.evaluate(()=>window.consoleTest.starts.filter(s=>s.protocol==='kvm').length)).toBe(3);
  await expect(page.locator('.kvm-status-text')).toHaveText('Verbunden');
  assert.equal(await page.evaluate(()=>window.consoleTest.rejects),0);
  await page.evaluate(()=>{window.consoleTest.startDelay=300;window.consoleTest.stopDelay=0});
  await page.getByLabel('Farbtiefe',{exact:true}).selectOption('16');
  await expect.poll(()=>page.evaluate(()=>window.consoleTest.starts.filter(s=>s.protocol==='kvm').length)).toBe(4);
  await page.getByRole('button',{name:'Verbindung trennen',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>window.consoleTest.completedStarts)).toBe(4);
  await expect.poll(()=>page.evaluate(()=>window.consoleTest.activeKvm())).toBe(0);

  await page.evaluate(()=>{
    localStorage.setItem('amt-design','luma');
    localStorage.setItem('amt-interface-scale','120');
  });
  await page.setViewportSize({width:1280,height:720});
  await page.reload();
  const openKvm=page.getByRole('button',{name:'KVM mit Console Test verbinden',exact:true});
  await openKvm.waitFor();
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  assert.ok(await page.evaluate(()=>scrollY>0),'device page can be scrolled behind the Luma navigation');
  await page.locator('nav').getByRole('button',{name:/^KVM & SOL/}).click();
  const headingBelowNavigation=()=>page.evaluate(()=>{
    const heading=document.querySelector('.session-heading h1').getBoundingClientRect();
    const nav=document.querySelector('.sidebar').getBoundingClientRect();
    return heading.height>0&&heading.top>=nav.bottom&&heading.bottom<=innerHeight;
  });
  await expect.poll(headingBelowNavigation).toBe(true);

  await page.locator('nav').getByRole('button',{name:/^Geräte/}).click();
  await openKvm.click();
  await expect(page.locator('.kvm-status-text')).toHaveText('Verbunden');
  const pictureSize=page.getByLabel('KVM-Bildgröße');
  const imageDimensions=()=>page.locator('canvas').evaluate(canvas=>{
    const {width,height}=canvas.getBoundingClientRect();
    return [Math.round(width),Math.round(height)];
  });
  await pictureSize.selectOption('100');
  await expect.poll(imageDimensions).toEqual([640,360]);
  await pictureSize.selectOption('200');
  await expect.poll(imageDimensions).toEqual([1280,720]);
  await expect.poll(()=>page.locator('.kvm-picture-viewport').evaluate(view=>view.scrollHeight>view.clientHeight)).toBe(true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.getByRole('button',{name:'Tastatur & Maus aktivieren',exact:true}).click();
  const point=await page.locator('.kvm-picture-viewport').evaluate(view=>{
    view.scrollTo(120,80);
    const windowRect=view.getBoundingClientRect(),canvas=view.querySelector('canvas'),rect=canvas.getBoundingClientRect();
    const x=Math.floor(windowRect.left+windowRect.width/2),y=Math.floor(windowRect.top+windowRect.height/2);
    return {x,y,target:[Math.floor((x-rect.left)*canvas.width/rect.width),Math.floor((y-rect.top)*canvas.height/rect.height)]};
  });
  await page.mouse.click(point.x,point.y);
  const zoomedPoint=await page.evaluate(()=>{
    const {bytes}=window.consoleTest.packets.filter(p=>p.bytes[0]===5).at(-1);
    const pointer=new DataView(Uint8Array.from(bytes).buffer);
    return [pointer.getUint16(2),pointer.getUint16(4)];
  });
  assert.deepEqual(zoomedPoint,point.target);
  await page.getByRole('button',{name:'Steuerung beenden',exact:true}).click();
  await pictureSize.selectOption('fit');
  await expect.poll(()=>page.locator('.kvm-picture-viewport').evaluate(view=>view.scrollHeight<=view.clientHeight&&view.scrollWidth<=view.clientWidth)).toBe(true);
  await page.setViewportSize({width:390,height:740});
  await page.evaluate(()=>window.consoleTest.failKvm());
  await expect(page.getByRole('button',{name:'Erneut verbinden',exact:true})).toBeVisible();
  assert.ok(await page.locator('.amt-panel').evaluate(panel=>{
    const bounds=panel.getBoundingClientRect();
    const details=[...panel.querySelectorAll('.kvm-footer-details > span')];
    return details.length===3&&details.every(item=>{
      const rect=item.getBoundingClientRect();
      return rect.width>0&&rect.right<=bounds.right&&rect.bottom<=bounds.bottom;
    });
  }),'all AMT status text fits in the panel after the connection drops');

  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  await page.getByRole('button',{name:'Sitzung Console Test schließen',exact:true}).press('Enter');
  await expect(page.getByRole('heading',{name:'Ein Klick bis zur Konsole.'})).toBeVisible();
  await expect.poll(headingBelowNavigation).toBe(true);
  assert.deepEqual(errors,[]);
  const report={ok:true,emulatedTransport:true,viewOnlyBlocksInput:true,enableFocusesCanvas:true,germanKeyPackets:true,blurReleasesKeys:true,solSendReceive:true,solSurvivesNavigation:true,solCloseStopsSession:true,reconnectWaitsForStop:true,colorChangeWaitsForStop:true,lateStartCleanedUp:true,layouts:3,errors};fs.writeFileSync(path.join(root,'artifacts/consoles-browser-check.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
 }catch(error){await page.screenshot({path:path.join(root,'artifacts/consoles-ui-failure.png'),fullPage:true});console.error(error.message);process.exitCode=1}
 finally{await browser.close();await service.close();fs.rmSync(directory,{recursive:true,force:true})}
})().catch(error=>{console.error(error.message);process.exitCode=1});
