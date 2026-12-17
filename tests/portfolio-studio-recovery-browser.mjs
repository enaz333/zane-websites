// Local browser regressions with a synthetic library and intercepted publishing.
// Same Chrome settings as portfolio-studio-reliability-browser.mjs.
import assert from 'node:assert/strict';
import {startPreview} from '../scripts/preview_portfolio.mjs';

const {chromium}=await import(process.env.PORTFOLIO_BROWSER_MODULE);
const {server}=await startPreview(8898);
const origin='http://127.0.0.1:8898';
const browser=await chromium.launch({headless:true,executablePath:process.env.PORTFOLIO_CHROME});
const ready=page=>page.waitForFunction(()=>seq>0&&document.querySelector('#preview').renderedSequence===seq);
const go=async page=>{await page.goto(origin+'/studio',{waitUntil:'domcontentloaded'});await ready(page)};
async function scenario(name,test){
 const page=await browser.newPage({viewport:{width:1500,height:1050},serviceWorkers:'block'});
 page.setDefaultTimeout(8500);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.accept());
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.route('**/studio/api/publish',r=>{errors.push('Unexpected publish');return r.abort()});
 try{
  await test(page,page.frameLocator('#preview'));
  assert.deepEqual(errors,[]);console.log('PASS:',name);
 }finally{await page.close()}
}
async function inline(page,text){
 await page.locator('#inline-text-editor textarea').fill(text);
 await page.locator('[data-text-done]').click();
 await page.locator('#inline-text-editor').waitFor({state:'detached'});
}
try{
 await scenario('startup error, safe retry, and status outage',async page=>{
  await page.route('**/studio/alignment.mjs',r=>r.abort(),{times:1});
  await page.route('**/studio/api/deployment',r=>r.fulfill({status:401}));
  await page.goto(origin+'/studio',{waitUntil:'domcontentloaded'});
  await page.locator('#startup-retry').waitFor();
  for(const id of ['deploy','download','new','reload'])assert(await page.locator('#'+id).isDisabled());
  await page.locator('#startup-retry').click();await ready(page);
  assert.match(await page.locator('#deployment-status').textContent(),/sign-in/);
  assert(await page.locator('#description').isEditable());
 });
 await scenario('save in flight, stale initial status, edit on retained frame',async(page,frame)=>{
  const status=Promise.withResolvers(),publish=Promise.withResolvers(),preview=Promise.withResolvers();
  await page.route('**/studio/api/deployment',r=>status.resolve(r));
  await page.route('**/studio/api/publish',r=>publish.resolve(r));
  await go(page);
  await page.locator('#description').fill('Submitted');await ready(page);
  const initial=await status.promise;
  await page.locator('#deploy').click();
  const sending=await publish.promise;
  assert(await page.evaluate(()=>!!$('#global-gap').closest('[inert]')));
  const editor=await page.evaluate(()=>({...data,...getPayload(),canonicalEditing:false,hasDraft:true}));
  await page.route('**/studio/api/preview',r=>preview.resolve(r),{times:1});
  await sending.fulfill({json:{id:'mock',state:'queued',message:'New release',editor}});
  const held=await preview.promise;
  await initial.fulfill({json:{state:'none',message:'Old response'}});
  await frame.locator('.deck').first().click();await inline(page,'Follow-up on retained preview');
  assert.equal(await page.evaluate(()=>dirty&&current().description),'Follow-up on retained preview');
  assert.equal(await page.locator('#deployment-status').textContent(),'New release');
  assert(await page.locator('#deploy').isDisabled());
  await held.abort().catch(()=>{});await ready(page);
 });
 await scenario('sparse gallery captions, row layout, extra title lines and view reuse',async page=>{
  await go(page);
  const prior=await page.evaluate(()=>seq);
  await page.locator('[data-slug="cool-strangers-club"] .select-project').click();
  assert.equal(await page.evaluate(()=>seq),prior);
  await page.evaluate(()=>{
   const card=$('#preview').contentDocument.querySelector('#cool-strangers-club portfolio-card');
   card.setGalleryIndex(1);card.shadowRoot.querySelector('.gallery-caption').click();
  });
  await inline(page,'Caption on photo two');await ready(page);
  assert.equal(await page.evaluate(()=>{
   const p=current();return photoSettings(p).featured.findIndex(src=>(p.photoPlacements?.['card:'+src]||p.gallery.find(i=>i.src===src)).caption==='Caption on photo two');
  }),1);
  await page.locator('[data-slug="cicadas"] .select-project').click();
  const old=await page.evaluate(()=>current().elementLayout['card-meta-1']);
  assert(old);await page.locator('.meta-remove').first().click();await ready(page);
  assert.deepEqual(await page.evaluate(()=>current().elementLayout['card-meta-0']),old);
  await page.locator('#title-lines').fill('One\nTwo\nThree\nFour');
  await page.locator('#project-title').fill('Mobile copy');await ready(page);
  assert.equal(await page.evaluate(()=>current().titleLines.length),4);
  await page.locator('#deploy').click();
  assert.match(await page.locator('#status').textContent(),/three desktop title lines/);
 });
 await scenario('incomplete link, tab reload, explicit restore, Undo and Reset',async(page,frame)=>{
  await go(page);
  await page.evaluate(()=>{
   const link=document.querySelector('[data-cred$=",url"]');
   link.value='https://';link.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await page.locator('#description').fill('Local work');await ready(page);
  assert.match(await page.locator('#preview-info').textContent(),/Opening/);
  await frame.getByText('Local work',{exact:true}).first().waitFor({state:'attached'});
  await page.reload({waitUntil:'domcontentloaded'});await ready(page);
  assert.equal(await page.evaluate(()=>dirty),false);
  await page.locator('#publishing-panel summary').click();await page.locator('#restore-tab').click();
  assert.equal(await page.locator('#description').inputValue(),'Local work');
  assert.equal(await page.evaluate(()=>working.opening.credentials[0][0].items[0].url),'https://');
  await page.locator('#undo').click();assert.equal(await page.evaluate(()=>dirty),false);
  await page.locator('#redo').click();assert.equal(await page.evaluate(()=>dirty),true);
  await page.locator('#reload').click();await page.waitForFunction(()=>!busy&&!dirty);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem(backupKey)),null);
 });
 await scenario('login response, truncated archive, stalled write and private offline copy',async page=>{
  await go(page);
  await page.locator('#description').fill('Keep this offline');
  await page.route('**/studio/api/download',r=>r.fulfill({contentType:'text/html',body:'Sign in'}),{times:1});
  await page.locator('#download').click();await page.waitForFunction(()=>!busy);
  assert.match(await page.locator('#status').textContent(),/sign-in/);
  await page.route('**/studio/api/download',r=>r.fulfill({contentType:'application/zip',headers:{'Content-Disposition':'attachment'},body:'short'}));
  await page.locator('#download-scope').selectOption('all');
  await page.locator('#download').click();await page.waitForFunction(()=>!busy);
  assert.match(await page.locator('#status').textContent(),/incomplete/);
  const stalled=Promise.withResolvers();let calls=0;
  await page.route('**/studio/api/publish',r=>{calls++;stalled.resolve(r)});
  await page.evaluate(()=>{const timeout=AbortSignal.timeout.bind(AbortSignal);AbortSignal.timeout=ms=>timeout(ms===60000?160:ms)});
  await page.locator('#deploy').click();const req=await stalled.promise;
  await page.waitForFunction(()=>!busy);await req.abort().catch(()=>{});
  assert.match(await page.locator('#status').textContent(),/timed out/);
  assert.equal(await page.evaluate(()=>dirty),true);assert.equal(calls,1);
  await page.route('**/studio/api/deployment',r=>r.fulfill({json:{state:'success',id:'old',message:'Previous release'}}));
  await page.evaluate(()=>refreshPublishing());
  assert.equal(await page.locator('#deployment-status').getAttribute('data-state'),'unconfirmed');
  assert.match(await page.locator('#deployment-status').textContent(),/unconfirmed/);
  await page.context().setOffline(true);
  const download=page.waitForEvent('download');await page.locator('#local-download').click();
  assert.match((await download).suggestedFilename(),/^private-studio-changes-.*json$/);
 });
 await scenario('multiple tab backups, correct private base, history pagination',async page=>{
  await go(page);
  await page.locator('#project-title').fill('Private draft title');
  await page.evaluate(async()=>reset(await request('/api/save',getPayload())));
  await page.route('**/studio/api/deployment',r=>r.fulfill({json:{state:'success',draftId:'unrelated',id:'older-success',message:'Verified'}}));
  await page.evaluate(()=>refreshPublishing());
  assert.equal(await page.locator('#project-title').inputValue(),'Private draft title');
  assert.equal(await page.locator('#deployment-status').getAttribute('data-state'),'previous');
  await page.unroute('**/studio/api/deployment');
  await page.locator('#description').fill('Extra work after private save');
  await page.reload({waitUntil:'domcontentloaded'});await ready(page);
  await page.locator('#description').fill('Independent canonical work');
  await page.reload({waitUntil:'domcontentloaded'});await ready(page);
  await page.locator('#publishing-panel summary').click();
  assert.equal(await page.locator('#backup-choice option').count(),2);
  await page.locator('#backup-choice').selectOption('1');
  await page.locator('#restore-tab').click();
  assert.match(await page.locator('#status').textContent(),/Recover unpublished/);
  assert.equal(await page.evaluate(()=>dirty),false);
  await page.locator('#reconcile').click();await page.waitForFunction(()=>!busy&&!data.canonicalEditing);
  await page.locator('#restore-tab').click();
  assert.equal(await page.locator('#description').inputValue(),'Extra work after private save');
  assert.equal(await page.locator('#project-title').inputValue(),'Private draft title');
  await page.route('**/studio/api/history*',route=>{
   const second=new URL(route.request().url()).searchParams.get('cursor')==='older+token';
   return route.fulfill({json:{drafts:[{id:second?'b':'a',savedAt:'synthetic'}],nextCursor:second?null:'older+token'}});
  });
  await page.locator('#publishing-panel summary').click();
  await page.locator('#history').click();await page.locator('#recovery button').click();
  await page.locator('#recovery a').nth(1).waitFor();
  assert.equal(await page.locator('#recovery a').count(),2);
 });
 await scenario('partial photo upload, expired sign-in, and saved successful files',async page=>{
  await go(page);await page.locator('[data-tab=gallery]').click();
  let imports=0;
  await page.route('**/studio/api/import',r=>{
   imports++;
   if(imports===1)return r.continue();
   return r.fulfill({status:401});
  });
  const count=await page.evaluate(()=>current().gallery.length);
  await page.evaluate(async()=>{
   const image=document.createElement('canvas');image.width=12;image.height=16;
   const blob=await new Promise(resolve=>image.toBlob(resolve));
   await importPhotoBatch(['one','two','three'].map(name=>new File([blob],name+'.png',{type:'image/png'})));
  });
  assert.equal(imports,2);
  assert.equal(await page.evaluate(()=>current().gallery.length),count+1);
  assert.equal(await page.evaluate(()=>dirty&&!busy),true);
  assert.match(await page.locator('[data-photo-result]').textContent(),/Added · one.png[\s\S]*two.png[\s\S]*sign-in/);
  await ready(page);
 });
}finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
