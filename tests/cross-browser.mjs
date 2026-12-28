import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentTypes = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8',
  '.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png'
};
const server = http.createServer((req,res)=>{
  try {
    const pathname = decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const file = path.resolve(root,relative);
    if (!file.startsWith(root+path.sep) && file !== path.join(root,'index.html')) { res.writeHead(403);res.end('Forbidden');return; }
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404);res.end('Not found: '+relative);return; }
    res.writeHead(200,{'Content-Type':contentTypes[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
    fs.createReadStream(file).pipe(res);
  } catch(error) { res.writeHead(500);res.end(String(error)); }
});
await new Promise(resolve=>server.listen(4189,'127.0.0.1',resolve));

const engines = [['Chromium',chromium],['Firefox',firefox],['WebKit',webkit]];
const viewports = [
  {name:'desktop',width:1280,height:800},
  {name:'mobile portrait',width:390,height:844},
  {name:'mobile landscape',width:844,height:390}
];
const results = [];
try {
  for (const [name,engine] of engines) {
    let browser;
    try {
      browser = await engine.launch({headless:true});
      const context = await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror',error=>pageErrors.push(error.message));
      // This suite validates the HTML/CSS shell across engines. The full WebGL
      // runtime is exercised separately by the Chromium gameplay test.
      await page.route('**/game.js',route=>route.fulfill({
        status:200,
        contentType:'text/javascript; charset=utf-8',
        body:'// WebGL gameplay runtime intentionally excluded from shell compatibility checks.'
      }));
      await page.goto('http://127.0.0.1:4189/?compat=1',{waitUntil:'domcontentloaded'});
      assert.match(await page.title(),/Lucknow Run/);
      assert.equal(await page.locator('#menu').isVisible(),true,name+' menu should render');
      assert.equal(await page.locator('#start').isVisible(),true,name+' start control should render');
      assert.equal(await page.locator('#pauseBtn').isVisible(),true,name+' pause control should render');
      assert.equal(await page.locator('.powers .power').count(),7,name+' should render all seven power controls');
      assert.equal(await page.locator('.hud').isVisible(),true,name+' HUD should render');

      const manifest = await page.evaluate(async()=>{
        const response = await fetch('./manifest.webmanifest');
        if (!response.ok) return null;
        return response.json();
      });
      assert.equal(manifest?.display,'standalone',name+' PWA manifest should load');
      assert.equal(manifest?.scope,'./',name+' PWA scope should remain relative');

      for (const viewport of viewports) {
        await page.setViewportSize({width:viewport.width,height:viewport.height});
        const layout = await page.evaluate(()=>{
          const rect = element=>{
            const box = element.getBoundingClientRect();
            return {left:box.left,top:box.top,right:box.right,bottom:box.bottom,width:box.width,height:box.height};
          };
          return {
            viewport:{width:innerWidth,height:innerHeight},
            canvas:rect(document.querySelector('#game')),
            hud:rect(document.querySelector('.hud')),
            tray:rect(document.querySelector('.powers')),
            buttons:[...document.querySelectorAll('.powers .power')].map(rect),
            trayDisplay:getComputedStyle(document.querySelector('.powers')).display
          };
        });
        assert.equal(layout.trayDisplay,'grid',name+' power controls should use the responsive grid');
        assert.equal(layout.buttons.length,7,name+' must retain all power buttons at '+viewport.name);
        for (const [label,box] of [['canvas',layout.canvas],['HUD',layout.hud],['power tray',layout.tray],...layout.buttons.map((box,index)=>['power '+index,box])]) {
          assert.ok(box.left>=-2&&box.top>=-2&&box.right<=viewport.width+2&&box.bottom<=viewport.height+2,
            name+' '+viewport.name+' '+label+' must remain inside the viewport: '+JSON.stringify(box));
        }
        assert.ok(Math.abs(layout.canvas.width-viewport.width)<=1&&Math.abs(layout.canvas.height-viewport.height)<=1,
          name+' '+viewport.name+' canvas CSS size should follow viewport');
      }
      assert.equal(pageErrors.length,0,name+' must not produce uncaught page errors: '+pageErrors.join(' | '));
      const webglCapability = await page.evaluate(()=>{
        try {
          const canvas=document.createElement('canvas');
          return !!(canvas.getContext('webgl2')||canvas.getContext('webgl'));
        } catch { return false; }
      });
      results.push({browser:name,viewports:viewports.map(item=>item.name),manifest:true,webglCapability});
      console.log(name+' responsive shell PASS; WebGL context available: '+webglCapability);
      await context.close();
    } finally {
      if (browser) await browser.close();
    }
  }
  console.log('Cross-browser shell compatibility PASS:',JSON.stringify(results));
} catch(error) {
  console.error('Cross-browser compatibility FAILED:',error.stack||error);
  process.exitCode=1;
} finally {
  server.close();
}
