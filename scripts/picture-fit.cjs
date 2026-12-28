const {expect}=require('@playwright/test');

// Check the rendered picture itself. A correctly sized wrapper can still crop
// the canvas, and checking for overflow alone misses a picture that never grows.
async function expectPictureFit(page){
  const media=page.locator('.kvm-picture-frame :is(canvas,video):visible');
  await expect.poll(()=>media.evaluate(el=>{
    const viewport=el.closest('.kvm-picture-viewport');
    const box=viewport.getBoundingClientRect(),picture=el.getBoundingClientRect();
    const [w,h]=el.localName==='canvas'?[el.width,el.height]:[el.videoWidth,el.videoHeight];
    if(!w||!h||!box.width||!box.height||getComputedStyle(viewport).position!=='absolute')return 'not ready';
    const ratio=w/h;
    const [width,height]=box.width/box.height>ratio
      ?[box.height*ratio,box.height]:[box.width,box.width/ratio];
    const error=Math.max(Math.abs(picture.width-width),Math.abs(picture.height-height),
      box.left-picture.left,box.top-picture.top,picture.right-box.right,picture.bottom-box.bottom);
    return error<=2?'fits':{width,height,actual:[picture.width,picture.height],error};
  }),{message:'KVM picture must fill the viewport without clipping'}).toBe('fits');
}

async function checkPopupFit(popup){
  const tools=popup.getByRole('button',{name:'KVM-Werkzeuge',exact:true});
  await popup.setViewportSize({width:1390,height:850});
  await popup.getByLabel('KVM-Bildgröße').selectOption('fit');
  await expectPictureFit(popup);
  await tools.click();
  await expect(popup.locator('.console-drawer')).toBeVisible();
  await expectPictureFit(popup);
  await popup.setViewportSize({width:1280,height:800});
  await expectPictureFit(popup);
  await popup.setViewportSize({width:1920,height:1080});
  await expectPictureFit(popup);
  await tools.click();
  await expect(popup.locator('.console-drawer')).toHaveCount(0);
  await expectPictureFit(popup);
}

module.exports={expectPictureFit,checkPopupFit};
