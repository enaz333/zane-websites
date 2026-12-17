import test from 'node:test';
import assert from 'node:assert/strict';
import {loadLocal} from '../scripts/build_portfolio.mjs';
import {eligible,contentSinceLive,validateChanges} from '../scripts/studio_auto_publish.mjs';
const base=await loadLocal(),prefix='sites/personal/src/portfolio/';
function change(path,edit){const after=structuredClone(base);const c=JSON.parse(after.files[path]);edit(c);after.files[path]=JSON.stringify(c);return after;}
const project='projects/roses-of-the-rubble/project.json';
test('each pinned snapshot loads once while PR and cumulative eligibility remain independent',async()=>{
 const copy=prefix+project;
 const params={base:'main-sha',head:'pr-sha',live:'main-sha',paths:[copy],sinceLive:[copy]};
 const snapshots={
  'main-sha':base,
  'pr-sha':change(project,c=>c.description='A revised public description.'),
  'live-sha':change(project,c=>c.route='/previous')
 };
 const reads=[];
 const read=async sha=>{reads.push(sha);return snapshots[sha]};
 await validateChanges(params,read);
 assert.deepEqual(reads,['main-sha','pr-sha']);
 reads.length=0;
 await assert.rejects(validateChanges({...params,live:'live-sha'},read),/Engineering field changed: route/);
 assert.deepEqual(reads,['main-sha','pr-sha','live-sha']);
 await assert.rejects(validateChanges({...params,paths:['workers/personal.mjs']},read),/Manual review required/);
 await assert.rejects(validateChanges({...params,sinceLive:[prefix+'projects/missing/project.json']},read),/New or deleted/);
});
test('existing Studio copy and opening positioning are eligible',()=>{
 assert(eligible(base,change(project,c=>c.description='A revised public description.'),[prefix+project]));
 assert(eligible(base,change('site/homepage/opening.json',c=>c.bioPosition=c.bioPosition==='above'?'below':'above'),[prefix+'site/homepage/opening.json']));
});
test('code, routes, private namespaces and unselected media require manual review',()=>{
 assert.throws(()=>eligible(base,base,['workers/personal.mjs']));
 assert.throws(()=>eligible(base,base,[prefix+'projects/cicadas/assets/web/tree-map/cicada-tree-map.js']));
 assert.throws(()=>eligible(base,change(project,c=>c.route='/different'),[prefix+project]));
 assert.throws(()=>eligible(base,change(project,c=>c.pdf.pagination='unsafe'),[prefix+project]));
 assert.throws(()=>eligible(base,change('media.json',c=>c.private={key:'private/originals/x'}),[prefix+'media.json']));
 const hash='a'.repeat(64),key=`projects/roses-of-the-rubble/assets/web/import-${hash}.jpg`;
 assert.throws(()=>eligible(base,change('media.json',c=>c[key]={key:`draft-media/roses-of-the-rubble/${hash}.jpg`,sha256:hash,type:'image/jpeg',size:1024}),[prefix+'media.json']));
});
test('unknown fields, invalid content and new project files are rejected',()=>{
 assert.throws(()=>eligible(base,change(project,c=>c.script='arbitrary'),[prefix+project]));
 assert.throws(()=>eligible(base,change(project,c=>c.description=''),[prefix+project]));
 assert.throws(()=>eligible(base,base,[prefix+'projects/new-project/project.json']));
 assert.throws(()=>eligible(base,change('site/site-config.json',c=>c.title='unreviewed'),[prefix+'site/site-config.json']));
});

test('selected valid upload can publish; originals and changed archive cannot',()=>{
 const after=structuredClone(base),hash='b'.repeat(64),rel=`assets/web/import-${hash}.jpg`,path='projects/roses-of-the-rubble/'+rel;
 const media=JSON.parse(after.files['media.json']);media[path]={key:`draft-media/roses-of-the-rubble/${hash}.jpg`,sha256:hash,type:'image/jpeg',size:1024};
 after.files['media.json']=JSON.stringify(media);after.assets[path]=media[path];
 const c=JSON.parse(after.files[project]);c.gallery.push({src:rel,alt:'Public prepared image'});after.files[project]=JSON.stringify(c);
 assert(eligible(base,after,[prefix+project,prefix+'media.json']));
 media[path].key='private/originals/'+hash;after.files['media.json']=JSON.stringify(media);
 assert.throws(()=>eligible(base,after,[prefix+project,prefix+'media.json']));
 const changed=change('media.json',m=>Object.values(m)[0].size++);
 assert.throws(()=>eligible(base,changed,[prefix+'media.json']));
});


test('production baseline excludes pending engineering even when the current PR is only copy',()=>{
 assert.deepEqual(contentSinceLive(['PORTFOLIO-WORKFLOW.md','docs/studio-auto-publishing.md','scripts/studio_auto_publish.mjs','tests/studio-auto-publish.test.mjs',prefix+project]),[prefix+project]);
 for(const p of ['scripts/validate.py','workers/personal.mjs','sites/personal/wrangler.json','.github/workflows/portfolio-release.yml','package-lock.json','scripts/build_portfolio.mjs',prefix+'lib/render.mjs',prefix+'studio-hub/index.html',prefix+'projects/cicadas/content/editorial.html'])assert.throws(()=>contentSinceLive([prefix+project,p]));
});

test('creative learning bookmark does not block cumulative Studio publishing',()=>{
 const bookmark='docs/portfolio-creative/learning-state.json';
 const copy=prefix+project;
 assert.deepEqual(contentSinceLive([bookmark]),[]);
 assert.deepEqual(contentSinceLive(['docs/portfolio-creative/COPY.md',bookmark,copy]),[copy]);
 const after=change(project,c=>c.description='A revised public description.');
 assert(eligible(base,after,contentSinceLive([bookmark,copy])));
 // The exception is not a blanket JSON exemption or a new Studio write permission.
 for(const p of ['docs/portfolio-creative/other.json','docs/other/learning-state.json','package.json','projects.json',prefix+'lib/render.mjs','.github/workflows/studio-auto-publish.yml']) {
  assert.throws(()=>contentSinceLive([bookmark,copy,p]),/Unreleased engineering change requires production approval/);
 }
 assert.throws(()=>eligible(base,after,[copy,bookmark]),/Manual review required/);
});
