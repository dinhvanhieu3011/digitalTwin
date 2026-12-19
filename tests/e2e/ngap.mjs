// Sau node build.mjs, chạy trên dữ liệu Sông Khoai v53. Đo 120 khung
// vừa dịch camera vừa thay mực nước, không lấy thời gian chụp ảnh vào mẫu.
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createServer} from '../../server/index.mjs';

const out=fileURLToPath(new URL('../out/',import.meta.url));
await mkdir(out,{recursive:true});
const server=createServer();
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,
    args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[],req=[];
  page.setDefaultTimeout(45000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,300));});
  page.on('request',r=>req.push(new URL(r.url()).pathname));
  await page.addInitScript(()=>performance.setResourceTimingBufferSize(3000));
  const url='http://127.0.0.1:'+server.address().port+'/?phan-he=tai-san&nen=so-do';
  const idle=async()=>{
    await page.waitForFunction(()=>window.xem?.ready && window.xem.tiles.lo?.root &&
      !window.xem.stage._fly && Object.values(window.xem.tiles).every(t=>!t ||
      t.loadProgress===1 && !t.stats.queued && !t.stats.downloading && !t.stats.parsing));
    await page.waitForTimeout(250);
  };
  const anh=async name=>{
    await page.waitForTimeout(150);
    await page.screenshot({path:out+'ngap-'+name+'.png'});
  };
  const muc=page.locator('#ng-muc');
  const doi=async n=>{
    await muc.evaluate((el,n)=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(n));
      el.dispatchEvent(new Event('input',{bubbles:true}));
    },n);
    await page.waitForFunction(n=>window.xem.stage.scene.getObjectByName('Ngập 3D')?.material.uniforms.uMuc.value===(n-210)/100,n);
  };
  const cam=()=>page.evaluate(()=>{
    const s=window.xem.stage;
    return [...s.controls.target.toArray(),...s.camera.position.toArray(),s.camera.near];
  });
  const dong=async()=>{
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!window.xem.cauNoi.get().ngap && !window.xem.stage.scene.getObjectByName('Ngập 3D'));
  };
  await page.goto(url);
  await idle();
  const goc=await cam();
  const {ngapUrl,caoDoUrl}=await page.evaluate(()=>{
    const {ngapUrl,caoDoUrl}=window.xem.cauNoi.get();return {ngapUrl,caoDoUrl};
  });
  assert.ok(ngapUrl && !req.includes(ngapUrl) && !req.includes(caoDoUrl));
  await page.getByRole('button', { name: 'Tiện ích' }).click(); 
  await page.locator('.db-ti__m--ngap').click();
  await muc.waitFor();
  await idle();
  assert.equal(req.filter(r=>r===ngapUrl).length,1);
  assert.ok(!req.includes(caoDoUrl));
  assert.equal(await muc.inputValue(),'220');
  assert.match(await page.locator('.ng-diem').innerText(),/Sâu 33 cm/);
  assert.match(await page.locator('.ng-tong').innerText(),/23\s*\/\s*88/);
  await anh('tong');
  await page.locator('.ng-dau-lai').click();
  await idle();
  assert.equal(await muc.inputValue(),'180');
  await doi(187);
  await anh('kho');
  assert.match(await page.locator('.ng-diem').innerText(),/Ngang mặt nước/);
  // Đọc màu thật ngay tâm điểm đo từ WebGL, không đọc lớp chữ HTML.
  async function mauTam() {
    return page.evaluate(()=>{
      const {renderer,scene,camera}=window.xem.stage;
      renderer.render(scene,camera);
      const gl=renderer.getContext(), p=new Uint8Array(4);
      const r=document.querySelector('.ng-ghim').getBoundingClientRect();
      gl.readPixels(Math.round(r.x*gl.drawingBufferWidth/innerWidth),Math.round((1-r.y/innerHeight)*gl.drawingBufferHeight),
        1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);
      return Array.from(p);
    });
  }
  const kho=await mauTam();
  await page.getByRole('button',{name:'Nâng 1 cm'}).click();
  assert.equal(await muc.inputValue(),'188');
  assert.match(await page.locator('.ng-tong').innerText(),/259 m²/);
  await anh('1cm');
  const uot=await mauTam();
  assert.ok(uot[1]-kho[1]>35,'Màu ngập 1 cm phải phủ đúng lên mặt đường, kể cả phần bù độ sâu');
  await doi(220);
  await anh('33cm');
  const ghim=page.locator('.ng-ghim');
  const xy=await ghim.boundingBox();
  await page.mouse.click(xy.x,xy.y+85);
  await page.waitForFunction(()=>document.querySelector('.ng-diem').innerText.includes('cao độ đáy'));
  await page.mouse.click(xy.x,xy.y);
  assert.match(await page.locator('.ng-diem').innerText(),/Sâu 33 cm/);
  await page.locator('.ng-phat').click();
  await page.waitForFunction(()=>Number(document.querySelector('#ng-muc').value)>221);
  await page.locator('.ng-phat').click();
  const tam=await muc.inputValue();
  await page.waitForTimeout(300);
  assert.equal(await muc.inputValue(),tam);
  await page.locator('.ng-goc select').selectOption('0');
  await idle();
  await doi(210);
  assert.match(await page.locator('.ng-diem').innerText(),/Ngang mặt nước/);
  await doi(211);
  assert.match(await page.locator('.ng-diem').innerText(),/Sâu 1 cm/);
  assert.match(await page.locator('.ng-tong').innerText(),/3\s*\/\s*88/);
  await doi(245);
  await anh('xuong');
  await page.locator('.ng-goc button').last().click();
  assert.equal(await page.evaluate(()=>window.xem.cauNoi.get().anNhaNgap),true);
  await anh('san');
  await page.locator('.ng-goc button').last().click();
  await idle();
  const report=await page.evaluate(async()=>{
    const s=window.xem.stage, o=s.scene.getObjectByName('Ngập 3D'), slider=document.querySelector('#ng-muc');
    const p=o.geometry.attributes.position, m=o.material, c=s.camera.position.clone(), t=s.controls.target.clone();
    const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
    const next=()=>new Promise(r=>requestAnimationFrame(r));
    let last=await next(), min=Infinity,max=0;
    const dt=[],calls=[],counts=new Set();
    for (let i=-60;i<120;i++) {
      const delta=Math.sin(2*Math.PI*i/(i<0 ? 60 : 120));
      s.controls.target.x=t.x+44*delta;
      s.camera.position.x=c.x+44*delta;
      set.call(slider,String(350+Math.round(165*delta)));
      slider.dispatchEvent(new Event('input',{bubbles:true}));
      const now=await next();
      if (i>=0) {
        dt.push(now-last);calls.push(s.renderer.info.render.calls);
        const n=o.geometry.drawRange.count;
        counts.add(n);min=Math.min(min,n);max=Math.max(max,n);
      }
      last=now;
    }
    s.controls.target.copy(t);s.camera.position.copy(c);
    dt.sort((a,b)=>a-b);
    const n=performance.getEntriesByType('resource').find(e=>e.name.endsWith(window.xem.cauNoi.get().ngapUrl));
    return {frames:dt.length,p50:+dt[59].toFixed(1),p95:+dt[113].toFixed(1),over33ms:dt.filter(x=>x>33.5).length,
      calls:Math.round(calls.reduce((a,b)=>a+b,0)/calls.length),minTri:min/3,maxTri:max/3,ranges:counts.size,bytes:n?.encodedBodySize,
      sameBuffer:o.geometry.attributes.position===p && o.material===m && p.version===0,
      meshes:s.scene.children.filter(o=>o.name==='Ngập 3D').length};
  });
  console.log('Kéo mực nước',report);
  assert.ok(report.sameBuffer && report.meshes===1 && report.ranges>20);
  assert.equal(req.filter(r=>r===ngapUrl).length,1);
  await writeFile(out+'ngap-hieu-nang.json',JSON.stringify(report,null,2));
  await dong();
  const sau=await cam();
  assert.ok(goc.every((v,i)=>Math.abs(sau[i]-v)<.01),'Phục hồi camera và mặt cắt gần');
  await page.getByRole('button', { name: 'Tiện ích' }).click(); 
  await page.locator('.db-ti__m--caodo').click();
  await page.getByText('So mực nước',{exact:true}).click();
  await page.locator('#cd-muc').press('PageUp');
  await page.locator('.cd-nuoc button').click();
  await muc.waitFor();
  await idle();
  assert.equal(await muc.inputValue(),'245');
  assert.equal(await page.evaluate(()=>window.xem.stage.dangTamDung),false);
  await dong();
  await page.setViewportSize({width:390,height:844});
  await page.goto(url+'&ngap=2.20');
  await muc.waitFor();
  await idle();
  await page.locator('.ng-goc button').nth(1).click();
  await idle();
  await anh('doc');
  for (const [width,height] of [[320,650],[375,840],[600,810],[844,390],[1440,900]]) {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(160);
    const tran=await page.locator('.ng-3d').evaluate(e=>[...e.querySelectorAll('input,select,button,.ng-note,.ng-mau')].filter(o=>{
      const b=o.getBoundingClientRect();
      return b.right>innerWidth+.5 || b.left<-.5 || b.bottom>innerHeight+.5 || b.top<0;
    }).map(o=>o.className));
    assert.deepEqual(tran,[],String(width));
  }
  await dong();
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  server.close();
}
