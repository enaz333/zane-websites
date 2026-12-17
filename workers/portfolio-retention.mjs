import {digest,github,loadSource} from '../sites/personal/src/portfolio/lib/source.mjs';
const DAY=86400000, leaseKey='storage/lease.json', policyKey='storage/policy.json', ledgerKey='storage/deployments.json';
const read=async(b,k)=>{const o=await b.get(k);return o?o.json():null;};
const write=(b,k,v,options={})=>b.put(k,JSON.stringify(v),{httpMetadata:{contentType:'application/json'},...options});
export async function withStorageLock(env,run) {
 const b=env.PORTFOLIO_DATA,o=await b.get(leaseKey),old=o?await o.json():null,now=Date.now(),token=crypto.randomUUID();
 const busy={status:409,code:'busy'};
 if(old?.until>now)throw Object.assign(Error('Storage is busy saving or publishing. Try again in a moment.'),busy);
 const lock=await write(b,leaseKey,{token,until:now+300000},{onlyIf:o?{etagMatches:o.etag}:{etagDoesNotMatch:'*'}});
 if(!lock)throw Object.assign(Error('Another operation started. Try again.'),busy);
 const assertLease=()=>{if(Date.now()>=now+290000)throw Object.assign(Error('Storage operation timed out. Retry safely.'),busy);};
 try{return await run(assertLease);}finally{
  // A failed release cannot undo the operation. The existing lease expires on its own.
  await write(b,leaseKey,{token,until:0},{onlyIf:{etagMatches:lock.etag}}).catch(()=>{});
 }
}
export function mediaReferences(files,assets) {
 const text=JSON.stringify(Object.fromEntries(Object.entries(files).filter(([p])=>p!=='media.json')));
 return Object.entries(assets).filter(([p,a])=>a.key&&(a.key.startsWith('published/')||text.includes(p.replace(/^projects\/[^/]+\//,'').replace(/^site\/homepage\//,''))));
}
export async function inventory(bucket) {
 const all=[];let cursor;do{const p=await bucket.list({limit:500,cursor,include:['customMetadata']});all.push(...p.objects);if(all.length>20000||p.truncated&&!p.cursor)throw Error('Storage inventory is incomplete or too large. No cleanup was performed.');cursor=p.truncated?p.cursor:undefined;}while(cursor);return all;
}
// Only successful release jobs AFTER their live verification may advance recovery.
export async function syncDeployments(env) {
 const b=env.PORTFOLIO_DATA,stored=await read(b,ledgerKey)??{current:null,previous:null};
 if(!env.ASSETS||env.PORTFOLIO_FIXTURE_SOURCE)return stored;
 const version=await env.ASSETS.fetch(new Request('https://zanegiordano.com/portfolio-version.json'));
 if(!version.ok)throw Error('The live deployment revision is unavailable. Cleanup is paused.');
 const {commit}=await version.json();if(!/^[a-f0-9]{40}$/.test(commit))throw Error('The live revision is invalid. Cleanup is paused.');
 if(stored.current?.commit===commit)return stored;
 const runs=await github(env,'/actions/runs?head_sha='+commit+'&status=completed&per_page=50');
 let verified=runs.workflow_runs?.some(r=>r.path==='.github/workflows/portfolio-release.yml'&&r.conclusion==='success'&&['push','workflow_dispatch'].includes(r.event)&&r.head_branch==='main');
 if(!verified){const d=await read(b,'deployments/latest.json');if(d?.pr){
  const pr=await github(env,'/pulls/'+d.pr);
  if(pr.merged&&pr.merge_commit_sha===commit&&pr.head?.sha===d.head){
   const run=d.runId?await github(env,'/actions/runs/'+d.runId):(await github(env,'/actions/workflows/studio-auto-publish.yml/runs?per_page=100')).workflow_runs?.find(r=>r.display_title==='Studio publish '+d.head);
   if(run?.display_title==='Studio publish '+d.head&&run.conclusion==='success'){
    const jobs=await github(env,'/actions/runs/'+run.id+'/jobs');
    verified=jobs.jobs?.some(j=>j.name==='publish'&&j.conclusion==='success');
   }
  }
 }}
 if(!verified)throw Error('The deployment has not completed live verification. Cleanup is paused.');
 const source=await loadSource(env,commit),keys=Object.values(JSON.parse(source.files['media.json']??'{}')).map(a=>a.key);
 const next={current:{commit,keys,verifiedAt:new Date().toISOString()},previous:stored.current};
 await write(b,ledgerKey,next);return next;
}
const category=k=>k.startsWith('draft-video/')?'videos':k.endsWith('.pmtiles')?'maps':k.startsWith('draft-media/')||k.startsWith('draft-posters/')||k.startsWith('private/originals/')?'images':k.startsWith('pdf/')?'PDFs':k.startsWith('drafts/')?'drafts':'backups';
async function recoverLegacySlots(b,objects) {
 if(!objects.some(o=>o.key==='drafts/previous.json')){
  const current=await read(b,'drafts/current.json'),previous=objects.filter(o=>o.key.startsWith('drafts/history/')&&!o.key.endsWith('/'+current?.id+'.json')).sort((a,b)=>new Date(b.uploaded)-new Date(a.uploaded))[0];
  if(previous){const o=await b.get(previous.key);await b.put('drafts/previous.json',o.body,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json'}});}
 }
 const slugs=new Set(objects.filter(o=>o.key.startsWith('pdf/latest/')).map(o=>o.key.split('/')[2].replace('.pdf','')));
 for(const slug of slugs)if(!objects.some(o=>o.key==='pdf/previous/'+slug+'.pdf')){
  const history=objects.filter(o=>new RegExp('^pdf/history/'+slug+'/[a-f0-9-]{36}\\.pdf$').test(o.key)).sort((a,b)=>new Date(b.uploaded)-new Date(a.uploaded));
  const key=history[1]?.key??(objects.some(o=>o.key===`pdf/history/${slug}/${slug}.pdf`)?`pdf/history/${slug}/${slug}.pdf`:null);
  if(key){const o=await b.get(key);await b.put('pdf/previous/'+slug+'.pdf',o.body,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/pdf'}});}
 }
}
export async function storagePlan(env,{fresh=false,now=Date.now()}={}) {
 const b=env.PORTFOLIO_DATA;
 if(!fresh){const cached=await read(b,'storage/usage.json');if(cached&&now-cached.measuredAt<600000)return cached;}
 let objects=await inventory(b);await recoverLegacySlots(b,objects);objects=await inventory(b);
 const protectedKeys=new Set(['drafts/current.json','drafts/previous.json']),blocked=[],policy=await read(b,policyKey);
 let ledger;try{ledger=await syncDeployments(env);}catch(e){blocked.push(e.message);ledger=await read(b,ledgerKey);}
 if(!ledger?.current||!ledger?.previous)blocked.push('Media cleanup waits for two successfully verified deployments.');
 for(const d of [ledger?.current,ledger?.previous])for(const k of d?.keys??[])protectedKeys.add(k);
 const commits=new Set([ledger?.current?.commit,ledger?.previous?.commit].filter(Boolean));
 // An open PR or an unverified main change may still need any upload. Fail closed.
 if(!env.PORTFOLIO_FIXTURE_SOURCE){try{
  const prs=await github(env,'/pulls?state=open&per_page=1');if(prs.length)blocked.push('An open portfolio or repository PR may reference uploaded media.');
  const main=await loadSource(env);commits.add(main.commit);
  if(ledger?.current){const live=await loadSource(env,ledger.current.commit);if(JSON.stringify(main.files)!==JSON.stringify(live.files))blocked.push('Main contains portfolio changes that are not yet verified live.');}
  const d=await read(b,'deployments/latest.json');
  if(d&&!d.pr)blocked.push('An interrupted publication needs review before media cleanup.');
  if(d?.pr){const pr=await github(env,'/pulls/'+d.pr);let pending=pr.state==='open';if(pr.merged&&pr.merge_commit_sha!==ledger?.current?.commit){if(!ledger?.current)pending=true;else {const comparison=await github(env,'/compare/'+pr.merge_commit_sha+'...'+ledger.current.commit);pending=!['ahead','identical'].includes(comparison.status);}}if(pending)blocked.push('A publishing operation is pending live verification.');}
 }catch{blocked.push('GitHub publishing references could not be verified.');}}
 const draftObjects=objects.filter(o=>o.key==='drafts/current.json'||o.key==='drafts/previous.json'||o.key.startsWith('drafts/history/')&&now-new Date(o.uploaded).getTime()<DAY);
 for(const o of draftObjects){const d=await read(b,o.key);if(!d?.files)throw Error('A recovery draft could not be read. No assets will be deleted.');if(d.baseCommit)commits.add(d.baseCommit);
  // Include the canonical base: draft files only store changed files.
  const source=await loadSource(env,d.baseCommit),files={...source.files,...d.files},assets={...source.assets};
  for(const x of objects)if(x.customMetadata?.path)assets[x.customMetadata.path]={key:x.key};
  for(const [,a]of mediaReferences(files,assets))protectedKeys.add(a.key);
 }
 for(const o of objects)if(o.key.startsWith('deployments/operations/')&&now-new Date(o.uploaded).getTime()<DAY){const op=await read(b,o.key);
 for(const k of op?.keys??[])protectedKeys.add(k);
  // All open PRs are checked above. Old closed operations are covered by the two-deployment ledger.
 }
 for(const o of objects)if(protectedKeys.has(o.key)&&o.customMetadata?.originalKey)protectedKeys.add(o.customMetadata.originalKey);
 for(const c of commits)protectedKeys.add('source-cache/'+c+'.json');
 const candidates=[],breakdown={images:0,videos:0,maps:0,PDFs:0,drafts:0,backups:0};let total=0;
 for(const o of objects){total+=o.size;breakdown[category(o.key)]+=o.size;
  if(protectedKeys.has(o.key)||now-new Date(o.uploaded).getTime()<DAY)continue;
  let reason;
  if(/^drafts\/history\//.test(o.key))reason='Redundant draft snapshot';
  else if(/^pdf\/history\/[^/]+\/[a-f0-9-]{36}\.pdf$/.test(o.key))reason='Older generated PDF';
  else if(/^source-cache\/[a-f0-9]{40}\.json$/.test(o.key))reason='Unused source cache';
  else if(/^deployments\/operations\//.test(o.key)&&!blocked.length)reason='Completed publishing record';
  else if(/^draft-(media|video|posters)\//.test(o.key)&&!blocked.length)reason='Unreferenced uploaded media';
  else if(o.key.startsWith('private/originals/')&&o.customMetadata?.managed==='true'&&!blocked.length)reason='Unreferenced original upload';
  if(reason)candidates.push({key:o.key,size:o.size,etag:o.etag,reason});
 }
 // Legacy originals without association and the migration archive are deliberately retained.
 const report={measuredAt:now,total,allowance:10_000_000_000,percentage:total/(10_000_000_000)*100,breakdown,reclaimable:candidates.reduce((n,o)=>n+o.size,0),candidates,blocked:[...new Set(blocked)],enabled:policy?.enabled===true,legacyOriginals:objects.filter(o=>o.key.startsWith('private/originals/')&&o.customMetadata?.managed!=='true').length};
 report.plan=await digest(JSON.stringify({candidates,protected:[...protectedKeys].sort(),blocked:report.blocked,ledger}));
 await write(b,'storage/usage.json',report);return report;
}
export async function cleanupStorage(env,{plan,approveInitial=false,automatic=false,assertLease=()=>{}}={}) {
 const b=env.PORTFOLIO_DATA,policy=await read(b,policyKey);
 if(!policy?.enabled&&!approveInitial){if(automatic)return {deleted:0,bytes:0,disabled:true};throw Error('Review and approve the initial deletion list before enabling cleanup.');}
 const report=await storagePlan(env,{fresh:true});
 if(!automatic&&plan!==report.plan)throw Object.assign(Error('Storage references changed. Refresh and review the new deletion list.'),{status:409});
 let deleted=0,bytes=0;
 // Fresh plan + exclusive lease + immutable keys. Recheck each object's ETag before deletion.
 for(const item of report.candidates.slice(0,100)){assertLease();const current=await b.head(item.key);if(!current||current.etag!==item.etag)continue;assertLease();await b.delete(item.key);deleted++;bytes+=item.size;}
 if(approveInitial&&!policy?.enabled)await write(b,policyKey,{enabled:true,approvedAt:new Date().toISOString(),graceHours:24});
 await write(b,'storage/last-cleanup.json',{deleted,bytes,remaining:Math.max(0,report.candidates.length-100),completedAt:new Date().toISOString()});
 await b.delete('storage/usage.json');return {deleted,bytes,remaining:Math.max(0,report.candidates.length-100)};
}
export async function retentionMaintenance(env) {
 if(!env.PORTFOLIO_DATA||env.PORTFOLIO_STUDIO_ENABLED!=='true')return;
 return withStorageLock(env,async assertLease=>{
  const last=await read(env.PORTFOLIO_DATA,'storage/last-cleanup.json');if(last&&Date.now()-Date.parse(last.completedAt)<600000)return;
  // Recording verified deployments is safe while initial deletions remain disabled.
  try{await syncDeployments(env);}catch{return;}
  return cleanupStorage(env,{automatic:true,assertLease});
 });
}
