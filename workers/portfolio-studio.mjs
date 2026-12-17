import {readBytes, readJSON} from './portfolio-request.mjs';
import {publicRegistry} from '../sites/personal/src/portfolio/lib/visual.mjs';
import {inspectMP4,MAX_VIDEO_BYTES,MAX_POSTER_BYTES} from '../sites/personal/src/portfolio/lib/video.mjs';
import {withStorageLock,mediaReferences,storagePlan,cleanupStorage,retentionMaintenance} from './portfolio-retention.mjs';
import {createAccessVerifier} from './studio-auth.mjs';
import {rangedObject,seekableVideo,sanitizeJPEG,uploadedAsset,uploadAssets,previewAssets} from './portfolio-storage.mjs';
import {zipResponse} from './portfolio-zip.mjs';
import {renderer} from '../sites/personal/src/portfolio/lib/render.mjs';
import {PDF_ENABLED} from '../sites/personal/src/portfolio/lib/features.mjs';
import {assert,clone,json,model,merge,changedFiles,tuning,openingTuning,validSlug,validateModel} from '../sites/personal/src/portfolio/lib/model.mjs';
import {pinnedSource,loadSource,sourceAsset,withDeployedAssets,digest,github,head,prefix} from '../sites/personal/src/portfolio/lib/source.mjs';
import registry from '../projects.json' with {type:'json'};

const origin='https://zanegiordano.com';
const verify=createAccessVerifier(fetch,()=>{},origin);
const draftKey='drafts/current.json';
export class Conflict extends Error {constructor(message){super(message);this.status=409;}}
function reply(value,status=200) {return Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});}
function checkRevision(data,context) {
  if(data.revision!==context.revision)throw new Conflict('The source or saved draft changed. Reload to review the latest version; your previous saved drafts remain in Recovery.');
  if(context.conflict)throw new Conflict('GitHub changed after this draft was saved. Reconcile the draft or load the GitHub version before saving. Recovery keeps the saved draft.');
}
const nonConfigFiles = files => Object.fromEntries(Object.entries(files??{}).filter(([p])=>p.includes('/content/')));
const latestKey='deployments/latest.json';
function sameFile(path,a,b) {
  if(a===b)return true;
  if(path.endsWith('.json')&&a&&b)try{return JSON.stringify(JSON.parse(a))===JSON.stringify(JSON.parse(b));}catch{}
  return false;
}
const sameFiles=(a,b)=>!!b&&Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([p,v])=>sameFile(p,v,b[p]));
function draftContext(source,etag,rawDraft,assertLease) {
  const draft=rawDraft&&Object.entries(rawDraft.files).some(([p,v])=>!sameFile(p,v,source.files[p]))?rawDraft:null;
  const conflict=!!draft&&draft.baseRevision!==source.revision;
  const revision=source.revision+':'+(etag??'canonical');
  const working=draft&&!conflict?{...source,files:{...source.files,...draft.files}}:source;
  return {source:working,canonical:source,draft,rawDraft,etag,revision,conflict,assertLease};
}
export async function context(env) {
  const [source,object]=await Promise.all([loadSource(env).then(s=>uploadAssets(env,s)),env.PORTFOLIO_DATA.get(draftKey)]);
  return contextWithDraft(env,source,object);
}
async function contextWithDraft(env,source,object) {
  const ctx=draftContext(source,object?.etag,object?await object.json():null);
  if(ctx.conflict){
    // A later change on main must not resurrect a fully published snapshot.
    const latest=await (await env.PORTFOLIO_DATA.get(latestKey))?.json();
    if(latest?.verifiedAt&&latest.draftId===ctx.draft.id){
      if(latest.hasPrivateChanges===false){ctx.draft=null;ctx.conflict=false;}
      else if(latest.hasPrivateChanges)ctx.publishedBase=latest.sourceCommit;
    }
  }
  return ctx;
}
async function printFingerprint(source,c) {
  return digest(renderer(source,{media:p=>'asset:'+p+':'+(source.assets[p]?.sha256??source.assets[p]?.blob??source.assets[p]?.size)}).print(c));
}
async function state(ctx,env) {
  const m=model(ctx.source),assets={};for(const c of m.projects)assets[c.slug]=Object.keys(ctx.source.assets).filter(p=>p.startsWith('projects/'+c.slug+'/assets/web/')&&/\.(jpg|jpeg|png|webp|gif|avif|svg)$/.test(p)).map(p=>p.slice(('projects/'+c.slug+'/').length)).sort();
  const pdfStatus=PDF_ENABLED?Object.fromEntries(await Promise.all(m.projects.map(async c=>{
    if(!c.pdf?.include)return [c.slug,'Not included yet — draft'];
    const record=await env.PORTFOLIO_DATA.get('pdf/state/'+c.slug+'.json');
    if(record){const saved=await record.json();return [c.slug,saved.printHash===await printFingerprint(ctx.source,c)?'Current':'PDF out of date — export required'];}
    return [c.slug,await env.PORTFOLIO_DATA.head('pdf/latest/'+c.slug+'.pdf')?'Existing PDF — freshness not recorded':'PDF missing — export required'];
  }))):undefined;
  return {revision:ctx.revision,canonicalRevision:ctx.canonical.revision,sourceCommit:ctx.canonical.commit,order:m.site.projectOrder,projects:m.projects,opening:m.opening,layout:{expandedContentGap:m.site.expandedContentGap??32},assets,editorialRegistry:Object.fromEntries(m.projects.map(c=>[c.slug,publicRegistry(ctx.source.files[`projects/${c.slug}/content/editorial.html`])])),tuning,openingTuning,pdfEnabled:PDF_ENABLED,pdfStatus,conflict:ctx.conflict,hasDraft:!!ctx.draft,canonicalEditing:!!ctx.canonicalEditing,recovery:ctx.draft?{id:ctx.draft.id,savedAt:ctx.draft.savedAt,conflict:ctx.draft.baseRevision!==ctx.canonical.revision}:null};
}
const canonicalContext=ctx=>({...ctx,source:ctx.canonical,conflict:false,canonicalEditing:true});
// Compare visible changes before carrying private projects through a fresh canonical edit.
function edits(ctx,data) {
  const m=merge(ctx.source,data),base=model(ctx.canonical);
  for(const project of m.projects)if(project.hidden===false&&base.projects.find(p=>p.slug===project.slug)?.hidden===undefined)delete project.hidden;
  if(m.site.expandedContentGap===32&&base.site.expandedContentGap===undefined)delete m.site.expandedContentGap;
  const files=changedFiles(m,ctx.canonical);
  for(const [p,v]of Object.entries(files))if(sameFile(p,v,ctx.canonical.files[p]))delete files[p];
  return ctx.canonicalEditing?files:{...nonConfigFiles(ctx.draft?.files),...files};
}
function preservePrivate(ctx,files) {
  if(!ctx.canonicalEditing||!ctx.draft)return files;
  const config='site/site-config.json',site=JSON.parse(files[config]??ctx.canonical.files[config]);
  const previous=ctx.draft.files,order=JSON.parse(previous[config]??ctx.canonical.files[config]).projectOrder;
  for(const slug of order){
    const prefix='projects/'+slug+'/',manifest=prefix+'project.json';
    if(!previous[manifest])continue;
    const project=JSON.parse(previous[manifest]);
    if(project.status!=='draft'&&ctx.canonical.files[manifest])continue;
    if(files[manifest]||ctx.canonical.files[manifest]&&JSON.parse(ctx.canonical.files[manifest]).status==='ready')
      throw new Conflict('A saved project also uses '+slug+'. Recover the saved draft before editing or replacing it.');
    // A new project marked ready but never released needs explicit recovery before publication.
    if(project.status!=='draft')throw new Conflict('Recover your unpublished project '+slug+' first so it cannot be published by an unrelated edit.');
    for(const [p,v]of Object.entries(previous))if(p.startsWith(prefix))files[p]=v;
    if(!site.projectOrder.includes(slug)){site.projectOrder.push(slug);files[config]=json(site);}
  }
  return files;
}
async function invalidateUsage(env) {
  try{await env.PORTFOLIO_DATA.delete('storage/usage.json');}catch{}
}
async function writeDraft(env,ctx,files) {
  const value={baseRevision:ctx.canonical.revision,baseCommit:ctx.canonical.commit,files,savedAt:new Date().toISOString(),id:crypto.randomUUID()};
  ctx.assertLease();
  if(ctx.rawDraft)await env.PORTFOLIO_DATA.put('drafts/previous.json',json(ctx.rawDraft));
  ctx.assertLease();
  const result=await env.PORTFOLIO_DATA.put(draftKey,json(value),{onlyIf:ctx.etag?{etagMatches:ctx.etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json'}});
  if(!result){await env.PORTFOLIO_DATA.put('drafts/history/'+value.id+'.json',json(value));throw new Conflict('A different browser saved first. Reload to review its changes. Your attempted save is preserved in Recovery.');}
  // Cache invalidation is advisory. The conditional write above already committed.
  await invalidateUsage(env);
  return draftContext(ctx.canonical,result.etag,value,ctx.assertLease);
}
async function videoImport(env,ctx,request,bytes) {
  checkRevision({revision:request.headers.get('X-Portfolio-Revision')},ctx);
  assert(request.headers.get('Content-Type')==='video/mp4','Upload a browser-compatible MP4.');
  const hash=request.headers.get('X-Portfolio-SHA256');assert(/^[a-f0-9]{64}$/.test(hash??''),'The video checksum is missing. Retry the upload.');
  const info=inspectMP4(bytes),path=`site/homepage/assets/import-${hash}.mp4`,key=`draft-video/${hash}.mp4`;
  const existing=await env.PORTFOLIO_DATA.head(key);
  if(existing)assert(existing.size===bytes.length&&existing.customMetadata?.sha256===hash&&await digest(bytes)===hash,'Video checksum conflicts with stored media.');
  else await env.PORTFOLIO_DATA.put(key,bytes,{sha256:hash,onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'video/mp4'},customMetadata:{path,sha256:hash,type:'video/mp4'}});
  await invalidateUsage(env);return {video:path.slice('site/homepage/'.length),...info};
}
async function videoPoster(env,ctx,data) {
  assert(/^assets\/import-[a-f0-9]{64}\.mp4$/.test(data.video??''),'Select an uploaded MP4 before preparing its poster.');
  const video=ctx.source.assets['site/homepage/'+data.video];assert(video?.key?.startsWith('draft-video/'),'The uploaded video is unavailable. Retry the import.');
  const input=bytes64(data.poster,MAX_POSTER_BYTES),bytes=sanitizeJPEG(input),hash=await digest(bytes),path=`site/homepage/assets/import-${hash}.jpg`,key=`draft-posters/${hash}.jpg`;
  if(!await env.PORTFOLIO_DATA.head(key))await env.PORTFOLIO_DATA.put(key,bytes,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'image/jpeg'},customMetadata:{path,sha256:hash,type:'image/jpeg'}});
  await invalidateUsage(env);return {video:data.video,poster:path.slice('site/homepage/'.length)};
}
function bytes64(value,max) {assert(typeof value==='string'&&value.length<=Math.ceil(max*4/3)+8,'Upload exceeds the size limit.');let decoded;try{decoded=atob(value);}catch{throw Error('Invalid upload encoding.');}assert(decoded.length<=max,'Upload exceeds the size limit.');const bytes=new Uint8Array(decoded.length);for(let i=0;i<decoded.length;i++)bytes[i]=decoded.charCodeAt(i);return bytes;}
async function imageImport(env,ctx,data) {
  assert(model(ctx.source).projects.some(p=>p.slug===data.slug),'Unknown project.');
  const derivative=sanitizeJPEG(data.web instanceof Uint8Array?data.web:bytes64(data.web,10*1024*1024)),hash=await digest(derivative),path=`projects/${data.slug}/assets/web/import-${hash}.jpg`,key='draft-media/'+data.slug+'/'+hash+'.jpg';
  // The original is opaque private storage; no API can serve this namespace.
  let originalKey;
  if(data.original||data.data) {const original=data.original??bytes64(data.data,20*1024*1024);assert(original.byteLength<=20*1024*1024,'Original image exceeds 20 MB.');originalKey='private/originals/'+await digest(original);if(!await env.PORTFOLIO_DATA.head(originalKey))await env.PORTFOLIO_DATA.put(originalKey,original,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/octet-stream'},customMetadata:{managed:await env.PORTFOLIO_DATA.head(key)?'false':'true'}});}
  if(!await env.PORTFOLIO_DATA.head(key))await env.PORTFOLIO_DATA.put(key,derivative,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'image/jpeg'},customMetadata:{path,sha256:hash,type:'image/jpeg',...(originalKey?{originalKey}:{})}});
  await invalidateUsage(env);
  return {src:path.slice(('projects/'+data.slug+'/').length),assets:[...new Set([...Object.keys(ctx.source.assets),path])].filter(p=>p.startsWith('projects/'+data.slug+'/assets/web/')&&/\.(jpg|jpeg|png|webp|gif|avif|svg)$/.test(p)).map(p=>p.slice(('projects/'+data.slug+'/').length))};
}
function threeWay(base,ours,theirs,path='',conflicts=[]) {
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  if(equal(ours,base))return clone(theirs);if(equal(theirs,base)||equal(ours,theirs))return clone(ours);
  if(base&&ours&&theirs&&typeof base==='object'&&!Array.isArray(base)&&!Array.isArray(ours)&&!Array.isArray(theirs)) {
    const out={};for(const k of new Set([...Object.keys(base),...Object.keys(ours),...Object.keys(theirs)])){const v=threeWay(base[k],ours[k],theirs[k],path?path+'.'+k:k,conflicts);if(v!==undefined)out[k]=v;}return out;
  }
  conflicts.push(path);return clone(theirs);
}
async function reconcile(env,ctx,data) {
  if(data.revision!==ctx.revision)throw new Conflict('Reload before reconciling.');assert(ctx.draft,'There is no saved draft.');
  if(ctx.draft.baseRevision===ctx.canonical.revision)return state({...ctx,source:{...ctx.canonical,files:{...ctx.canonical.files,...ctx.draft.files}},conflict:false,canonicalEditing:false},env);
  // For a mixed publication, compare private changes against the verified release.
  // This avoids replaying published edits over subsequent GitHub changes.
  const base=await loadSource(env,ctx.publishedBase??ctx.draft.baseCommit),conflicts=[],files={};
  for(const [p,ours]of Object.entries(ctx.draft.files)) {
    const parse=value=>value!==undefined&&p.endsWith('.json')?JSON.parse(value):value;
    const merged=threeWay(parse(base.files[p]),parse(ours),parse(ctx.canonical.files[p]),p,conflicts);
    if(merged!==undefined)files[p]=p.endsWith('.json')?json(merged):merged;
  }
  if(conflicts.length)throw new Conflict('Both versions changed these fields: '+conflicts.join(', ')+'. Download the saved draft from Recovery and copy the intended values into the latest source.');
  const source={...ctx.canonical,files:{...ctx.canonical.files,...files}};
  validateModel(model(source),source);
  return state(await writeDraft(env,ctx,files),env);
}
async function propose(env,ctx,prior,attemptId) {
  assert(ctx.draft,'Save changes before deploying.');
  prior??=await requirePublishingIdle(env,ctx.draft.id);
  const sameDraft=prior.draftId===ctx.draft.id;
  if(sameDraft&&prior.pr&&!prior.retryable)return prior;
  const working=validateModel(model(ctx.source),ctx.source),canonical=model(ctx.canonical);
  // Unpublished draft projects stay in R2 even when another ready project is deployed.
  const m=clone(working);
  m.projects=working.projects.flatMap(c=>{
    if(c.status==='ready')return [c];
    const old=canonical.projects.find(p=>p.slug===c.slug);
    return old?[{...old,status:'archived'}]:[];
  });
  m.site.projectOrder=m.site.projectOrder.filter(slug=>m.projects.some(c=>c.slug===slug));
  const files=changedFiles(m,ctx.canonical);
  for(const [p,v]of Object.entries(nonConfigFiles(ctx.draft.files)))if(m.projects.some(c=>c.status==='ready'&&p.startsWith('projects/'+c.slug+'/')))files[p]=v;
  for(const [p,v]of Object.entries(files))if(sameFile(p,v,ctx.canonical.files[p]))delete files[p];
  if(!Object.keys(files).length)return {state:'recovery',draftId:ctx.draft.id,retryable:false,message:'Saved privately. There are no public changes to publish.'};
  const publicFiles={...ctx.canonical.files,...files};
  const media={};for(const [p,a]of mediaReferences(publicFiles,ctx.source.assets))media[p]={key:a.key,sha256:a.sha256,type:a.type,size:a.size};
  if(!sameFile('media.json',json(media),ctx.canonical.files['media.json']))files['media.json']=json(media);

  // A branch is resumable only with its original parent. A movement that did
  // not change any portfolio inputs is safe to rebase before creating a PR.
  const main=()=>env.PORTFOLIO_FIXTURE_SOURCE?.commit??head(env);
  const baseCommit=await main();
  if(baseCommit!==ctx.canonical.commit&&(await loadSource(env,baseCommit)).revision!==ctx.canonical.revision)
    throw new Conflict('GitHub changed before publication. Reload and reconcile your saved draft.');
  const resumed=sameDraft&&!prior.pr&&prior.baseCommit===baseCommit;
  const id=resumed?prior.id:crypto.randomUUID(),branch='codex/portfolio-'+id;
  const pending={id,branch,draftId:ctx.draft.id,baseCommit,state:'preparing',
    ...(/^[a-f0-9-]{36}$/.test(attemptId)?{attemptId}:{}),
    createdAt:resumed?prior.createdAt:new Date().toISOString(),
    hasPrivateChanges:Object.entries(ctx.draft.files).some(([p,v])=>!sameFile(p,v,publicFiles[p])),
    ...(resumed&&prior.head?{head:prior.head}:{})};
  const record=async()=>{
    ctx.assertLease();
    await env.PORTFOLIO_DATA.put('deployments/operations/'+id+'.json',json({...pending,keys:Object.values(media).map(a=>a.key)}));
    ctx.assertLease();
    await env.PORTFOLIO_DATA.put(latestKey,json(pending));
  };
  const post=(path,body)=>{ctx.assertLease();return github(env,path,'POST',body);};
  if(!pending.head){
    const commit=await github(env,'/git/commits/'+baseCommit);
    const tree=await post('/git/trees',{base_tree:commit.tree.sha,tree:Object.entries(files).map(([p,content])=>({path:prefix+p,mode:'100644',type:'blob',content}))});
    const created=await post('/git/commits',{message:'Update portfolio from saved Studio draft '+ctx.draft.id,tree:tree.sha,parents:[baseCommit]});
    pending.head=created.sha;
    // Persist before the first externally visible mutation, never after it.
    await record();
  }
  // A lost response may have created the ref. Only reuse the exact saved head.
  try{await post('/git/refs',{ref:'refs/heads/'+branch,sha:pending.head});}
  catch(error){const ref=await github(env,'/git/ref/heads/'+branch);if(ref.object?.sha!==pending.head)throw error;}
  if(await main()!==baseCommit)throw new Conflict('GitHub moved during preparation. Your snapshot is saved. Reload and retry from the current version.');
  const pr=await post('/pulls',{title:'Publish saved portfolio changes',head:branch,base:'main',body:`Portfolio Studio saved draft ${ctx.draft.id}.\n\nOnly canonical portfolio JSON and approved derivative media references are changed. Required validation and main protection apply. Eligible content publishes automatically after independent checks; engineering changes retain protected approval.\n\nBase source: ${baseCommit}. Draft saved: ${ctx.draft.savedAt}.`});
  Object.assign(pending,{pr:pr.number,url:pr.html_url,state:'queued'});
  await record();
  return {...pending,retryable:false,message:'Publishing queued. Eligible Studio content publishes automatically after checks pass. Engineering changes require manual review.'};
}

const expired=at=>!Number.isFinite(Date.parse(at))||Date.now()-Date.parse(at)>30*60*1000;
async function automaticRun(env,d) {
  const title='Studio publish '+d.head;
  if(d.runId){
    try {
      const run=await github(env,'/actions/runs/'+d.runId);
      if(run.display_title===title)return run;
    } catch(error) {
      // A stored Actions run can age out while the PR is still open.
      if(error.upstreamStatus!==404)throw error;
    }
  }
  // Cover older operations even after unrelated Validate runs displace them.
  for(let page=1;page<=3;page++){
    const {workflow_runs:runs=[]}=await github(env,'/actions/workflows/studio-auto-publish.yml/runs?per_page=100&page='+page);
    const match=runs.find(r=>r.display_title===title);
    if(match)return match;
    if(runs.length<100||Date.parse(runs.at(-1).created_at)<Date.parse(d.createdAt)-60000)break;
  }
}
async function deploymentStatus(env) {
  const bucket=env.PORTFOLIO_DATA,stored=await bucket.get(latestKey);
  if(!stored)return {state:'none',retryable:false,message:'No Studio deployment requested.'};
  const {keys,...d}=await stored.json();
  if(d.state==='success'&&d.verifiedAt)return d;
  const remember=async fields=>{
    // A late poll must not overwrite another operation, or invalidate a good result.
    Object.assign(d,fields);
    try{await bucket.put(latestKey,json(d),{onlyIf:{etagMatches:stored.etag}});}catch{}
  };
  if(!d.pr&&d.head&&d.branch){
    const found=(await github(env,'/pulls?head=enaz333:'+d.branch+'&state=all')).find(p=>p.head?.sha===d.head);
    if(found)Object.assign(d,{pr:found.number,url:found.html_url});
  }
  if(!d.pr)return {...d,state:'recovery',retryable:true,message:'Publishing preparation was interrupted or is still finishing. The snapshot is preserved. Recover it below and retry Publish if no request appears.'};
  const pr=await github(env,'/pulls/'+d.pr);
  const status=(state,message,retryable=false,url=d.url)=>({...d,state,message,retryable,url});
  const review=()=>status('review','Publishing needs review. Check the GitHub request and release details before proceeding.');
  if(pr.head?.sha&&pr.head.sha!==d.head)return review();
  if(!pr.merged){
    if(pr.state==='closed')return status('cancelled','The publishing request was closed without merging. Your saved snapshot is retained.',true);
    const {workflow_runs:runs}=await github(env,'/actions/workflows/validate.yml/runs?event=pull_request&head_sha='+d.head+'&per_page=1');
    const validation=runs?.[0];
    if(validation?.head_sha===d.head){
      if(validation.status!=='completed')return status('queued','Checking saved changes before publication.');
      if(validation.conclusion!=='success')return status('failure','Validation stopped before publication. No deployment was attempted. Your snapshot is saved. Retry Publish after the checks are fixed.',true);
    }
  }else d.sourceCommit=pr.merge_commit_sha;
  const automatic=await automaticRun(env,d);
  const verified=async run=>{
    if(run===automatic&&run.id)d.runId=run.id;
    const result=status('success','This version was published and verified.',false,run.html_url);
    if(d.sourceCommit)await remember({...result,verifiedAt:new Date().toISOString()});
    return result;
  };
  if(automatic){
    if(automatic.status!=='completed'){
      if(automatic.id&&d.runId!==automatic.id)await remember({runId:automatic.id});
      return status('queued',pr.merged?'Publishing your saved changes…':'Checking automatic publishing eligibility.',false,automatic.html_url);
    }
    if(automatic.conclusion==='success'&&pr.merged){
      const {jobs}=await github(env,'/actions/runs/'+automatic.id+'/jobs');
      if(jobs?.some(j=>j.name==='publish'&&j.conclusion==='success'))return verified(automatic);
    }
  }
  if(!pr.merged){
    const failed=automatic&&automatic.conclusion!=='success',overdue=expired(d.createdAt);
    // Legacy proposals lack a recorded base. Their runs may have aged out of Actions.
    if(pr.base?.sha&&(d.baseCommit||failed||overdue)){
      const parent=d.baseCommit??(await github(env,'/git/commits/'+d.head)).parents?.[0]?.sha;
      if(parent&&parent!==pr.base.sha)return status('failure','GitHub changed before publication. No deployment was attempted. Reload and retry the saved snapshot on the latest version.',true);
    }
    if(failed)return status('failure','Checks stopped before publication. No deployment was attempted. Your snapshot is saved. Retry Publish after the checks are fixed.',true);
    return automatic||overdue?review():status('queued','Checking saved changes for automatic publishing.');
  }
  // A manually approved release may have rescued a failed or skipped automatic release.
  if(d.sourceCommit){
    const {workflow_runs:runs=[]}=await github(env,'/actions/workflows/portfolio-release.yml/runs?head_sha='+d.sourceCommit+'&per_page=5');
    const run=runs.find(r=>r.head_sha===d.sourceCommit&&r.head_branch==='main'&&['push','workflow_dispatch'].includes(r.event));
    if(run){
      if(run.status!=='completed')return status('queued',run.status==='waiting'?'Waiting for production environment approval.':'Releasing your saved changes…',false,run.html_url);
      if(run.conclusion==='success'){
        const {jobs}=await github(env,'/actions/runs/'+run.id+'/jobs');
        return jobs?.some(j=>j.name==='publish'&&j.conclusion==='success')?verified(run):review();
      }
      return status(run.conclusion==='cancelled'?'cancelled':'failure','Release did not finish successfully. Check the GitHub release and rollback details.',false,run.html_url);
    }
  }
  if(automatic&&automatic.conclusion!=='success')return status('failure','Automatic release stopped. Review the release and rollback details before retrying.',false,automatic.html_url);
  return automatic||expired(pr.merged_at??d.createdAt)?review():status('queued','Merged. Waiting for the portfolio release workflow.');
}
async function requirePublishingIdle(env,reusableDraftId){
  const s=await deploymentStatus(env);
  if(reusableDraftId&&s.draftId===reusableDraftId)return s;
  if(s.state==='review')throw new Conflict(s.message);
  if(!['none','success','failure','cancelled','recovery'].includes(s.state))
    throw Object.assign(new Conflict('A publishing operation is already active. Your browser adjustments are preserved. Wait for it to finish before publishing again.'),{code:'busy'});
  return s;
}
async function publish(env,ctx,data){
  const files=edits(ctx,data);
  if(!Object.keys(files).length)return {state:'unchanged',message:'No website changes to publish.',editor:await state(canonicalContext(ctx),env)};
  preservePrivate(ctx,files);
  const unchanged=ctx.draft?.baseRevision===ctx.canonical.revision&&sameFiles(files,ctx.draft.files);
  const prior=await requirePublishingIdle(env,unchanged?ctx.draft.id:undefined);
  const saved=unchanged?draftContext(ctx.canonical,ctx.etag,ctx.draft,ctx.assertLease):await writeDraft(env,ctx,files);
  try{
    const deployment=await propose(env,saved,prior,data.attemptId);
    return {...deployment,editor:await state(saved,env)};
  }catch(error){
    error.snapshot={saved:true,revision:saved.revision,draftId:saved.draft.id,sourceCommit:saved.canonical.commit};
    try{error.snapshot.editor=await state(saved,env);}catch{}
    throw error;
  }
}
async function inlineImages(env,source,html) {
  const paths=new Map();html=html.replace(/__PORTFOLIO_ASSET_([a-zA-Z0-9+/=]+)__/g,(token,value)=>{paths.set(token,atob(value));return token;});
  assert([...paths.values()].reduce((n,p)=>n+(source.assets[p]?.size??0),0)<=16*1024*1024,'This page needs a multi-file export. Download the entire portfolio ZIP instead.');
  let total=0;for(const [token,path]of paths) {const response=await sourceAsset(env,source,path);const bytes=new Uint8Array(await response.arrayBuffer());total+=bytes.length;assert(total<=16*1024*1024,'This page needs a multi-file export. Download the entire portfolio ZIP instead.');let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));html=html.replaceAll(token,'data:'+response.headers.get('Content-Type')?.split(';')[0]+';base64,'+btoa(raw));}
  return html;
}
// Only previews and downloads may reuse a pinned snapshot. Mutations always
// pass through context(), the current main revision and the saved draft ETag.
async function previewSource(env,data,canonical) {
  let source=await pinnedSource(env,data.sourceCommit);
  const formatter='design-system/components/inline-text.mjs';
  if(!source.files[formatter]) {
    // Preserve the old tab's content while providing the newer formatter.
    const current=await loadSource(env);
    source={...source,files:{...source.files,[formatter]:current.files[formatter]}};
  } else if(data.sourceCommit&&!data.revision?.startsWith(source.revision+':')) {
    throw new Conflict('The preview revision does not match the loaded source.');
  }
  if(!canonical||!data.sourceCommit) {
    const ctx=await contextWithDraft(env,source,await env.PORTFOLIO_DATA.get(draftKey));
    // Never overlay a different saved draft on the browser's snapshot.
    if(!data.sourceCommit||data.revision===ctx.revision) {
      checkRevision(data,canonical?canonicalContext(ctx):ctx);
      if(!canonical)source=ctx.source;
    }
  }
  return previewAssets(env,source,data);
}
async function download(env,source,data) {
  const ctx={source:await withDeployedAssets(env,source)};
  const m=merge(ctx.source,data,true);
  if(data.scope==='project'||data.scope==='opening') {
    const c=m.projects.find(p=>p.slug===data.selected);assert(data.scope==='opening'||c,'Select a project to download.');
    const r=renderer(ctx.source,{offline:true,media:p=>'__PORTFOLIO_ASSET_'+btoa(p)+'__',links:p=>origin+p});
    if(data.scope==='opening')assert((ctx.source.assets['site/homepage/'+m.opening.video]?.size??Infinity)<=4*1024*1024,'For a video larger than 4 MiB, choose Entire portfolio to download a ZIP with local video playback.');
    const html=await inlineImages(env,ctx.source,data.scope==='opening'?r.home(m,{section:'opening',includeDrafts:true}):r.standalone(c));return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Disposition':`attachment; filename="${data.scope==='opening'?'opening':c.slug}-preview.html"`,'Cache-Control':'private, no-store'}});
  }
  assert(data.scope==='all','Choose a project or entire portfolio export.');
  const used=new Set(),r=renderer(ctx.source,{offline:true,media:p=>{used.add(p);return 'assets/'+p;},links:p=>p==='/'?'index.html':p.slice(1)+'.html'});
  const entries=[{name:'index.html',body:()=>r.home(m,{includeDrafts:true})}];
  // Render before constructing the asset inventory, including unsaved gallery changes.
  entries[0].body=(()=>{const html=r.home(m,{includeDrafts:true});return ()=>html;})();
  for(const c of m.projects.filter(c=>c.status!=='archived'&&!c.hidden)) {const html=r.standalone(c);entries.push({name:c.slug+'.html',body:()=>html});}
  for(const p of used)entries.push({name:'assets/'+p,body:async()=>{const response=await sourceAsset(env,ctx.source,p);return response.body;}});
  entries.push({name:'READ-ME.txt',body:()=>"Open index.html directly in a browser. This export includes the current unsaved editing state and does not publish or commit anything.\nThe Cicada map requires HTTP byte-range requests; its fallback links to the published map. No private media was made public by this download.\n"});
  return zipResponse(entries);
}
async function pdf(env,ctx,data) {
  checkRevision(data,ctx);assert(env.PORTFOLIO_BROWSER_TOKEN&&/^[a-f0-9]{32}$/.test(env.PORTFOLIO_ACCOUNT_ID??''),'Cloud PDF export is not configured. The print-ready HTML download remains available.');
  const m=model(ctx.source),c=m.projects.find(p=>p.slug===data.slug);assert(c?.pdf?.include,'This project is not included in PDF output.');
  const html=await inlineImages(env,ctx.source,renderer(ctx.source,{media:p=>'__PORTFOLIO_ASSET_'+btoa(p)+'__'}).print(c));
  const readyScript=`(async()=>{try{await document.fonts.ready;await Promise.all(Array.from(document.images).map(i=>i.decode()));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));if(!Array.from(document.querySelectorAll('.project-page')).every(p=>p.scrollWidth<=p.clientWidth+3&&p.scrollHeight<=p.clientHeight+3))throw Error('Print layout overflow');document.documentElement.dataset.portfolioPrintReady='true';}catch{document.documentElement.dataset.portfolioPrintError='true';}})();`;
  const response=await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.PORTFOLIO_ACCOUNT_ID}/browser-rendering/pdf?cacheTTL=0`,{method:'POST',redirect:'manual',headers:{Authorization:'Bearer '+env.PORTFOLIO_BROWSER_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({html,emulateMediaType:'print',viewport:{width:1056,height:816},pdfOptions:{preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false},addScriptTag:[{content:readyScript}],waitForSelector:{selector:'html[data-portfolio-print-ready="true"]',timeout:30000}})});
  assert(response.ok,`Cloud PDF generation failed (${response.status}). The previous PDF is preserved.`);
  const bytes=await response.arrayBuffer();assert(new TextDecoder().decode(bytes.slice(0,5))==='%PDF-','Cloud PDF service returned an invalid file.');
  const previous=await env.PORTFOLIO_DATA.get('pdf/latest/'+c.slug+'.pdf');
  if(previous)await env.PORTFOLIO_DATA.put('pdf/previous/'+c.slug+'.pdf',previous.body,{httpMetadata:{contentType:'application/pdf'}});
  await env.PORTFOLIO_DATA.put('pdf/latest/'+c.slug+'.pdf',bytes,{httpMetadata:{contentType:'application/pdf'}});
  await env.PORTFOLIO_DATA.put('pdf/state/'+c.slug+'.json',json({printHash:await printFingerprint(ctx.source,c),pdfHash:await digest(bytes),generatedAt:new Date().toISOString()}));await invalidateUsage(env);return state(ctx,env);
}
export function studioHandler(authenticate=verify) {
  return async (request,env,execution) => {
    const authEnv={ACCESS_TEAM_ORIGIN:env.PORTFOLIO_ACCESS_TEAM_ORIGIN,ACCESS_AUD:env.PORTFOLIO_ACCESS_AUD,STUDIO_OWNER_EMAIL:env.PORTFOLIO_OWNER_EMAIL,STUDIO_ORIGIN:origin};
    if(!await authenticate(request,authEnv))return reply({error:'Access denied.'},403);
    const path=new URL(request.url).pathname;
    if(!['GET','HEAD','POST'].includes(request.method))return reply({error:'Method not allowed.'},405);
    if(request.method==='POST'&&(request.headers.get('Origin')!==origin||request.headers.get('X-Portfolio-Studio')!=='1'))return reply({error:'Invalid request origin.'},403);
    const run=async(assertLease=()=>{})=>{
      if(['/studio','/studio/','/studio/exploration','/studio/exploration/'].includes(path)) {
        if(!['GET','HEAD'].includes(request.method))return reply({error:'Method not allowed.'},405);
        const asset=new URL(request.url);asset.pathname=path.startsWith('/studio/exploration')?'/__studio/exploration.html':'/__studio/index.html';const response=await env.ASSETS.fetch(new Request(asset,{method:request.method}));
        const headers=new Headers(response.headers);headers.set('Cache-Control','private, no-store');headers.set('X-Frame-Options','DENY');headers.set('Referrer-Policy','no-referrer');headers.set('X-Content-Type-Options','nosniff');headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; frame-src 'self' about:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");return new Response(response.body,{status:response.status,headers});
      }
      if(['/studio/video.mjs','/studio/alignment.mjs'].includes(path)&&['GET','HEAD'].includes(request.method)){const url=new URL(request.url);url.pathname='/__studio/'+path.split('/').pop();const r=await env.ASSETS.fetch(new Request(url,{method:request.method}));return new Response(r.body,{status:r.status,headers:{'Content-Type':'text/javascript','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});}
      assert(env.PORTFOLIO_DATA,'Private cloud storage is not configured.');
      if(!PDF_ENABLED&&(path.startsWith('/studio/pdf/')||['/studio/api/export','/studio/api/print'].includes(path)))return reply({error:'PDF functionality is paused.'},404);
      if(path==='/studio/api/deployment'&&request.method==='GET')return reply(await deploymentStatus(env));
      if(path==='/studio/api/history'&&request.method==='GET') {const cursor=new URL(request.url).searchParams.get('cursor')||undefined;
        const page=await env.PORTFOLIO_DATA.list({prefix:'drafts/history/',limit:100,cursor}),drafts=[];
        if(!cursor)for(const key of ['drafts/current.json','drafts/previous.json']){const o=await env.PORTFOLIO_DATA.get(key);if(o){const d=await o.json();drafts.push({id:d.id,savedAt:d.savedAt});}}
        for(const o of page.objects){const id=o.key.split('/').at(-1).replace('.json','');if(!drafts.some(d=>d.id===id))drafts.push({id,savedAt:o.uploaded});}return reply({drafts,more:page.truncated,nextCursor:page.truncated?page.cursor:null});}
      if(/^\/studio\/recovery\/[a-f0-9-]{36}\.json$/.test(path)&&request.method==='GET') {const id=path.split('/').at(-1).replace('.json','');for(const key of ['drafts/current.json','drafts/previous.json','drafts/history/'+id+'.json']){const object=await env.PORTFOLIO_DATA.get(key);if(object){const d=await object.json();if(d.id===id)return new Response(json(d),{headers:{'Content-Type':'application/json','Content-Disposition':'attachment; filename="saved-portfolio-draft.json"','Cache-Control':'private, no-store'}});}}return reply({error:'Draft not found.'},404);}
      if(path.startsWith('/studio/pdf/')&&['GET','HEAD'].includes(request.method)) {const slug=path.slice('/studio/pdf/'.length);assert(validSlug(slug),'Invalid project.');return rangedObject(request,env.PORTFOLIO_DATA,'pdf/latest/'+slug+'.pdf','application/pdf',true);}
      if(path==='/studio/api/storage'&&request.method==='GET')return reply(await storagePlan(env,{fresh:new URL(request.url).searchParams.get('refresh')==='1'}));
      // Authentication has already succeeded. Media needs only the approved
      // asset, never the draft, project model or complete upload inventory.
      if(path.startsWith('/studio/media/')&&['GET','HEAD'].includes(request.method)) {
        const relative=decodeURIComponent(path.slice('/studio/media/'.length));
        const commit=new URL(request.url).searchParams.get('commit');
        const source=await pinnedSource(env,commit,true);
        const a=Object.hasOwn(source.assets,relative)?source.assets[relative]:await uploadedAsset(env.PORTFOLIO_DATA,relative);
        if(!a)return reply({error:'Unknown approved media.'},404);
        if(a.key)return rangedObject(request,env.PORTFOLIO_DATA,a.key,a.type,true);
        const asset=await sourceAsset(env,await withDeployedAssets(env,source),relative,request.headers.has('Range')?{Range:request.headers.get('Range')}:undefined);
        const response=seekableVideo(request,asset,a.size);
        const headers=new Headers(response.headers);headers.set('Cache-Control','private, no-store');
        return new Response(request.method==='HEAD'?null:response.body,{status:response.status,headers});
      }
      if(request.method==='POST'&&['/studio/api/preview','/studio/api/download'].includes(path)) {
        const data=await readJSON(request);
        const source=await previewSource(env,data,request.headers.get('X-Portfolio-Canonical')==='1');
        if(path==='/studio/api/download')return download(env,source,data);
        const m=merge(source,data,true);
        const r=renderer(source,{studio:true,media:p=>'/studio/media/'+p+'?commit='+source.commit,links:p=>origin+p});
        assert(!data.selected||m.projects.some(p=>p.slug===data.selected),'Unknown selected project.');
        return reply({html:r.home(m,{section:['opening','projects','full'].includes(data.section)?data.section:'full',selected:data.selected,includeDrafts:true})});
      }
      let ctx=await context(env);
      ctx.assertLease=assertLease;
      if(request.headers.get('X-Portfolio-Canonical')==='1'||path==='/studio/api/state'&&new URL(request.url).searchParams.get('canonical')==='1')ctx=canonicalContext(ctx);
      if(path==='/studio/api/state'&&request.method==='GET')return reply(await state(ctx,env));
      if(/^\/studio\/view\/[a-z0-9-]+$/.test(path)&&request.method==='GET') {
        const c=model(ctx.source).projects.find(p=>p.slug===path.split('/').at(-1));assert(c,'Unknown project.');
        return new Response(renderer(ctx.source,{media:p=>'/studio/media/'+p+'?commit='+ctx.source.commit,links:p=>p==='/'?'/studio/':'/studio/view'+p}).standalone(c),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Frame-Options':'SAMEORIGIN'}});
      }
      if(request.method!=='POST')return reply({error:'Not found.'},404);
      if(path==='/studio/api/import-video'){const bytes=await readBytes(request,MAX_VIDEO_BYTES);assertLease();return reply(await videoImport(env,ctx,request,bytes));}
      if(path==='/studio/api/import'&&request.headers.get('Content-Type')?.startsWith('multipart/form-data')) {
        const reader=request.body.getReader();let size=0;
        const limited=new ReadableStream({async pull(c){const r=await reader.read();if(r.done){c.close();return;}size+=r.value.length;if(size>32*1024*1024){await reader.cancel();c.error(Error('Upload exceeds 32 MB.'));return;}c.enqueue(r.value);},cancel:()=>reader.cancel()});
        const form=await new Response(limited,{headers:{'Content-Type':request.headers.get('Content-Type')}}).formData();
        assertLease();checkRevision({revision:form.get('revision')},ctx);const original=form.get('original'),web=form.get('web');
        assert(original instanceof Blob&&original.size<=20*1024*1024&&web instanceof Blob&&web.size<=10*1024*1024,'Use an original under 20 MB and a JPEG derivative under 10 MB.');
        return reply(await imageImport(env,ctx,{slug:form.get('slug'),original:new Uint8Array(await original.arrayBuffer()),web:new Uint8Array(await web.arrayBuffer())}));
      }
      const data=await readJSON(request);assertLease();
      if(path==='/studio/api/storage/cleanup'){checkRevision(data,ctx);return reply(await cleanupStorage(env,{plan:data.plan,approveInitial:data.approveInitial===true,assertLease}));}
      if(path==='/studio/api/reconcile')return reply(await reconcile(env,ctx,data));
      if(path==='/studio/api/canonical') {if(data.revision!==ctx.revision)throw new Conflict('Reload before loading GitHub.');return reply(await state(await writeDraft(env,ctx,{}),env));}
      checkRevision(data,ctx);
      if(path==='/studio/api/publish')return reply(await publish(env,ctx,data));
      if(path==='/studio/api/save') {const files=preservePrivate(ctx,edits(ctx,data));
        if((!ctx.rawDraft||ctx.rawDraft.baseRevision===ctx.canonical.revision)&&sameFiles(files,ctx.rawDraft?.files??{}))
          return reply(await state(draftContext(ctx.canonical,ctx.etag,ctx.rawDraft,ctx.assertLease),env));
        return reply(await state(await writeDraft(env,ctx,files),env));}
      if(path==='/studio/api/import-video-poster')return reply(await videoPoster(env,ctx,data));
      if(path==='/studio/api/import')return reply(await imageImport(env,ctx,data));
      if(path==='/studio/api/deploy')return reply(await propose(env,ctx));
      if(path==='/studio/api/export')return reply(await pdf(env,ctx,data));
      if(path==='/studio/api/print') {const m=merge(ctx.source,data,true),c=m.projects.find(c=>c.slug===data.selected);assert(c?.pdf?.include,'Select a PDF project.');const html=await inlineImages(env,ctx.source,renderer(ctx.source,{media:p=>'__PORTFOLIO_ASSET_'+btoa(p)+'__'}).print(c));return new Response(html,{headers:{'Content-Type':'text/html','Content-Disposition':`attachment; filename="${c.slug}-print.html"`,'Cache-Control':'private, no-store'}});}
      if(path==='/studio/api/new') {
        assert(validSlug(data.slug)&&!Object.values(registry).some(p=>p.short_path==='/'+data.slug)&&!model(ctx.source).projects.some(c=>c.slug===data.slug),'Use a new, unreserved lowercase hyphenated slug.');
        const m=model(ctx.source),c=JSON.parse(ctx.source.files['templates/new-project/project.json']);Object.assign(c,{slug:data.slug,route:'/'+data.slug,title:data.slug.replaceAll('-',' '),status:'draft'});m.projects.push(c);m.site.projectOrder.push(data.slug);
        const files={...(ctx.canonicalEditing?{}:ctx.draft?.files),...changedFiles(m,ctx.canonical),[`projects/${data.slug}/content/editorial.html`]:ctx.source.files['templates/new-project/editorial.html'],[`projects/${data.slug}/content/blocks.json`]:ctx.source.files['templates/new-project/blocks.json']};
        return reply(await state(await writeDraft(env,ctx,preservePrivate(ctx,files)),env));
      }
      return reply({error:'Not found.'},404);
    };
    try {
      const mutation=path==='/studio/api/storage'||request.method==='POST'&&!['/studio/api/preview','/studio/api/download','/studio/api/print'].includes(path);
      const operation=mutation?withStorageLock(env,run):run();
      if(path==='/studio/api/publish')execution?.waitUntil(operation.then(()=>{},()=>{}));
      const response=await operation;
      if(['/studio/api/save','/studio/api/export','/studio/api/canonical','/studio/api/reconcile'].includes(path)&&response.ok)
        execution?.waitUntil(retentionMaintenance(env).catch(()=>{}));
      return response;
    }catch(error) {
      const status=error.status??(error.retryable||/^R2 (get|head|list|put|delete) failed/i.test(error.message)&&!/checksum/i.test(error.message)?503:400);
      const code=error.code??(status===409?'conflict':status>=500||status===429?'temporary':'validation');
      return reply({error:error.message??'The request could not be completed.',code,retryable:code==='busy'||code==='temporary'||!!error.snapshot,...error.snapshot},status);
    }
  };
}
export default studioHandler();
