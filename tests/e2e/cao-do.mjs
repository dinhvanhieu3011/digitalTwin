// Chạy sau node build.mjs với Sông Khoai v53. Chỉ dùng máy chủ cục bộ.
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createServer} from '../../server/index.mjs';

const out=fileURLToPath(new URL('../out/',import.meta.url));
await mkdir(out,{recursive:true});
const server=createServer();
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH || undefined,
    args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[], req=[];
  page.setDefaultTimeout(60000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>req.push(new URL(r.url()).pathname));
  await page.goto('http://127.0.0.1:'+server.address().port+'/?phan-he=dat-dai&nen=so-do');
  await page.waitForFunction(()=>window.xem?.firstBuildingFrame && window.xem?.tiles.lo?.root);
  const url=await page.evaluate(()=>window.xem.cauNoi.get().caoDoUrl);
  assert.ok(url && !req.includes(url),'Không tải bản đồ khi mở cảnh');
  const nut={click:async()=>{await page.getByRole('button',{name:'Tiện ích'}).click();await page.locator('.db-ti__m--caodo').click();}}, canvas=page.locator('.cd-nen canvas');
  const shot=async name=>{
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    await page.screenshot({path:out+'cao-do-'+name+'.png'});
  };
  const mo=async()=>{
    await nut.click();
    await canvas.waitFor();
    await page.waitForFunction(()=>document.querySelector('.cd-nen canvas')?.width>300);
    assert.ok(await page.evaluate(()=>window.xem.stage.dangTamDung));
  };
  const dong=async()=>{
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!window.xem.stage.dangTamDung && !document.querySelector('.cd-khung'));
  };
  await mo();
  assert.equal(req.filter(p=>p===url).length,1);
  assert.deepEqual(await page.locator('.cd-moc strong').allTextContents(),['1,87 m ↗','5,16 m ↗']);
  await shot('tong');
  await page.getByText('So mực nước',{exact:true}).click();
  const muc=page.locator('#cd-muc');
  assert.equal(await muc.inputValue(),'210');
  assert.match(await page.locator('.cd-diem').innerText(),/Thấp hơn 23 cm/);
  assert.deepEqual(await page.locator('.cd-nuoc b').allTextContents(),['0/88','10/520']);
  await muc.press('PageUp');
  assert.equal(await muc.inputValue(),'245');
  assert.equal(await page.locator('.cd-ds button').count(),73);
  await shot('muc');
  await page.locator('.cd-moc button').last().click();
  assert.match(await page.locator('.cd-diem').innerText(),/Cao hơn 271 cm/);
  await page.getByLabel('Hố ga mưa').check();
  await shot('cao');
  await page.getByLabel('Tìm theo mã lô').fill('cn-m-23');
  assert.match(await page.locator('.cd-diem').innerText(),/4,61 m/);
  await page.getByLabel('Tìm theo mã lô').fill('CN-XL-13');
  assert.equal(await page.locator('.cd-diem button').count(),1);
  await dong();
  await page.setViewportSize({width:390,height:844});
  await mo();
  await shot('doc');
  const rect=await canvas.boundingBox();
  await canvas.click({position:{x:rect.width*.45,y:20}});
  assert.match(await page.locator('.cd-diem').innerText(),/Chưa có số liệu/);
  await page.locator('.cd-moc button').first().click();
  await page.locator('.cd-diem button').click();
  await page.waitForFunction(()=>!window.xem.stage.dangTamDung && !window.xem.stage._fly);
  const [x,,z]=await page.evaluate(()=>window.xem.stage.controls.target.toArray());
  assert.ok(Math.abs(x+2588.12)<1 && Math.abs(z+591.52)<1);
  await page.setViewportSize({width:1280,height:720});
  await mo();
  await dong();
  assert.deepEqual(errors,[]);
  console.log('Đạt kiểm tra cao độ, so mực nước, tìm lô, thiết bị dọc, mở/đóng và định vị cảnh 3D.');
} finally {
  await browser?.close();
  server.close();
}
