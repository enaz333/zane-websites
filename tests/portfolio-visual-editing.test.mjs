import {editorSource} from './portfolio-editor.fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {loadLocal} from '../scripts/build_portfolio.mjs';
import {model,merge,changedFiles,validateModel} from '../sites/personal/src/portfolio/lib/model.mjs';
import {editorialRegistry,publicRegistry,applyEditorial} from '../sites/personal/src/portfolio/lib/visual.mjs';
import {renderer} from '../sites/personal/src/portfolio/lib/render.mjs';
import {eligible} from '../scripts/studio_auto_publish.mjs';
import {studioHandler} from '../workers/portfolio-studio.mjs';
import {MemoryBucket} from './portfolio-bucket.fixture.mjs';
const source=await editorSource(),base=model(source),prefix='sites/personal/src/portfolio/';
const payload=m=>({projects:m.projects,order:m.site.projectOrder,opening:m.opening});
const cicada=m=>m.projects.find(p=>p.slug==='cicadas');
cicada(base).chapters.forEach(ch=>delete ch.visible);
const story=source.files['projects/cicadas/content/editorial.html'],registry=publicRegistry(story);
const textEntries=Object.entries(registry).filter(([,v])=>v.kind==='text');
function textEdit(p,id,text){p.editorialEdits??={};p.editorialEdits[id]={base:registry[id].base,text};}

test('Studio JavaScript parses, modes are independent and transient state is not in payloads',()=>{
 const html=readFileSync(new URL('../sites/personal/src/portfolio/studio-hub/index.html',import.meta.url),'utf8');new Script(html.split('<script>')[1].split('</script>')[0]);
 for(const mode of ['preview','edit','align'])assert(html.includes(`data-mode="${mode}"`));
 const payloadCode=html.slice(html.indexOf('function getPayload()'),html.indexOf('function reset('));assert.doesNotMatch(payloadCode,/interactionMode|customGuides|previewSelection/);
 assert.match(html,/Universal card settings/);assert.doesNotMatch(html,/data-panel="color"|\['color','Color'\]/);
});

test('all existing HTML stories have stable identities and unchanged authored markup without edits',()=>{
 for(const p of base.projects){const html=source.files[`projects/${p.slug}/content/editorial.html`];assert(html.includes('data-studio-key='));
  const unedited={...p};delete unedited.editorialEdits;
  const rendered=applyEditorial(html,unedited);assert.equal(rendered.replace(/ data-visual-project="[^"]*"/g,''),html);
  assert(Object.keys(publicRegistry(html)).length>0);
 }
 const again=publicRegistry(story.replace('class="cj-body"','class="cj-body additional"'));assert.equal(again[textEntries[5][0]].base,textEntries[5][1].base);
});

test('source slots preserve links, surrounding custom HTML, emphasis and repeated text independently',()=>{
 const html='<p data-studio-key="v-example">One <strong>bold</strong> <a href="https://example.com" data-studio-key="v-link">link</a> tail.</p><p data-studio-key="v-repeat">One <strong>bold</strong> </p>';
 const r=publicRegistry(html),p={slug:'example',editorialEdits:{'v-example-t0':{base:r['v-example-t0'].base,text:'New **bold**\n*italic* <script>bad</script>'}}};
 const output=applyEditorial(html,p);assert.match(output,/New <strong>bold<\/strong><br><em>italic<\/em> &lt;script&gt;/);assert.match(output,/href="https:\/\/example.com"/);assert.match(output,/>link<\/a> tail\./);assert.match(output,/>One <strong>bold<\/strong> <\/p>/);
 p.editorialEdits['v-link-t0']={base:r['v-link-t0'].base,text:'renamed'};assert.match(applyEditorial(html,p),/>renamed<\/a>/);
});

test('text, photo placements and independent device alignment survive merge, source generation and eligibility',()=>{
 const m=structuredClone(base),p=cicada(m),[[id]]=textEntries;
 textEdit(p,id,'Synthetic **heading**');const [photo,entry]=Object.entries(registry).find(([,v])=>v.kind==='image');const replacement=p.gallery.find(i=>i.src!==entry.src);
 p.editorialEdits[photo]={base:entry.base,image:{src:replacement.src,alt:'Synthetic replacement',caption:'New caption'},layout:{desktop:{x:4,y:12,scale:105},mobile:{x:-2,y:3,scale:95}}};
 p.elementLayout={'card-photo':{desktop:{x:2,y:4,scale:98}}};p.photoPlacements={['card:'+p.gallery[0].src]:{...p.gallery[1],caption:'Card only'}};m.opening.elementLayout={'opening-photo':{mobile:{x:2,y:1,scale:98}}};
 const merged=merge(source,payload(m));assert.deepEqual(cicada(merged).editorialEdits,p.editorialEdits);
 const files=changedFiles(merged,source),after={...source,files:{...source.files,...files}};assert(eligible(source,after,Object.keys(files).map(p=>prefix+p)));
 const html=renderer(after).standalone(cicada(model(after)));assert.match(html,/Synthetic <strong>heading<\/strong>/);assert.match(html,/alt="Synthetic replacement"/);assert.match(html,/margin-inline-start:4%/);assert.match(html,/max-width:760px/);assert.doesNotMatch(html,/data-visual-text|guide-overlay|studio-alignment-selected/);
 const originalCount=(renderer(source).editorial(cicada(base)).match(new RegExp(entry.src.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'g'))||[]).length;
 assert(originalCount>0);assert.equal(cicada(merged).gallery[0].src,p.gallery[0].src);
 const reset=structuredClone(merged);delete cicada(reset).editorialEdits;delete cicada(reset).photoPlacements;const resetSource={...source,files:{...source.files,...files}};assert.equal(cicada(merge(resetSource,payload(reset))).editorialEdits,undefined);
});

test('placement replacement does not retain obsolete mobile/thumb/caption metadata',()=>{
 const m=structuredClone(base),p=cicada(m),src=p.gallery[0].src;
 p.photoPlacements={['card:'+src]:{src:p.gallery[1].src,alt:'New image',caption:''}};
 const cfg=JSON.parse(renderer(source).card(p).match(/application\/json">(.*?)<\/script>/s)[1]);assert.equal(cfg.gallery[0].alt,'New image');assert.equal(cfg.gallery[0].mobileSrc,undefined);assert.equal(cfg.gallery[0].thumbSrc,undefined);assert.equal(p.gallery[0].src,src);
});

test('untrusted HTML/CSS, stale identities, unknown sources and unbounded layouts are rejected',()=>{
 const mutations=[p=>p.editorialEdits={unknown:{base:'',text:'x'}},p=>p.editorialEdits={[textEntries[0][0]]:{base:'changed',text:'x'}},p=>p.editorialEdits={[textEntries[0][0]]:{base:textEntries[0][1].base,html:'<script>'}},p=>p.elementLayout={'card-photo':{desktop:{x:11}}},p=>p.elementLayout={'card-photo':{mobile:{scale:Infinity}}},p=>p.elementLayout={'card-photo':{desktop:{css:'x'}}},p=>p.elementLayout={arbitrary:{desktop:{x:2}}},p=>p.photoPlacements={['card:'+p.gallery[0].src]:{src:'private/original.jpg',alt:'bad'}},p=>{const [id,v]=Object.entries(registry).find(([,v])=>v.kind==='image');p.editorialEdits={[id]:{base:v.base,image:{src:'assets/web/tree-map/chicago-naip.pmtiles',alt:'bad',caption:''}}}}];
 for(const mutate of mutations){const m=structuredClone(base);mutate(cicada(m));assert.throws(()=>merge(source,payload(m)));}
 const after=structuredClone(source);after.files['projects/cicadas/content/editorial.html']+='malicious';assert.throws(()=>eligible(source,after,[prefix+'projects/cicadas/content/editorial.html']),/Manual review/);
});

test('new edit types persist through private Save, Reload, preview and download without Studio tools',async()=>{
 const fixture=structuredClone(source);fixture.commit='a'.repeat(40);const env={PORTFOLIO_DATA:new MemoryBucket(),PORTFOLIO_FIXTURE_SOURCE:fixture};const handler=studioHandler(async()=>true),origin='https://zanegiordano.com';
 const request=(path,data)=>new Request(origin+'/studio'+path,data?{method:'POST',headers:{Origin:origin,'X-Portfolio-Studio':'1','Content-Type':'application/json'},body:JSON.stringify(data)}:{});
 let state=await (await handler(request('/api/state'),env)).json();const p=state.projects.find(p=>p.slug==='cicadas');p.chapters.forEach(ch=>delete ch.visible);textEdit(p,textEntries[0][0],'Synthetic saved story');const [id,entry]=Object.entries(registry).find(([,v])=>v.kind==='image');p.editorialEdits[id]={base:entry.base,image:{src:p.gallery[0].src,alt:'Saved photo',caption:''},layout:{desktop:{x:3,y:6,scale:102}}};
 const save=await handler(request('/api/save',{...state,order:state.order}),env);assert.equal(save.status,200,await save.clone().text());state=await (await handler(request('/api/state'),env)).json();assert.equal(state.projects.find(p=>p.slug==='cicadas').editorialEdits[textEntries[0][0]].text,'Synthetic saved story');
 for(const [path,a]of Object.entries(fixture.assets)){a.key='fixture/'+path;await env.PORTFOLIO_DATA.put(a.key,new Uint8Array([1,2,3]));}
 const preview=await handler(request('/api/preview',{...state,section:'projects',selected:'cicadas'}),env);assert.equal(preview.status,200);const html=(await preview.json()).html;assert.match(html,/Synthetic saved story/);assert.match(html,/data-visual-text/);
 const download=await handler(request('/api/download',{...state,scope:'project',selected:'cicadas'}),env);assert.equal(download.status,200,await download.clone().text());const exported=await download.text();assert.match(exported,/Synthetic saved story/);assert.doesNotMatch(exported,/data-visual-text|guide-overlay|studio-alignment-selected/);
 const draft=await env.PORTFOLIO_DATA.get('drafts/current.json'),saved=await draft.json();const after={...fixture,files:{...fixture.files,...saved.files}};assert(eligible(fixture,after,Object.keys(saved.files).map(p=>prefix+p)));assert.match(renderer(after,{offline:true}).standalone(cicada(model(after))),/Saved photo/);
});


test('photo replacement preserves a valid editable caption and updates only its viewer and responsive sources',()=>{
 const html='<figure data-studio-key="v-figure"><a data-studio-key="v-link" href="assets/web/old.jpg" data-photo-open data-caption="Old"><picture><source srcset="assets/web/mobile.jpg"><img data-studio-key="v-photo" src="assets/web/old.jpg" alt="Old" width="200" height="100"></picture></a><figcaption data-studio-key="v-caption">Old caption</figcaption></figure>';
 const r=publicRegistry(html),p={slug:'example',editorialEdits:{'v-photo':{base:r['v-photo'].base,image:{src:'assets/web/new.jpg',alt:'New',caption:'New caption'}}}};
 const out=applyEditorial(html,p,true);assert.match(out,/data-visual-photo-caption="v-photo"/);assert.match(out,/>New caption<\/span><\/figcaption>/);assert.match(out,/href="assets\/web\/new.jpg"/);assert.doesNotMatch(out,/srcset|width="200"|Old caption/);
});

test('canonical saved overrides render as edits while an unedited fixture preserves original source',()=>{
 const after=structuredClone(source),p=structuredClone(cicada(base)),[id,entry]=textEntries[0];
 p.editorialEdits={...(p.editorialEdits??{}),[id]:{base:entry.base,text:'Synthetic canonical heading'}};
 after.files[`projects/${p.slug}/project.json`]=JSON.stringify(p);validateModel(model(after),after);
 const canonical=cicada(model(after));assert.match(applyEditorial(story,canonical),/Synthetic canonical heading/);
 const unedited={...canonical};delete unedited.editorialEdits;assert.equal(applyEditorial(story,unedited).replace(/ data-visual-project="[^"]*"/g,''),story);
});

test('visual adjustments and compact review records round-trip through trusted eligibility',async()=>{
 const {visualReviewQueue}=await import('../sites/personal/src/portfolio/lib/alignment.mjs');
 const {layoutDeclarations}=await import('../sites/personal/src/portfolio/lib/visual.mjs');
 // Keep the real portfolio's existing edits, including reviews on other projects.
 const source=await loadLocal(),path='projects/cicadas/content/editorial.html',id='v-fixture-review';
 source.files[path]+='<p data-studio-key="v-fixture-review">Review fixture</p>';
 const entry=publicRegistry(source.files[path])[id],baseline=model(source),owner=cicada(baseline);
 const oldMobile={x:4,y:-1,scale:100,review:{revision:'a'.repeat(40),issues:['responsive']}};
 owner.editorialEdits??={};
 owner.editorialEdits[id]={base:entry.base,layout:{mobile:{visual:oldMobile}}};
 source.files['projects/cicadas/project.json']=JSON.stringify(owner,null,2)+'\n';
 const previous=visualReviewQueue(baseline),m=model(source),p=cicada(m);
 const old={x:2,y:-3,scale:103},review={revision:'b'.repeat(40),issues:['overlap','responsive']};
 const visual={x:37,y:12,scale:108,review};
 p.editorialEdits[id].layout.desktop={...old,visual};
 const merged=merge(source,payload(m)),files=changedFiles(merged,source),after={...source,files:{...source.files,...files}};
 assert(eligible(source,after,Object.keys(files).map(p=>prefix+p)));
 const isAdded=r=>r.project===p.slug&&r.id===id&&r.device==='desktop';
 const queue=visualReviewQueue(model(after));
 assert.deepEqual(queue.filter(isAdded),[{project:p.slug,id,device:'desktop',x:37,y:12,scale:108,...review}]);
 assert.deepEqual(queue.filter(r=>!isAdded(r)),previous);
 assert.equal(layoutDeclarations(old),'margin-inline-start:2%!important;max-inline-size:98%!important;margin-block-start:-3px!important;zoom:1.03;');
 assert(layoutDeclarations({...old,visual}).startsWith(layoutDeclarations(old)));
 assert.doesNotMatch(layoutDeclarations({visual}),/margin|zoom|max-inline-size/);
 for(const html of [renderer(after).standalone(p),renderer(after,{offline:true}).standalone(p)]){assert(html.includes('portfolio-visual-offset'));assert(!html.includes(review.revision))}
 for(const invalid of [{x:2049},{y:NaN},{scale:0},{inline:true},{review:{...review,issues:['overlap','overlap']}},{review:{...review,issues:['<script>']}},{review:{...review,html:'x'}},{review:{...review,revision:'main'}}]){
  p.editorialEdits[id].layout.desktop.visual={...visual,...invalid};assert.throws(()=>merge(source,payload(m)),/alignment/);
 }
 const wrapper=Object.keys(registry).find(k=>registry[k].kind==='group'&&!registry[k].alignmentRole);
 p.editorialEdits[id].layout.desktop.visual=visual;
 p.editorialEdits[wrapper]={base:registry[wrapper].base,layout:{desktop:{visual}}};
 assert.throws(()=>merge(source,payload(m)),/content element/);delete p.editorialEdits[wrapper];
 delete p.editorialEdits[id].layout.desktop.visual;assert.deepEqual(visualReviewQueue(merge(after,payload(m))),previous);assert.deepEqual(p.editorialEdits[id].layout.desktop,old);
});
