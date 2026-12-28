const {chromium,expect}=require('@playwright/test');
const {createServer}=require('../server/server.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');

(async()=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'amt-rack-'));
  const server=createServer({directory}),{port}=await server.listen(0);
  const browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1600,height:1100}});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(7500);
  const button=name=>page.getByRole('button',{name,exact:true});
  const checkWidth=async()=>{
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  };
  try{
    const password='local-browser-fixture';
    await server.identity.setup(fs.readFileSync(server.identity.setupFile,'utf8'),'admin',password);
    const {controller}=server;
    const lab=controller.groups.save({name:'Studio Nord'}),office=controller.groups.save({name:'Werkstatt'});
    const names=['Atlas','Boreas','Calypso','Delta','Equinox','Fjord','Gemini','Helios','Io','Juno','Kepler','Lyra'];
    for(const [i,name] of names.entries()){
      const group=i<7?lab:office;
      const records=controller.store.save({name,kind:i%4===2?'jetkvm':'amt',username:'admin',
        password,host:'192.0.2.'+(10+i),groupId:group.id,group:group.name});
      controller.store.trust(records.at(-1).id,'ab'.repeat(32));
      if(i===0)controller.store.get(records.at(-1).id).certificate={
        fingerprint:'ab'.repeat(32),validFrom:new Date(Date.now()-86400000).toISOString(),validTo:new Date(Date.now()+86400000).toISOString()
      };
    }
    const original=controller.action.bind(controller);
    controller.action=async(ctx,op,p)=>{
      if(op==='inspect'){
        if(['Delta','Io'].includes(controller.store.get(p.id).name))throw new Error('Timeout');
        return {checkedAt:new Date().toISOString()};
      }
      if(!['list','saveRack','consoleSessions'].includes(op))throw new Error('Unexpected action '+op);
      return original(ctx,op,p);
    };
    await page.goto('http://127.0.0.1:'+port);
    await page.locator('input[autocomplete=username]').fill('admin');
    await page.locator('input[type=password]').fill(password);
    await page.locator('.login-submit').click();
    await expect(page.locator('.cert-notices').first()).toContainText('Zertifikat läuft bald ab');
    await button('Rack').click();
    await expect(page.locator('.loose-device')).toHaveCount(7);
    await page.getByLabel('Rack-Höhe').selectOption('10');
    await expect(page.locator('.rack-empty')).toHaveCount(10);
    await button('Freie Position 9').click();
    await page.getByLabel('Gerätehöhe').selectOption('2');
    await button('Einsetzen').click();
    await expect(page.locator('.rack-server')).toHaveCount(1);
    await page.locator('.loose-device').first().dragTo(button('Freie Position 8'));
    await expect(page.locator('.rack-server')).toHaveCount(2);
    await page.getByLabel('Gerätehöhe').selectOption('2');
    await expect(button('Position speichern')).toBeDisabled();
    await expect(page.locator('.rack-side [role=alert]')).toBeVisible();
    await button('Freie Plätze füllen · je 1 HE').click();
    await expect(page.locator('.rack-server')).toHaveCount(7);
    await page.locator('.rack-face').filter({hasText:'Gemini'}).click();
    await button('Herausnehmen').click();
    await expect(page.locator('.loose-device')).toHaveCount(1);
    await page.locator('.rack-face').filter({hasText:'Fjord'}).dragTo(button('Freie Position 6'));
    await expect(button('Freie Position 5')).toBeVisible();
    await page.getByLabel('Gerätehöhe').selectOption('2');
    await button('Position speichern').click();
    await expect(button('Freie Position 7')).toHaveCount(0);
    await page.locator('.group-link').filter({hasText:'Werkstatt'}).click();
    await expect(page.getByLabel('Rack-Gruppe')).toHaveValue(office.id);
    await expect(page.locator('.rack-server')).toHaveCount(0);
    await page.getByLabel('Rack-Gruppe').selectOption(lab.id);
    await page.reload();
    await expect(page.locator('.rack-server')).toHaveCount(6);
    await expect(page.locator('.rack-light.online').first()).toBeVisible();
    await page.locator('.rack-face').filter({hasText:'Atlas'}).click();
    await page.locator('.rack-custom summary').click();
    await page.getByLabel(/Anzeigename/).fill('North 01');
    await page.getByLabel('Status statt Adresse').check();
    await page.getByLabel('HE anzeigen').uncheck();
    await page.reload();
    await expect(page.locator('.rack-units.no-units')).toContainText('North 01');
    await page.locator('.rack-face').filter({hasText:'North 01'}).click();
    await page.locator('.rack-custom summary').click();
    await page.getByLabel(/Anzeigename/).fill('');
    await page.getByLabel('HE anzeigen').check();
    await page.getByLabel('Status statt Adresse').uncheck();
    for(const design of ['serein','orbit','luma']){
      for(const mode of ['light','dark']){
        await page.evaluate(([d,m])=>{localStorage.setItem('amt-design',d);localStorage.setItem('amt-theme',m)},[design,mode]);
        await page.reload();
        await button('Rack').click();
        await expect(page.locator('.rack-face')).toHaveCount(6);
        await page.locator('.rack-face').filter({hasText:'Atlas'}).click();
        for(const view of ['rack','compact']){
          if(view==='compact')await button('Kompakt').click();
          for(const width of [390,1120,1600]){
            await page.setViewportSize({width,height:1100});
            await checkWidth();
          }
          await page.mouse.move(1,1);
          await page.evaluate(()=>{window.scrollTo(0,0);document.activeElement?.blur()});
          await page.waitForTimeout(300);
          await page.screenshot({path:'artifacts/'+view+'-'+design+'-'+mode+'.png',fullPage:true});
        }
      }
    }
    await button('Gerät').click();await button('Gerät').click();
    await expect(page.locator('.compact-row').first()).toContainText('Lyra');
    await page.getByLabel('Geräte suchen').fill('Helios');
    await expect(page.locator('.compact-row')).toHaveCount(1);
    await page.locator('.compact-row .col-name button').click();
    await expect(page.locator('.detail-name')).toContainText('Helios');
    await button('Kompakt').click();
    await page.evaluate(()=>localStorage.setItem('amt-language','en'));
    await page.reload();
    await expect(page.getByRole('table',{name:'Compact view'})).toBeVisible();
    await button('Rack').click();
    await expect(page.getByLabel('Rack height')).toHaveValue('10');
    await expect(page.locator('.rack-side')).toContainText('Unplaced');
    assert.deepEqual(errors,[]);
    console.log('Shared rack placement, drag, validation, resize, group change, persistence, compact sort/search, 3 designs, 2 modes, DE/EN OK');
  }catch(error){
    console.error(errors);
    await page.screenshot({path:'artifacts/views-error.png',fullPage:true});
    throw error;
  }finally{
    await browser.close();await server.close();fs.rmSync(directory,{recursive:true,force:true});
  }
})().catch(err=>{console.error(err);process.exitCode=1});
