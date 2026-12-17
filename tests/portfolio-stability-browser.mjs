// Real CSS geometry and publication status with loopback-only, synthetic I/O.
import assert from 'node:assert/strict';
import {startPreview} from '../scripts/preview_portfolio.mjs';
import {layoutCSS} from '../sites/personal/src/portfolio/lib/visual.mjs';
const {chromium}=await import(process.env.PORTFOLIO_BROWSER_MODULE);
const {server}=await startPreview(8896);
const browser=await chromium.launch({headless:true,executablePath:process.env.PORTFOLIO_CHROME});
const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
const frame=page.frameLocator('#preview');
const state=()=>page.evaluate(()=>JSON.stringify(editableState(working)));
async function reversible(before){
 const after=await state();assert.notEqual(before,after);
 await page.locator('#undo').click();assert.equal(await state(),before);
 await page.locator('#redo').click();assert.equal(await state(),after);
}
try{
 await page.goto('http://127.0.0.1:8896/studio');
 await page.waitForFunction(()=>document.querySelector('#preview-info').textContent.startsWith('Live project'));
 const initial=await state();
 await page.locator('#description').fill('Synthetic sidebar text');
 await page.locator('#description').press('End');await page.keyboard.type('!');
 await page.keyboard.press(process.platform==='darwin'?'Meta+z':'Control+z');assert.equal(await page.locator('#description').inputValue(),'Synthetic sidebar text');
 await page.locator('#description').press('Tab');await reversible(initial);
 const direct=await state();await frame.locator('.deck').first().click();
 await page.locator('#inline-text-editor textarea').fill('Synthetic inline text');
 await page.locator('[data-text-done]').click();await reversible(direct);
 const gallery=await state();await page.locator('[data-tab=gallery]').click();
 await page.locator('[data-photo-star]').first().click();await reversible(gallery);
 const color=await state();await page.locator('.swatch').first().click();await page.locator('#project-hex').fill('#385766');await page.locator('[data-close]').click();await reversible(color);
 console.log('PASS: native field undo, coalesced sidebar and direct text, gallery and color undo/redo');

 await page.locator('[data-mode=align]').click();
 const title=frame.locator('.summary-panel>.title').first();await title.click({position:{x:8,y:8}});
 const before=await state();
 const next=page.locator('[data-direction=right]');await next.click();await next.click();await next.click();
 assert.equal(await page.locator('[data-align-number=x]').inputValue(),'15');
 await page.locator('#undo').click();assert.equal(await page.evaluate(()=>previewSelection.read().x),10);
 await page.locator('#redo').click();await page.locator('[data-scale="1"]').click();
 await page.locator('[data-align-reset]').click();assert.equal(await state(),before);await page.locator('#undo').click();assert.equal(await page.evaluate(()=>previewSelection.read().scale),101);
 const scale=await state();await page.locator('[data-scale="1"]').click();await reversible(scale);
 assert.equal(await page.locator('#redo').isDisabled(),true);
 console.log('PASS: rapid nudges, scale, reset, scoped undo and redo');

 // Exercise actual CSS flow, additive transforms, bounding rectangles and breakpoints.
 const scratch=await browser.newPage();const style=layoutCSS('#moving',{desktop:{visual:{x:12,y:8,scale:110}},mobile:{visual:{x:-4,y:2,scale:95}}});
 await scratch.setContent('<style>body{margin:0}#box{width:60%;display:grid}#moving{width:200px;transform:translateX(6px);translate:3px 2px;scale:1.1}p{margin:0}</style><div id=box><p id=moving>Visible words that wrap across several lines at the original authored width.</p><p id=sibling>Stationary sibling</p></div><style id=adjust></style>');
 for(const width of [1440,1024,761,760,390,320]){
  await scratch.setViewportSize({width,height:900});
  const measured=await scratch.evaluate(css=>{
   const el=document.querySelector('#moving'),rule=document.querySelector('#adjust');
   const measure=()=>{const range=document.createRange();range.selectNodeContents(el);const r=el.getBoundingClientRect();return {lines:range.getClientRects().length,span:r.width,cx:(r.left+r.right)/2,cy:(r.top+r.bottom)/2,width:el.offsetWidth,height:el.offsetHeight,sibling:document.querySelector('#sibling').getBoundingClientRect().top,transform:getComputedStyle(el).transform}};
   rule.textContent='';const baseline=measure();rule.textContent=css.replace(/--portfolio-d[xy]:-?[\d.]+px/g,m=>m.replace(/:-?[\d.]+px/,':0px'));const scaled=measure();rule.textContent=css;return [baseline,measure(),scaled];
  },style);
  const [a,b,scaled]=measured;
  for(const k of ['lines','width','height','sibling','transform'])assert.equal(a[k],b[k],width+' '+k);
  assert(Math.abs(b.cx-scaled.cx-(width>760?12:-4))<.1,JSON.stringify(measured));
  assert(Math.abs(b.cy-scaled.cy-(width>760?8:2))<.1);
  assert(Math.abs(b.span/a.span-(width>760?1.10:.95))<.001,JSON.stringify(measured));
 }
 await scratch.close();console.log('PASS: wrapping, authored transforms, stationary siblings and independent scaling at six widths');

 const warnings=await page.evaluate(()=>{
  const doc=$('#preview').contentDocument,div=doc.createElement('div');
  div.style.cssText='position:fixed;inset:0;background:white;z-index:1000';
  div.innerHTML='<p style="margin:0;width:600px;font:20px monospace">Ink</p><img style="position:absolute;top:0;left:42px;width:25px;height:25px">';
  doc.body.append(div);
  const [p,img]=div.children,ink=occupied(p),imgRect=img.getBoundingClientRect(),context={width:1440,clips:[],neighbors:[imgRect]};
  const baseline=geometryIssues(ink,ink,context),safe=geometryIssues(ink,ink.map(r=>shiftRect(r,2,0)),context),collision=geometryIssues(ink,ink.map(r=>shiftRect(r,16,0)),context);
  const intersection=ink.map(r=>shiftRect(r,16,0)),intentional=geometryIssues(intersection,intersection,context);
  const textCollision=geometryIssues(ink,ink.map(r=>shiftRect(r,12,0)),{...context,neighbors:ink.map(r=>shiftRect(r,42,0))});
  const clip={...context,neighbors:[],clips:[{r:{left:0,right:70,top:0,bottom:150},x:true,y:false}]};
  const imageClip=geometryIssues([imgRect],[shiftRect(imgRect,15,0)],clip),textClip=geometryIssues(ink,ink.map(r=>shiftRect(r,55,0)),clip);
  const overflow=geometryIssues(ink,ink.map(r=>shiftRect(r,1440,0)),context);
  const short=ink[0].width<p.offsetWidth/5;div.remove();return {short,baseline,safe,collision,intentional,textCollision,imageClip,textClip,overflow};
 });
 assert.deepEqual(warnings,{short:true,baseline:[],safe:[],collision:['overlap'],intentional:[],textCollision:['overlap'],imageClip:['clipping'],textClip:['clipping'],overflow:['overflow']});
 console.log('PASS: actual text ink, empty block space, existing overlap, photograph/text clipping and page overflow');

 // A group can include an unaffected second member. Current-position overlap
 // is excluded; the right arrow must still expose a new collision on one member.
 const group=await page.evaluate(()=>{
  const original=previewSelection,el=original.element,doc=el.ownerDocument,root=el.getRootNode(),peer=root.querySelector('.deck')._studioAlign;
  selectAlignment(peer,true);
  const r=occupied(el).at(-1),image=doc.createElement('img');image.style.cssText=`position:fixed;left:${r.right+1}px;top:${r.top}px;width:15px;height:${r.height}px`;
  doc.body.append(image);doc.studioVisible.add(image);refreshDirectionWarnings();
  const button=$('[data-direction=right]'),result={warned:button.hasAttribute('data-risk'),enabled:!button.disabled,mixed:$('[data-align-number=x]').placeholder,explained:$('[data-align-warning]').title.includes('right — Possible visible content overlap')};
  const initial=alignmentSession().items.map(i=>i.target.read().x);button.click();
  result.distances=alignmentSession().items.map((i,n)=>i.target.read().x-initial[n]);
  travelHistory(false);image.remove();doc.studioVisible.delete(image);selectAlignment(peer,true);return result;
 });
 assert.deepEqual(group,{warned:true,enabled:true,mixed:'Mixed',explained:true,distances:[5,5]});
 console.log('PASS: mixed group offsets, equal travel and a usable red arrow for one affected member');

 const records=()=>page.evaluate(()=>alignment.visualReviewQueue(working));
 // Authored layouts may already have review flags. Track this exact edit and
 // require undo and redo to restore the entire queue, including those flags.
 const baseline=await records();
 const target=await page.evaluate(()=>({project:previewSelection.slug,id:previewSelection.id,device}));
 const matches=r=>r.project===target.project&&r.id===target.id&&r.device===target.device;
 const x=page.locator('[data-align-number=x]');await x.fill('180');await x.press('Tab');
 const adjusted=await records();
 assert(adjusted.some(r=>matches(r)&&r.x===180&&r.issues.includes('responsive')));
 assert.deepEqual(adjusted.filter(r=>!matches(r)),baseline.filter(r=>!matches(r)));
 await page.locator('#undo').click();assert.deepEqual(await records(),baseline);
 await page.locator('#redo').click();assert.deepEqual(await records(),adjusted);
 const submitted=await page.evaluate(()=>({...data,...getPayload()}));
 const canonical=await page.evaluate(()=>({...data,...getPayload(),revision:'synthetic-published',sourceCommit:'f'.repeat(40)}));
 canonical.projects.at(-1).description='Unrelated newer canonical copy';
 const release={id:'fixture-1',state:'success',sourceCommit:canonical.sourceCommit,message:'Verified synthetic release'};
 await page.route('**/studio/api/state?canonical=1',route=>route.fulfill({json:canonical}));
 await page.route('**/studio/api/publish',route=>route.fulfill({json:{id:release.id,state:'queued',message:'Queued',editor:submitted}}));
 await page.route('**/studio/api/deployment',route=>route.fulfill({json:release}));
 await page.locator('#deploy').click();
 await page.waitForFunction(()=>document.querySelector('#deployment-status').dataset.state==='queued');
 assert(await page.locator('#review-notice').isHidden());
 await page.evaluate(()=>refreshPublishing());assert(await page.locator('#review-notice').isVisible());
 await page.context().grantPermissions(['clipboard-read','clipboard-write']);
 await page.locator('#copy-review').click();assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/enaz333\/zane-websites/);
 await page.locator('#dismiss-review').click();assert(await page.locator('#review-notice').isHidden());assert((await records()).length>0);
 await page.locator('#undo').click();assert.equal(await page.evaluate(()=>working.projects.at(-1).description),'Unrelated newer canonical copy');
 await page.locator('#redo').click();assert.deepEqual(await records(),adjusted);
 await page.evaluate(t=>{
  const next=clone(data);next.projects.find(o=>o.slug===t.project).elementLayout[t.id][t.device].visual.x=181;reset(next);
  travelHistory(false);
 },target);
 assert.match(await page.locator('#status').textContent(),/conflicts with newer source/);
 await page.evaluate(()=>showDeployment({state:'failure',message:'Synthetic CI failure'}));assert(await page.locator('#review-notice').isHidden());assert.equal(await page.locator('#deployment-status').getAttribute('data-state'),'failure');
 await page.evaluate(()=>{const clean={...data,projects:[],opening:{}};showReview({id:'other',state:'success',sourceCommit:data.sourceCommit},clean)});
 assert(await page.locator('#review-notice').isHidden());
 const publicPage=await browser.newPage();
 for(const slug of ['','cicadas','roses-of-the-rubble','photography','social-impact-buildfest']){
  await publicPage.goto('http://127.0.0.1:8896/'+slug,{waitUntil:'domcontentloaded'});
  await publicPage.waitForFunction(()=>document.querySelector('portfolio-card')?.shadowRoot);
  for(const width of [1440,1024,761,760,390,320]){
   await publicPage.setViewportSize({width,height:900});
   const layout=await publicPage.evaluate(()=>{
    const card=document.querySelector('portfolio-card'),root=card.shadowRoot;
    const box=(el)=>el.getBoundingClientRect().toJSON();
    return {card:box(card),title:[...root.querySelectorAll('.title,.mobile-title')].map(box),opening:document.querySelector('.opening-screen')?.getBoundingClientRect().width,map:!!document.querySelector('cicada-tree-map')};
   });
   assert(layout.card.width>0&&layout.card.width<=width+1,slug+' card at '+width);assert(layout.title.some(t=>t.width&&t.height),slug+' title');
   if(!slug)assert(layout.opening>0);if(slug==='cicadas')assert(layout.map);
  }
 }
 await publicPage.close();console.log('PASS: actual opening, Cicada, Roses, Photography and BuildFest pages at six viewport widths');
 assert.deepEqual(errors,[]);console.log('PASS: provisional, verified, dismissed and failed publication states, prompt clipboard, source queue, post-publication undo and conflict guard');
}finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
