const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {chromium,expect}=require('@playwright/test'),{createServer}=require('../server/server.cjs');
const root=path.join(__dirname,'..'),directory=fs.mkdtempSync(path.join(os.tmpdir(),'amt-snapshot-ui-'));
(async()=>{let service=createServer({directory});let address=await service.listen(0);await service.identity.setup(fs.readFileSync(service.identity.setupFile,'utf8'),'snapshotadmin','snapshot-test-password');const group=service.controller.groups.save({name:'Lab'}),[device]=service.controller.store.save({name:'Testsystem',host:'127.0.0.1',username:'admin',group:'Lab',groupId:group.id});service.controller.store.trust(device.id,'ab'.repeat(32));service.controller.ws=async()=>({hostName:'saved-host',firmware:'19.0.5',powerState:'2',kvm:{EnabledByMEBx:'true'}});
 const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1512,height:1020}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 async function login(){await page.getByLabel('Benutzername',{exact:true}).fill('snapshotadmin');await page.getByLabel('Kennwort',{exact:true}).fill('snapshot-test-password');await page.getByRole('button',{name:'Workspace öffnen',exact:true}).click();await page.locator('.device-row').first().waitFor()}
 async function cached(){await page.locator('.device-row .badge.cached').waitFor();assert.equal(await page.locator('.device-row .badge.online').count(),0);await page.getByText('Zertifikat gespeichert',{exact:true}).waitFor();await page.getByText('Intel AMT 19.0.5',{exact:true}).waitFor();await page.getByText('saved-host',{exact:true}).waitFor();assert.match(await page.locator('.snapshot-note').textContent(),/Gespeicherter Stand vom/)}
 try{await page.setViewportSize({width:390,height:820});
  await page.goto(`http://127.0.0.1:${address.port}`);
  await page.getByLabel('Sprache',{exact:true}).selectOption('en');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await expect(page.getByRole('heading',{name:'Welcome back.'})).toBeVisible();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.setViewportSize({width:1512,height:1020});
  await page.getByLabel('Username',{exact:true}).fill('snapshotadmin');
  await page.getByLabel('Password',{exact:true}).fill('bad-test-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByRole('alert')).toHaveText(/Username|password|sign-in/i);
  await page.getByLabel('Password',{exact:true}).fill('snapshot-test-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.locator('.device-row').first().waitFor();
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByLabel('Language',{exact:true}).selectOption('de');
  await page.locator('nav').getByRole('button',{name:/^Geräte/}).click();
  await page.getByRole('button',{name:'Prüfen',exact:true}).click();await page.locator('.details .badge.online').waitFor();await page.getByRole('button',{name:'Teamserver',exact:true}).click();await page.getByRole('button',{name:'Abmelden',exact:true}).click();await login();await cached();
  await service.close();service=createServer({directory});address=await service.listen(0);await page.goto(`http://127.0.0.1:${address.port}`);await login();await cached();
  await page.getByRole('button',{name:'Gerät bearbeiten',exact:true}).click();await page.getByLabel('Gerätename',{exact:true}).fill('Umbenannt');await page.getByRole('button',{name:'Gerät speichern',exact:true}).click();await page.locator('.device-modal').waitFor({state:'hidden'});await cached();
  service.controller.ws=async()=>{throw new Error('Test: Gerät vorübergehend offline')};await page.getByRole('button',{name:'Prüfen',exact:true}).click();await page.getByText('Test: Gerät vorübergehend offline',{exact:true}).waitFor();await page.getByText('Intel AMT 19.0.5',{exact:true}).waitFor();await page.reload();await cached();
  for(const design of ['Serein','Luma','Orbit']){await page.setViewportSize({width:1512,height:1020});await page.getByRole('button',{name:'Design auswählen',exact:true}).click();await page.getByRole('button',{name:'Design '+design,exact:true}).click();await page.getByRole('button',{name:'Designauswahl schließen',exact:true}).click();for(const width of [1512,390]){await page.setViewportSize({width,height:1020});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,design+' '+width)}}assert.deepEqual(errors,[]);await page.setViewportSize({width:1512,height:1020});await page.screenshot({path:path.join(root,'artifacts/snapshot-relogin.png'),fullPage:true});const result={ok:true,relogin:true,serverRestart:true,rename:true,failedReadPreservesSnapshot:true,certificateRetained:true,cachedNotReportedOnline:true,layouts:3,errors};fs.writeFileSync(path.join(root,'artifacts/snapshot-browser-check.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }catch(error){await page.screenshot({path:path.join(root,'artifacts/snapshot-ui-failure.png'),fullPage:true});console.error(error.message);process.exitCode=1}finally{await browser.close();await service.close();fs.rmSync(directory,{recursive:true,force:true})}
})().catch(error=>{console.error(error.message);process.exitCode=1});
