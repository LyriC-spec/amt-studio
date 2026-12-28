const {chromium,expect}=require('@playwright/test');
const {createServer}=require('../server/server.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {expectPictureFit,checkPopupFit}=require('./picture-fit.cjs');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'amt-studio-grid-'));
(async()=>{
 const server=createServer({directory}),{port}=await server.listen(0);
 const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1512,height:1000}});
 page.setDefaultTimeout(7500);
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 try{
  await page.addInitScript(()=>{
   const devices=Array.from({length:4},(_,i)=>({id:String(i+1),name:['Atlas','Boreas','Calypso','Delta'][i],group:i<2?'Lab':'Office',
    host:'192.0.2.'+(i+1),username:'admin',permissions:['view','manage','control'],hasPassword:true,fingerprint:'test'}));
   const listeners=new Set(),live=new Map();
   const emit=event=>listeners.forEach(f=>f(event));
   const send=(sessionId,bytes)=>queueMicrotask(()=>emit({sessionId,type:'data',data:new Uint8Array(bytes)}));
   window.grid={starts:0,inputs:0,drop(code){
    const sessionId=[...live.keys()][0];live.delete(sessionId);emit({sessionId,type:'closed',reason:code});
   }};
   window.amt={
    browser:true,onKvm:fn=>{listeners.add(fn);return()=>listeners.delete(fn)},
    list:async()=>({ok:true,data:{devices,user:{id:'tester',role:'admin',username:'Tester'}}}),
    inspect:async id=>id==='4'?{ok:false,error:'Timeout'}:{ok:true,data:{checkedAt:new Date().toISOString()}},
    action:async(op,p)=>{if(op==='saveNote')return {ok:true,data:{note:p.note}};return {ok:true,data:[]}},
    startKvm:async(device,id)=>{
     live.set(id,0);window.grid.starts++;
     queueMicrotask(()=>{emit({type:'ready',sessionId:id});send(id,new TextEncoder().encode('RFB 003.008\n'))});
     return {ok:true,data:{decimationSupported:true}};
    },
    stopKvm:async id=>{live.delete(id);return {ok:true}},
    sendKvm:(id,bytes)=>{
     const stage=live.get(id);if(stage==null)return;
     live.set(id,stage+1);
     if(!stage)return send(id,[1,1]);
     if(stage===1)return send(id,[0,0,0,0]);
     if(stage===2){
      const init=new Uint8Array(24),v=new DataView(init.buffer);
      v.setUint16(0,1920);v.setUint16(2,1080);init.set([16,16,0,1,0,31,0,63,0,31,11,5,0,0,0,0],4);
      return send(id,init);
     }
     if([4,5].includes(bytes[0]))window.grid.inputs++;
    }
   };
  });
  const button=name=>page.getByRole('button',{name,exact:true});
  await page.goto('http://127.0.0.1:'+port);
  await page.locator('.device-row').first().click({button:'right'});
  await expect(page.getByRole('dialog',{name:'Geräteaktionen'})).toContainText('Atlas');
  await page.keyboard.press('Escape');
  await button('Zu Favoriten hinzufügen · Boreas').click();
  await page.reload();
  await expect(page.locator('.device-row').first()).toContainText('Boreas');
  await button('Notiz bearbeiten').click();
  await page.getByLabel('Teamnotiz').fill('Rack 07');
  await button('Notiz speichern').click();
  await expect(page.locator('.device-note')).toContainText('Rack 07');
  await button('Dashboard').click();
  await expect(page.locator('.dash-ring')).toContainText('3 / 4');
  await expect(page.locator('.dashboard')).toContainText('Timeout');
  await page.mouse.move(0,0);
  await page.waitForTimeout(300);
  await page.screenshot({path:'artifacts/dashboard.png',fullPage:true});
  for(const design of ['Orbit','Luma','Serein']){
    await button('Design auswählen').click();await button('Design '+design).click();await button('Designauswahl schließen').click();
    for(const width of [390,1512]){
      await page.setViewportSize({width,height:1000});
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
  }
  await page.locator('.dash-row').first().getByRole('button',{name:'KVM'}).click();
  const select=page.getByLabel('KVM-Bildgröße');
  await select.selectOption('150');
  const box=page.locator('.kvm-picture-viewport');
  await box.evaluate(el=>el.scrollTo(200,120));
  await page.waitForTimeout(100);
  await button('2× KVM').click();
  const add=page.getByLabel('Gerät für die Mehrfachansicht');
  await add.selectOption('1');
  await expect(page.locator('.overview canvas:visible')).toHaveCount(2);
  await button('4× KVM').click();
  await add.selectOption('3');await add.selectOption('4');
  await expect(page.locator('.overview canvas:visible')).toHaveCount(4);
  await expect(page.locator('.overview .kvm-status-text')).toHaveText(Array(4).fill('Verbunden'));
  assert.equal(await page.locator('.overview .kvm-toolbar:visible').count(),0);
  for(const design of ['Serein','Orbit','Luma']){
   await button('Design auswählen').click();await button('Design '+design).click();await button('Designauswahl schließen').click();
   for(const width of [390,1512]){
    await page.setViewportSize({width,height:1000});
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await expect.poll(()=>page.locator('.overview canvas:visible').evaluateAll(nodes=>nodes.every(c=>c.clientWidth>100&&c.clientHeight>50))).toBe(true);
   }
  }
  // Only synthetic terminal screens go into visual regression artifacts.
  await page.locator('.overview canvas:visible').evaluateAll(nodes=>nodes.forEach((canvas,i)=>{
    const ctx=canvas.getContext('2d'),name=['boreas','atlas','calypso','delta'][i];
    ctx.fillStyle=['#121323','#191225','#101d20','#162031'][i];ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.font='44px monospace';ctx.fillStyle='#b9e3ce';ctx.fillText('lab@'+name+'  ~  $  systemctl is-system-running',80,106);
    ctx.fillStyle='#e6e9fa';ctx.fillText('running',80,184);
    ctx.fillStyle='#b9e3ce';ctx.fillText('lab@'+name+'  ~  $  _',80,270);
  }));
  await page.screenshot({path:'artifacts/multi.png',fullPage:true});
  await page.locator('.screen-focus').first().click();
  await expect(select.first()).toHaveValue('150');
  await expect.poll(()=>box.first().evaluate(el=>Math.round(el.scrollLeft))).toBe(200);
  assert.equal(await page.evaluate(()=>window.grid.starts),4);
  await button('KVM-Diagnose').click();
  await expect(page.locator('.kvm-diagnostics')).toContainText('Pixelreduktion unbekannt');
  await button('KVM-Diagnose').click();
  await button('Fokusmodus').click();
  await page.mouse.move(380,380);
  const panel=page.locator('.focus-panel');
  await expect(panel).toBeVisible();
  await expect.poll(()=>panel.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    return Math.max(Math.abs(rect.top),Math.abs(rect.left),Math.abs(rect.width-innerWidth),Math.abs(rect.height-innerHeight));
  })).toBeLessThan(2);
  await expect.poll(()=>panel.locator('.kvm-toolbar').evaluate(el=>el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(0);
  await expect.poll(()=>box.first().evaluate(el=>Math.round(el.scrollLeft))).toBe(200);
  await box.first().evaluate(el=>el.scrollTo(0,0));
  await page.waitForTimeout(150);
  await page.screenshot({path:'artifacts/focus.png'});
  await box.first().evaluate(el=>el.scrollTo(200,120));
  await page.waitForTimeout(150);
  await button('Werkzeugleiste einblenden').hover();
  await expect(panel.locator('.kvm-toolbar')).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(select.first()).toHaveValue('150');
  assert.equal(await page.evaluate(()=>window.grid.starts),4);
  await button('Tastatur & Maus aktivieren').click();
  await page.evaluate(()=>window.grid.drop('DISCONNECTED'));
  await expect(page.locator('.retry-note')).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>window.grid.starts)).toBe(5);
  await expect(button('Tastatur & Maus aktivieren')).toBeVisible();
  assert.equal(await page.evaluate(()=>window.grid.inputs),0);
  await page.reload();
  await button('KVM mit Boreas verbinden').waitFor();
  await page.getByRole('button',{name:'Schnellzugriff',exact:true}).click();
  await expect(page.getByRole('textbox',{name:'Schnellzugriff'})).toBeFocused();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  const search=page.getByRole('textbox',{name:'Schnellzugriff'});
  await search.fill('Lab Boreas');
  await page.screenshot({path:'artifacts/quick.png'});
  await search.press('Enter');
  await expect(select).toHaveValue('150');
  await expect.poll(()=>box.evaluate(el=>Math.round(el.scrollLeft))).toBe(200);
  const popupPromise=page.waitForEvent('popup');
  await button('In eigenem Fenster öffnen').click();
  const popup=await popupPromise;
  await expect(popup.locator('.kvm-status-text')).toHaveText('Verbunden');
  await expect(popup.getByLabel('KVM-Bildgröße')).toHaveValue('150');
  await checkPopupFit(popup);
  // Docking closes the window during the click, possibly before Chromium acknowledges it.
  const closed=popup.waitForEvent('close');
  await popup.getByRole('button',{name:'Ins Hauptfenster holen'}).click().catch(error=>{
    if(!popup.isClosed())throw error;
  });
  await closed;
  await expectPictureFit(page);
  await button('KVM-Werkzeuge').click();
  await expectPictureFit(page);
  await button('KVM-Werkzeuge').click();
  await expectPictureFit(page);
  await select.selectOption('150');
  await expect(page.locator('.kvm-status-text')).toHaveText('Verbunden');
  assert.equal(await page.evaluate(()=>window.grid.starts),1);
  const png=page.waitForEvent('download');
  await button('Bild als PNG speichern').click();
  const download=await png;
  const data=fs.readFileSync(await download.path());
  assert.equal(data.toString('ascii',1,4),'PNG');assert.equal(data.readUInt32BE(16),1920);assert.equal(data.readUInt32BE(20),1080);
  await button('KVM-Werkzeuge').click();
  await expect(page.locator('.console-drawer')).toContainText('KiB/s');
  await expect(page.getByLabel('Textvorschau')).toHaveCount(0);
  await button('Tastatur & Maus aktivieren').click();
  await page.getByLabel('Textvorschau').fill('Helios');
  await page.getByLabel('Makroname').fill('Label');
  await button('Makro speichern').click();
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{readText:async()=>'hostname\n'}})&&true);
  await button('Zwischenablage lesen').click();
  await expect(page.getByLabel('Textvorschau')).toHaveValue('hostname\n');
  await button('Senden prüfen').click();
  await expect(page.locator('.console-drawer')).toContainText('1 × Enter');
  await page.locator('canvas:visible').evaluate(canvas=>{
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#101221';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.font='21px monospace';ctx.fillStyle='#b9e3ce';
    ctx.fillText('lab@boreas  ~  $  uptime',165,117);
    ctx.fillStyle='#e6e9fa';ctx.fillText('09:20:14 up 24 days,  1 user,  load average: 0.02, 0.03, 0.00',165,150);
    ctx.fillStyle='#b9e3ce';ctx.fillText('lab@boreas  ~  $  _',165,183);
  });
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:'artifacts/typing.png',fullPage:true});
  await page.locator('.console-drawer').getByText('Abbrechen').click();
  assert.equal(await page.evaluate(()=>window.grid.inputs),0);
  await page.getByLabel('Gespeicherte Makros').selectOption('0');
  await button('Senden prüfen').click();
  await button('Jetzt senden').click();
  await expect.poll(()=>page.evaluate(()=>window.grid.inputs)).toBe(14);
  await button('KVM-Werkzeuge').click();
  await button('Tastenkombination').click();
  await page.locator('.console-drawer').getByText('Alt',{exact:true}).click();
  await page.getByLabel('Taste',{exact:true}).selectOption('F4');
  await button('Senden prüfen').click();
  await button('Jetzt senden').click();
  await expect.poll(()=>page.evaluate(()=>window.grid.inputs)).toBe(18);
  await button('Steuerung beenden').click();
  console.log('Context, keyboard search, pop-out, PNG, view lock, text confirmation and key macros OK');
  await page.evaluate(()=>window.grid.drop(undefined));
  await page.waitForTimeout(2400);
  assert.equal(await page.evaluate(()=>window.grid.starts),1);
  assert.deepEqual(errors,[]);
  // Exercise the real event socket with an isolated account. No device network access.
  await server.identity.setup(fs.readFileSync(server.identity.setupFile,'utf8'),'test-admin','browser-check-034');
  const actual=await browser.newPage();
  actual.setDefaultTimeout(7500);
  await actual.addInitScript(()=>{
    const Ws=window.WebSocket;
    window.WebSocket=class extends Ws{constructor(...a){super(...a);window.testSocket=this}};
  });
  await actual.goto('http://127.0.0.1:'+port);
  await actual.locator('input[autocomplete=username]').fill('test-admin');
  await actual.locator('input[type=password]').fill('browser-check-034');
  await actual.locator('.login-submit').click();
  await expect(actual.locator('nav')).toBeVisible();
  await actual.evaluate(()=>{window.previousSocket=window.testSocket;window.testSocket.close()});
  await expect(actual.locator('.connection-banner')).toBeVisible();
  await expect.poll(()=>actual.evaluate(()=>window.previousSocket!==window.testSocket&&window.testSocket.readyState===1),{timeout:8000}).toBe(true);
  await expect(actual.locator('.connection-banner')).toHaveCount(0);
  await actual.close();
  console.log('Live team WebSocket recovery OK');
  console.log('Dashboard, favorites, notes, 2/4 views, 3 designs, zoom + scroll, retry, deliberate stop OK');
 }catch(error){await page.screenshot({path:'artifacts/grid-error.png',fullPage:true});throw error}
 finally{await browser.close();await server.close();fs.rmSync(directory,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exitCode=1});
