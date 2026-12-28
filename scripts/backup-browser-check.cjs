const {chromium,expect}=require('@playwright/test');
const {createServer}=require('../server/server.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
(async()=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'amt-backup-test-'));
  const server=createServer({directory}),{port}=await server.listen(0);
  const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1450,height:940}});
  page.setDefaultTimeout(7500);
  const password='temporary-admin-test',passphrase='fixture-secure-backup';
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  try{
    await server.identity.setup(fs.readFileSync(server.identity.setupFile,'utf8'),'admin',password);
    const group=server.controller.groups.save({name:'Atlas'});
    await page.addInitScript(()=>{window.showSaveFilePicker=undefined});
    await page.goto('http://127.0.0.1:'+port);
    await page.locator('input[autocomplete=username]').fill('admin');
    await page.locator('input[type=password]').fill(password);
    await page.locator('.login-submit').click();
    await page.getByRole('button',{name:'Einstellungen',exact:true}).click();
    const card=page.locator('.backup-card');
    await card.locator('summary').click();
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({path:'artifacts/backup.png'});
    const fill=async()=>{
      await card.locator('[name=password]').fill(password);
      await card.locator('[name=passphrase]').fill(passphrase);
    };
    await fill();await card.locator('[name=repeat]').fill(passphrase);
    const save=page.waitForEvent('download');
    await card.getByText('Sicherung herunterladen').click();
    const file=await save;
    const bytes=fs.readFileSync(await file.path());
    assert.equal(bytes.subarray(0,8).toString(),'AMTSBK01');
    server.controller.groups.save({...group,name:'Changed'});
    await card.getByText('Wiederherstellen',{exact:true}).click();
    await fill();
    await card.locator('[name=file]').setInputFiles({name:file.suggestedFilename(),mimeType:'application/octet-stream',buffer:bytes});
    await card.locator('[name=confirm]').fill('RESTORE');
    await card.getByText('Teamdaten ersetzen').click();
    await expect(page.locator('.login-submit')).toBeVisible();
    assert.equal(server.controller.groups.get(group.id).name,'Atlas');
    assert.equal(server.identity.sessions.size,0);
    assert.deepEqual(errors,[]);
    console.log('Admin backup, encrypted browser download, restore and logout OK');
  }catch(e){await page.screenshot({path:'artifacts/backup-error.png'});throw e}
  finally{await browser.close();await server.close();fs.rmSync(directory,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exitCode=1});
