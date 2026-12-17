// Loopback-only. Use the same PORTFOLIO_BROWSER_MODULE and PORTFOLIO_CHROME
// settings as portfolio-studio-view-browser.mjs. No account or saved draft.
import assert from 'node:assert/strict';
import {startPreview} from '../scripts/preview_portfolio.mjs';
const {chromium}=await import(process.env.PORTFOLIO_BROWSER_MODULE);
const {server,env}=await startPreview(8896);
const browser=await chromium.launch({headless:true,executablePath:process.env.PORTFOLIO_CHROME});
try {
 const pages=await Promise.all([browser.newPage(),browser.newPage()]);
 const list=env.PORTFOLIO_DATA.list.bind(env.PORTFOLIO_DATA);
 let lists=0,requests=0,mode='slow',images=0;
 const held=Promise.withResolvers();
 env.PORTFOLIO_DATA.list=options=>{lists++;return list(options)};
 const errors=[],stalled=[];
 const ready=(page,section)=>page.waitForFunction(section=>{
   const frame=document.querySelector('#preview');
   return frame?.dataset.section===section&&frame.renderedSequence===seq;
 },section,{timeout:8000});
 const [page,peer]=pages;
 await Promise.all(pages.map(async p=>{
   p.setDefaultTimeout(8000);
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/studio/media/**',route=>{
     images++;
     assert.match(route.request().url(),/[?]commit=[a-f0-9]{40}/);
     if(p===page&&mode==='slow'&&route.request().resourceType()==='image'){stalled.push(route);return}
     return route.continue();
   });
   await p.route('**/studio/api/preview',route=>{
     if(p===page){
       requests++;
       if(mode==='offline'||mode==='once'&&requests===1)return route.abort('connectionreset');
       if(mode==='hold'){held.resolve(route);return}
       if(mode==='invalid')return route.fulfill({status:400,json:{error:'Synthetic validation failure'}});
     }
     return route.continue();
   });
   await p.goto('http://127.0.0.1:8896/studio',{waitUntil:'domcontentloaded'});
   await ready(p,'projects');
 }));
 assert(stalled.length>0);
 assert.equal(await page.evaluate(()=>document.querySelector('#preview').contentDocument.readyState),'interactive');
 assert(await page.frameLocator('#preview').locator('portfolio-card').count()>1);
 assert.equal(lists,6,'Only initial state needs the three upload inventories for each editor');
 console.log('PASS: two sessions,',images,'media requests,',lists,'inventory lists, editable cards before images');
 const input=page.locator('#description');
 const waitCopy=copy=>page.waitForFunction(copy=>{
   const doc=document.querySelector('#preview').contentDocument;
   return [...doc.querySelectorAll('portfolio-card')].some(c=>c.shadowRoot?.querySelector('.deck')?.textContent===copy);
 },copy);
 const original=await input.inputValue();
 await input.fill('Edited with stalled photos');
 await waitCopy('Edited with stalled photos');
 assert.equal(await peer.locator('#description').inputValue(),original);
 mode='once';requests=0;
 await Promise.all(stalled.map(route=>route.abort().catch(()=>{})));
 await input.fill('Recovered after a disconnect');
 await waitCopy('Recovered after a disconnect');assert.equal(requests,2);
 mode='offline';requests=0;
 await input.fill('Kept through outage');
 await page.locator('#retry-preview').waitFor();
 assert.equal(requests,2);assert.equal(await input.inputValue(),'Kept through outage');
 await waitCopy('Recovered after a disconnect');
 mode='normal';await page.locator('#retry-preview').click();await waitCopy('Kept through outage');
 console.log('PASS: transient retry, retained copy and last good view, manual recovery');
 mode='hold';
 await input.fill('Superseded copy');const route=await held.promise,old=route.request();
 const aborted=page.waitForEvent('requestfailed',r=>r===old);
 mode='normal';await input.fill('Latest copy');await aborted;await waitCopy('Latest copy');
 await route.abort().catch(()=>{});
 mode='invalid';requests=0;
 await input.fill('Invalid example');await page.locator('#retry-preview').waitFor();
 assert.match(await page.locator('#preview-info').textContent(),/Synthetic validation failure/);
 assert.equal(requests,1);mode='normal';await input.fill('Final copy');await waitCopy('Final copy');
 await page.locator('[data-device=mobile]').click();
 await ready(page,'projects');await waitCopy('Final copy');
 await page.locator('[data-view=project]').click();
 await page.waitForFunction(()=>document.querySelector('#preview').contentDocument.querySelectorAll('portfolio-card').length===1);
 await page.locator('[data-view=full]').click();await ready(page,'full');
 await page.locator('#opening-tab').click();await ready(page,'opening');
 assert.deepEqual(errors,[]);
 console.log('PASS: stale request cancellation, validation, mobile, Selected card, Full homepage and Opening');
}finally{
 await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
}
