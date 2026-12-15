// Optional real-browser regression. Uses an already installed Playwright module
// and Chrome; synthetic loopback data only, never publishes or calls production.
import assert from 'node:assert/strict';
import {startPreview} from '../scripts/preview_portfolio.mjs';
const {chromium}=await import(process.env.PORTFOLIO_BROWSER_MODULE);
const {server,env}=await startPreview(8894);
env.PORTFOLIO_DATA.delete=async keys=>{for(const k of Array.isArray(keys)?keys:[keys])env.PORTFOLIO_DATA.objects.delete(k)};
const browser=await chromium.launch({headless:true,executablePath:process.env.PORTFOLIO_CHROME});
const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(12000);
const frame=page.frameLocator('#preview');
const settle=async()=>{await page.waitForFunction(()=>!document.querySelector('#preview-info').textContent.startsWith('Rendering'));await page.waitForTimeout(350)};
async function select(slug){await page.locator('[data-view=project]').click();await page.locator(`[data-slug="${slug}"] .select-project`).click();await page.waitForTimeout(400);await settle();await frame.locator('portfolio-card .summary-panel .details').click();await page.waitForTimeout(1250)}
async function mode(name){const before=await page.evaluate(()=>({seq,dirty,url:document.querySelector('#preview').srcdoc}));await page.locator(`[data-mode="${name}"]`).click();assert.deepEqual(await page.evaluate(()=>({seq,dirty,url:document.querySelector('#preview').srcdoc})),before)}
async function textEdit(locator,value){await locator.click();await page.locator('#inline-text-editor textarea').fill(value);await page.locator('[data-text-done]').click();await page.waitForTimeout(500);await settle()}
try{
 await page.goto('http://127.0.0.1:8894/studio');await page.waitForFunction(()=>document.querySelector('#preview-info').textContent.startsWith('Live project order'));await settle();
 assert.equal(await page.locator('[data-view=home]').getAttribute('aria-pressed'),'true');await page.locator('[data-view=project]').click();await page.waitForTimeout(450);await settle();
 console.log('loaded');await select('cicadas');console.log('selected Cicada');await frame.locator('.cj-chapter').nth(1).locator('.cj-state').click();await page.waitForTimeout(300);
 console.log('chapter opened');const chapter=frame.locator('.cj-chapter').nth(1);
 await textEdit(chapter.locator('p [data-visual-text]').first(),'Synthetic **chapter** paragraph.');assert.match(await chapter.locator('p').first().innerHTML(),/Synthetic <strong>chapter<\/strong> paragraph/);assert(await chapter.getAttribute('open')!==null);
 await textEdit(chapter.locator('h3 [data-visual-text]').first(),'Synthetic heading');
 await textEdit(chapter.locator('figcaption [data-visual-text]').first(),'Synthetic caption');
 // Normal navigation stays available in Edit via the chapter's empty toggle or Alt-click.
 await frame.locator('.cj-chapter').nth(2).locator('.cj-state').click();await page.waitForTimeout(300);
 await textEdit(frame.locator('.cj-lineage h3 [data-visual-text]').first(),'Synthetic label');
 const img=chapter.locator('.cj-process img').first(),old=await img.getAttribute('src');await img.click();assert(await page.locator('.photo-picker-grid').isVisible());await page.locator('[data-cancel]').click();assert.equal(await img.getAttribute('src'),old);
 const beforePhoto=await page.evaluate(()=>JSON.stringify(getPayload()));await img.click();const choices=page.locator('[data-photo]');await choices.nth(1).click();await page.locator('[data-alt]').fill('Synthetic photo replacement');await page.locator('[data-caption]').fill('Replacement caption');await page.locator('[data-apply]').click();await page.waitForTimeout(500);await settle();assert.equal(await chapter.locator('.cj-process img').first().getAttribute('alt'),'Synthetic photo replacement');assert.equal(await frame.locator('img[alt="Synthetic photo replacement"]').count(),1);
 await page.locator('#undo').click();assert.equal(await page.evaluate(()=>JSON.stringify(getPayload())),beforePhoto);await page.locator('#redo').click();await page.waitForTimeout(500);await settle();
 await textEdit(chapter.locator('[data-visual-photo-caption]').first(),'Updated replacement caption');assert.match(await chapter.locator('figcaption').first().textContent(),/Updated replacement caption/);
 console.log('content edited');await mode('align');await chapter.locator('p [data-visual-text]').first().click();assert(await page.locator('#alignment-controls').isVisible());
 for(const [label,value]of [['Horizontal (px)','3'],['Vertical (px)','9'],['Scale (%)','104']]){await page.getByRole('spinbutton',{name:label,exact:true}).fill(value);await page.getByRole('spinbutton',{name:label,exact:true}).press('Tab');await page.waitForTimeout(450);await settle()}
 // Pointer events arrive in iframe coordinates despite the scaled outer preview.
 const dragElement=chapter.locator('p [data-visual-text]').first();await dragElement.evaluate(el=>{const r=el.getBoundingClientRect();window.scrollTo({top:scrollY+r.top-innerHeight/2,behavior:'instant'})});await page.waitForTimeout(500);await dragElement.hover();const dragBox=await dragElement.boundingBox(),scale=await page.locator('#preview').evaluate(f=>f.getBoundingClientRect().width/f.clientWidth),beforeDrag=await page.evaluate(()=>previewSelection.read().y),historyLength=await page.evaluate(()=>undoStack.length);
 await page.mouse.move(dragBox.x+8,dragBox.y+6);await page.mouse.down();await page.mouse.move(dragBox.x+8,dragBox.y+12,{steps:5});await page.mouse.up();await page.waitForTimeout(500);await settle();
 assert.equal(await page.evaluate(()=>undoStack.length),historyLength+1);const dragged=await page.evaluate(()=>previewSelection.read().y);assert(Math.abs(dragged-(beforeDrag+6/scale))<=2,'Drag must use portfolio coordinates');
 await page.getByRole('spinbutton',{name:'Vertical (px)',exact:true}).fill('9');await page.getByRole('spinbutton',{name:'Vertical (px)',exact:true}).press('Tab');await page.waitForTimeout(500);await settle();
 const layout=await page.evaluate(()=>working.projects.find(p=>p.slug==='cicadas').editorialEdits[previewSelection.id].layout.desktop);assert.deepEqual([layout.visual.x,layout.visual.y,layout.visual.scale],[3,9,104]);
 await page.locator('[data-device="mobile"]').click();await page.waitForTimeout(500);await settle();await page.getByRole('spinbutton',{name:'Vertical (px)',exact:true}).fill('5');await page.getByRole('spinbutton',{name:'Vertical (px)',exact:true}).press('Tab');await page.waitForTimeout(500);await settle();assert.equal(await page.evaluate(()=>working.projects.find(p=>p.slug==='cicadas').editorialEdits[previewSelection.id].layout.desktop.visual.y),9);
 await page.locator('[data-align-reset]').click();await page.waitForTimeout(450);await settle();assert.equal(await page.evaluate(()=>working.projects.find(p=>p.slug==='cicadas').editorialEdits[previewSelection.id].layout.mobile),undefined);
 await page.locator('[data-device="desktop"]').click();await page.waitForTimeout(500);await settle();
 console.log('alignment passed');const contentBefore=await page.evaluate(()=>JSON.stringify(getPayload()));
 const guideToggle=page.getByRole('button',{name:'Guides',exact:true}),stage=page.locator('#stage'),stageBefore=await stage.boundingBox();
 await guideToggle.click();assert.deepEqual(await stage.boundingBox(),stageBefore);
 await page.locator('#guide-center').click();assert.equal(await page.locator('#guide-overlay .center').count(),2);
 await page.locator('#guide-thirds').click();assert.equal(await page.locator('#guide-overlay .third').count(),4);
 await page.locator('#guide-horizontal').click();await page.locator('#guide-vertical').click();await page.keyboard.press('Escape');
 const guide=page.locator('[data-guide="0"]'),b=await guide.boundingBox();await page.mouse.move(b.x+100,b.y+4);await page.mouse.down();await page.mouse.move(b.x+100,b.y+44);await page.mouse.up();assert.equal(await page.locator('[data-guide]').count(),2);await mode('preview');assert.equal(await page.locator('#guide-overlay').isVisible(),false);await mode('align');assert.equal(await page.locator('[data-guide]').count(),2);await guideToggle.click();await page.locator('#guide-clear').click();await page.keyboard.press('Escape');assert.equal(await page.locator('#guide-overlay i').count(),0);assert.equal(await page.evaluate(()=>JSON.stringify(getPayload())),contentBefore);
 await mode('edit');const selected=await page.evaluate(()=>selected);await page.locator('[data-slug="roses-of-the-rubble"] .swatch').click();await page.locator('#project-hex').fill('#759B83');await page.locator('[data-close]').click();assert.equal(await page.evaluate(()=>selected),selected);assert.equal(await page.evaluate(()=>working.projects.find(p=>p.slug==='roses-of-the-rubble').palette.accent),'#759B83');
 console.log('guides and swatches passed');
 // Private save/reload uses only the fixture bucket. No Publish or external API.
 const saved=await page.evaluate(async()=>{const r=await request('/api/save',getPayload());return r.projects.find(p=>p.slug==='cicadas').editorialEdits});await page.reload();await page.waitForFunction(()=>document.querySelector('#preview-info').textContent.startsWith('Live project order'));const recovery=page.getByText('Recovery available',{exact:true});await recovery.waitFor();
 const previewBounds=await page.locator('#preview').boundingBox();await recovery.click();
 assert.deepEqual(await page.locator('#preview').boundingBox(),previewBounds,'Recovery controls must open without resizing the preview');
 await page.locator('#reconcile').click();await page.waitForTimeout(600);assert.deepEqual(await page.evaluate(()=>working.projects.find(p=>p.slug==='cicadas').editorialEdits),saved);
 console.log('private save/reload passed');await mode('preview');await select('photography');assert(await frame.locator('.photography-grid').isVisible());const card=frame.locator('portfolio-card');await card.locator('.photo-nav').last().click();await page.waitForTimeout(100);assert.equal(await card.evaluate(c=>c.getGalleryIndex()),1);
 await mode('edit');await card.locator('.photo-frame img').click();await page.locator('[data-photo]').nth(2).click();await page.locator('[data-alt]').fill('Synthetic featured replacement');await page.locator('[data-apply]').click();await page.waitForTimeout(500);await settle();assert.equal(await card.locator('.photo-frame img').getAttribute('alt'),'Synthetic featured replacement');
 await select('roses-of-the-rubble');
 const theater=frame.locator('.roses-scenes section').first().locator('p');
 await textEdit(theater.locator('[data-visual-text]'),'Synthetic Roses body');
 assert.match(await theater.textContent(),/Synthetic Roses body/);
 await select('arrrduino');await textEdit(frame.locator('h2 [data-visual-text]').first(),'Synthetic ordinary heading');
 const reflection=frame.locator('.ar-chapter:has([data-studio-key="v-workbench"])');
 await reflection.locator('.chapter-state').click();
 await textEdit(reflection.locator('p [data-visual-text]').first(),'Synthetic AR reflection');
 assert.match(await reflection.locator('p').first().textContent(),/Synthetic AR reflection/);
 await page.locator('#opening-tab').click();await page.waitForTimeout(600);await settle();const outer=await page.evaluate(()=>scrollY);await textEdit(frame.locator('.bio-copy h2'),'Synthetic opening');assert.equal(await page.evaluate(()=>scrollY),outer);assert.match(await frame.locator('.bio-copy h2').textContent(),/Synthetic opening/);await page.locator('[data-opening-view=philosophy]').click();await page.waitForTimeout(100);await frame.locator('.philosophy-origin').evaluate(el=>window.scrollBy({top:80,behavior:'instant'}));const inner=await frame.locator('body').evaluate(()=>scrollY);await textEdit(frame.locator('.philosophy-origin'),'Synthetic philosophy');assert.equal(await frame.locator('body').evaluate(()=>scrollY),inner);
 await page.screenshot({path:process.env.PORTFOLIO_BROWSER_SCREENSHOT||'/tmp/studio-visual-acceptance.png'});assert.deepEqual(errors,[]);console.log('PASS: Cicada text/heading/caption/label, photo replacement/cancel, alignment/device/reset, modes/guides, swatches, private save/reload, Photography, Roses, ordinary project, opening and focus/scroll; no JS errors.');
}finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
