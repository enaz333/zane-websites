import test from 'node:test';
import assert from 'node:assert/strict';
import {editorSource} from './portfolio-editor.fixture.mjs';
import {model,merge,gallerySettings,changedFiles} from '../sites/personal/src/portfolio/lib/model.mjs';
import {renderer} from '../sites/personal/src/portfolio/lib/render.mjs';
import {chapterNodes} from '../sites/personal/src/portfolio/lib/visual.mjs';
import {inlineText} from '../sites/personal/src/portfolio/lib/text.mjs';
import {eligible} from '../scripts/studio_auto_publish.mjs';
const source=await editorSource(),base=model(source);
const payload=m=>({projects:m.projects,order:m.site.projectOrder,opening:m.opening});
const chapterMarkup=html=>Object.fromEntries(chapterNodes(html).map(node=>[node.attrs['data-chapter-id'],html.slice(node.start,node.end)]));

test('line breaks and emphasis render as bounded text while HTML stays escaped',()=>{
 assert.equal(inlineText('One\n**Two** and *three* <script>alert(1)</script>'),'One<br><strong>Two</strong> and <em>three</em> &lt;script&gt;alert(1)&lt;/script&gt;');
 assert.equal(inlineText('**Two\nlines**'),'<strong>Two<br>lines</strong>');
 const m=structuredClone(base);m.opening.paragraphs[0]='One\n**Two** and *three*';
 assert.match(renderer(source).opening(m.opening)[0],/One<br><strong>Two<\/strong> and <em>three<\/em>/);
});

test('highlights default off, publish per project and survive switching off again',()=>{
 const m=structuredClone(base),first=m.projects[0];
 const card=p=>JSON.parse(renderer(source).card(p).match(/application\/json">(.*?)<\/script>/s)[1]);
 const saved=structuredClone(first.highlights);
 assert.equal(first.highlightsEnabled,undefined);
 assert.deepEqual(card(first).highlights,[]);
 first.highlightsEnabled=true;
 const enabled=merge(source,payload(m));
 assert.deepEqual(card(enabled.projects[0]).highlights,saved);
 assert.deepEqual(card(enabled.projects.find(p=>p.slug==='photography')).highlights,[]);
 const path=`projects/${first.slug}/project.json`;
 const after=structuredClone(source),changes=changedFiles(enabled,source);
 assert.deepEqual(Object.keys(changes),[path]);
 after.files[path]=changes[path];
 assert(eligible(source,after,['sites/personal/src/portfolio/'+path]));
 assert.equal(model(after).projects[0].highlightsEnabled,true);
 delete first.highlightsEnabled;
 const disabled=merge(after,payload(m));
 assert.deepEqual(card(disabled.projects[0]).highlights,[]);
 assert.deepEqual(disabled.projects[0].highlights,saved);
 assert.deepEqual(disabled.projects,base.projects);
 assert.deepEqual(changedFiles(disabled,source),{});
});

test('Studio can keep unfinished highlights hidden and validates visibility and public copy',()=>{
 const m=structuredClone(base),p=m.projects[0];
 p.highlightsEnabled=false;
 p.highlights=[{title:'In progress',text:''}];
 assert.doesNotThrow(()=>merge(source,payload(m)));
 p.highlightsEnabled=true;
 assert.throws(()=>merge(source,payload(m)),/complete 3–8 highlights/);
 for(const invalid of ['false',1,null]){
  p.highlightsEnabled=invalid;
  assert.throws(()=>merge(source,payload(m),true),/Invalid highlight visibility/);
 }
 p.highlightsEnabled=false;
 p.highlights[0].url='unapproved';
 assert.throws(()=>merge(source,payload(m)),/Invalid highlight/);
});

test('all projects have an optional gallery, with Photography initially open',()=>{
 const r=renderer(source);
 for(const project of base.projects){
  // Exercise default disclosure independently of saved editorial settings.
  const {photography,...p}=project;if(p.slug==='photography')delete p.chapters;
  const story=r.editorial(p),settings=gallerySettings(p);
  assert(settings.galleryEnabled);assert.equal(settings.slideshowFit,p.slug==='photography'?'natural':'auto');
  if(p.slug==='photography'){assert.match(story,/data-project-gallery open>/);assert.match(story,/Full Gallery/)}
  else assert.match(story,/<details class="(?:project-gallery-disclosure|cj-chapter)"[^>]*>/);
  const hidden=structuredClone(p);hidden.photography={...settings,galleryEnabled:false};
  assert.doesNotMatch(r.editorial(hidden),/data-project-gallery|project-gallery-disclosure|class="photography-grid"/);
  assert.equal(JSON.parse(r.card(hidden).match(/application\/json">(.*?)<\/script>/s)[1]).gallery.length,settings.featured.length);
 }
});

test('new project gallery and palette settings are eligible content and survive model merging',()=>{
 const m=structuredClone(base),p=m.projects.find(p=>p.slug==='neighbors-of-the-past');
 p.photography={featured:[p.gallery[1].src],showCaptions:true,galleryEnabled:false,slideshowFit:'natural'};
 p.palette={accent:'#759B83',textShade:'#49665B',middle:'#D7E4DB',mobileBase:'#759B83',custom:true};
 const merged=merge(source,payload(m)).projects.find(c=>c.slug===p.slug);
 assert.deepEqual(merged.photography,p.photography);assert.deepEqual(merged.palette,p.palette);
 const after=structuredClone(source),path=`projects/${p.slug}/project.json`;after.files[path]=JSON.stringify(p);
 assert(eligible(source,after,['sites/personal/src/portfolio/'+path]));
 const card=JSON.parse(renderer(source).card(p).match(/application\/json">(.*?)<\/script>/s)[1]);
 assert.equal(card.gallery.length,1);assert(card.gallery[0].src.endsWith(p.gallery[1].src));
 assert.equal(card.photography.slideshowFit,'natural');
 for(const mutate of [p=>p.palette.accent='red; background:url(x)',p=>p.palette.unknown='#123456',p=>p.photography.galleryEnabled='yes',p=>p.photography.slideshowFit='script',p=>p.photography.featured=['assets/web/unknown.jpg'],p=>p.photography.script='x']){
  const bad=structuredClone(m);mutate(bad.projects.find(c=>c.slug===p.slug));assert.throws(()=>merge(source,payload(bad)));
 }
});

test('Studio orders whole chapters, hides subtitles and can publish an intro alone',()=>{
 const m=structuredClone(base),p=m.projects.find(p=>p.slug==='social-impact-buildfest');
 p.hidden=false;p.chapters.forEach(ch=>delete ch.visible);p.photography.galleryEnabled=true;
 const ids=['weekend','distinction','design','scaling','archive','gallery'];
 p.chapters.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id));
 p.chapters.find(ch=>ch.id==='distinction').subtitle='Synthetic subtitle';
 const r=renderer(source),before=r.editorial(p);
 const {scaling,archive}=chapterMarkup(before);
 assert.match(scaling,/class="bf-playbook-diagram"/);
 assert.doesNotMatch(scaling,/class="bf-project-list"/);
 assert.match(archive,/class="bf-project-list"/);
 assert.doesNotMatch(archive,/class="bf-playbook-diagram"/);
 const transcript=before.match(/<details class="bf-transcript">[\s\S]*?<\/details>/)[0];
 p.chapters.reverse();
 p.chapters.find(ch=>ch.id==='distinction').showSubtitle=false;
 const after=r.editorial(merge(source,payload(m)).projects.find(project=>project.slug===p.slug));
 assert.ok(after.indexOf('data-chapter-id="gallery"')<after.indexOf('data-chapter-id="archive"'));
 assert.ok(after.includes(transcript));
 assert.ok(!after.includes(p.chapters.find(ch=>ch.id==='distinction').subtitle));
 p.photography.galleryEnabled=false;
 p.chapters.filter(ch=>ch.id!=='gallery').forEach(ch=>ch.visible=false);
 assert.doesNotMatch(r.editorial(p),/<details/);
 assert.ok(r.editorial(p).includes('bf-majors-number'));
 p.hidden=true;
 assert.doesNotMatch(r.home(m),/id="social-impact-buildfest"/);
 assert.ok(r.home(m,{selected:p.slug}).includes('id="social-impact-buildfest"'));
 p.chapters.pop();
 assert.throws(()=>merge(source,payload(m)),/registered chapter/);
});

test('ARRR.duino reflections start collapsed and retain their own content when reordered in Studio',()=>{
 const m=structuredClone(base),p=m.projects.find(p=>p.slug==='arrrduino');
 const r=renderer(source);
 const stories=p.chapters.filter(ch=>ch.id!=='gallery');
 for(const ch of stories)ch.visible=true;
 p.photography.galleryEnabled=false;
 const before=r.editorial(p);
 assert.equal((before.match(/class="ar-chapter"/g)??[]).length,5);
 assert.doesNotMatch(before,/<details[^>]*\sopen\b/);
 assert.match(before.split('<details')[0],/data-studio-key="v-reflections"/);
 const first=stories.find(ch=>ch.id==='laptops');
 first.visible=false;
 p.chapters.reverse();
 const after=r.editorial(merge(source,payload(m)).projects.find(c=>c.slug===p.slug));
 assert.doesNotMatch(after,/data-studio-key="v-laptops"/);
 const reordered=chapterMarkup(after);
 assert.deepEqual(Object.keys(reordered),stories.filter(ch=>ch.visible).reverse().map(ch=>ch.id));
 assert.match(reordered.designer,/data-studio-key="v-team-photo"/);
 assert.match(reordered['why-ar'],/data-studio-key="v-workbench-image"/);
});
