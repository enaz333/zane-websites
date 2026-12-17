// Runs only from trusted main in workflow_run. Never executes PR code or downloads artifacts.
import {isDeepStrictEqual as equal} from 'node:util';
import {fileURLToPath} from 'node:url';
import {appendFileSync} from 'node:fs';
import {editable,model,validateModel} from '../sites/personal/src/portfolio/lib/model.mjs';
import {loadSource,prefix,validateCloudMedia} from '../sites/personal/src/portfolio/lib/source.mjs';

const only=(before,after,keys)=>{
  for(const key of new Set([...Object.keys(before),...Object.keys(after)]))
    if(!keys.includes(key)&&!equal(before[key],after[key]))throw Error('Engineering field changed: '+key);
};
export function eligible(before,after,paths) {
  if(!paths.length||paths.length>30)throw Error('Unexpected change count.');
  for(const p of paths) {
    const rel=p.startsWith(prefix)?p.slice(prefix.length):'';
    if(!/^(site\/site-config\.json|site\/homepage\/opening\.json|media\.json|projects\/[a-z0-9-]+\/project\.json)$/.test(rel))throw Error('Manual review required: '+p);
    if(!before.files[rel]||!after.files[rel])throw Error('New or deleted source requires manual review.');
  }
  const a=model(before),b=validateModel(model(after),after);
  only(a.site,b.site,['projectOrder','expandedContentGap']);
  only(a.opening,b.opening,['title','paragraphs','credentials','philosophy','tuning','bioPosition','video','poster','elementLayout']);
  only(a.opening.philosophy,b.opening.philosophy,['title','intro','bridge','alt','photo','steps']);
  if(a.projects.length!==b.projects.length)throw Error('New projects require review.');
  for(const p of b.projects) {
    const old=a.projects.find(x=>x.slug===p.slug);if(!old)throw Error('Unknown project.');
    only(old,p,editable);
  }
  const oldMedia=JSON.parse(before.files['media.json']),newMedia=JSON.parse(after.files['media.json']);
  const referenced=p=>Object.entries(after.files).some(([file,text])=>file!=='media.json'&&text.includes(p.replace(/^projects\/[^/]+\//,'').replace(/^site\/homepage\//,'')));
  const selected=p=>{
    if(p==='site/homepage/'+b.opening.video||p==='site/homepage/'+b.opening.poster)return true;
    const c=b.projects.find(c=>p.startsWith('projects/'+c.slug+'/'));
    const rel=c&&p.slice(('projects/'+c.slug+'/').length);
    return c?.status==='ready'&&(c.gallery.some(i=>i.src===rel||i.mobileSrc===rel)||Object.values(c.photoPlacements??{}).some(v=>v.src===rel||v.mobileSrc===rel)||Object.values(c.editorialEdits??{}).some(v=>v.image?.src===rel));
  };
  for(const [p,a]of Object.entries(oldMedia)) {
    if(newMedia[p]&&!equal(a,newMedia[p]))throw Error('Existing cloud media changed.');
    // Pruning is limited to generated uploads and must never remove a selected reference.
    if(!newMedia[p]&&(!/^draft-(media|video|posters)\//.test(a.key)||referenced(p)))throw Error('Required cloud media removed.');
  }
  for(const [p,a]of Object.entries(newMedia))if(!oldMedia[p]) {
    validateCloudMedia(p,a);
    if(!selected(p))throw Error('Unselected upload cannot be published.');
    if(p.startsWith('projects/')&&(a.type!=='image/jpeg'||a.size>10*1024*1024))throw Error('Only bounded uploaded JPEG derivatives are eligible for projects.');
    if(p.startsWith('site/')&&p!=='site/homepage/'+b.opening.video&&p!=='site/homepage/'+b.opening.poster)throw Error('Only selected opening media is eligible.');
  }
  return true;
}

// Ignore files that do not enter the personal Worker bundle or build. Everything
// else must be constrained Studio JSON, including cumulative changes since live.
export function contentSinceLive(paths) {
  return paths.filter(p=>{
    // Agent learning cursor is documentation metadata, never a build/runtime input.
    // Exempt only this exact path in the cumulative check; Studio PR eligibility is unchanged.
    if(p==='docs/portfolio-creative/learning-state.json')return false;
    if(/^(?:AGENTS\.md|SECURITY\.md|README\.md|PORTFOLIO-WORKFLOW\.md|docs\/[^\n]+\.md|tests\/[^\n]+|scripts\/studio_auto_publish\.mjs)$/.test(p))return false;
    const rel=p.startsWith(prefix)?p.slice(prefix.length):'';
    if(!/^(site\/site-config\.json|site\/homepage\/opening\.json|media\.json|projects\/[a-z0-9-]+\/project\.json)$/.test(rel))throw Error('Unreleased engineering change requires production approval: '+p);
    return true;
  });
}

// Snapshots are immutable by commit. Both comparisons still run when live and
// main match, since their file lists come from independent GitHub endpoints.
export async function validateChanges({base,head,paths,live,sinceLive},readSource) {
  const cumulative=contentSinceLive(sinceLive);
  const [before,candidate]=await Promise.all([readSource(base),readSource(head)]);
  eligible(before,candidate,paths);
  if(cumulative.length)eligible(live===base?before:await readSource(live),candidate,cumulative);
}

async function main() {
  const repository='enaz333/zane-websites',token=process.env.GH_TOKEN;
  async function api(path,method='GET',body) {
    const r=await fetch('https://api.github.com/repos/'+repository+path,{method,redirect:'error',signal:AbortSignal.timeout(30000),headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
    if(!r.ok)throw Error('GitHub '+method+' '+path+' failed: '+r.status);
    return r.status===204?null:r.json();
  }
  const run=await api('/actions/runs/'+process.env.VALIDATE_RUN_ID);
  const workflow=await api('/actions/workflows/validate.yml');
  if(run.workflow_id!==workflow.id||run.event!=='pull_request'||run.conclusion!=='success')throw Error('A successful trusted Validate PR run is required.');
  const prs=await api('/commits/'+run.head_sha+'/pulls');
  const pr=prs.find(p=>p.state==='open'&&p.head.sha===run.head_sha&&p.base.ref==='main');
  if(!pr)return console.log('No current open PR; nothing to publish.');
  if(pr.user.login!=='enaz333'||pr.head.repo.full_name!==repository||!/^codex\/portfolio-[a-f0-9-]{36}$/.test(pr.head.ref))return console.log('Ordinary PR retains manual release.');
  const commits=await api('/pulls/'+pr.number+'/commits?per_page=100');
  if(commits.length!==1||commits[0].sha!==pr.head.sha||!/^Update portfolio from saved Studio draft [a-f0-9-]{36}$/.test(commits[0].commit.message))throw Error('Not a single Studio publishing commit.');
  const base=(await api('/git/ref/heads/main')).object.sha;
  if(commits[0].parents.length!==1||commits[0].parents[0].sha!==base)throw Error('Main changed. Reload Studio and publish the latest draft.');
  const files=await api('/pulls/'+pr.number+'/files?per_page=100');
  if(files.length===100||files.some(f=>f.status!=='modified'))throw Error('New, deleted or renamed files need manual review.');
  const env={PORTFOLIO_GITHUB_TOKEN:token};
  const liveResponse=await fetch('https://zanegiordano.com/portfolio-version.json',{redirect:'error',signal:AbortSignal.timeout(15000),headers:{'User-Agent':'zane-websites-smoke/1.0 (+https://github.com/enaz333/zane-websites)','Cache-Control':'no-cache'}});
  if(!liveResponse.ok)throw Error('The current production revision could not be verified.');
  const live=await liveResponse.json();
  if(!/^[a-f0-9]{40}$/.test(live.commit))throw Error('Invalid production revision.');
  const sinceLive=await api('/compare/'+live.commit+'...'+pr.head.sha);
  if(sinceLive.status!=='ahead'||sinceLive.total_commits>100||!Array.isArray(sinceLive.files)||sinceLive.files.length>=300)throw Error('Production comparison requires manual review.');
  await validateChanges({
    base,head:pr.head.sha,paths:files.map(f=>f.filename),
    live:live.commit,sinceLive:sinceLive.files.map(f=>f.filename)
  },sha=>loadSource(env,sha));
  const checks=await api('/commits/'+pr.head.sha+'/check-runs?per_page=100');
  if(!checks.check_runs.some(c=>c.name==='Validate Workers'&&c.app.slug==='github-actions'&&c.conclusion==='success'))throw Error('Required CI has not passed for this exact head.');
  if((await api('/git/ref/heads/main')).object.sha!==base)throw Error('Main changed before merge. Reload Studio and publish the latest draft.');
  const merged=await api('/pulls/'+pr.number+'/merge','PUT',{sha:pr.head.sha,merge_method:'merge',commit_title:'Publish validated Studio content (#'+pr.number+')'});
  if(!merged.merged)throw Error('GitHub did not merge the publishing request.');
  const mergedCommit=await api('/git/commits/'+merged.sha);
  if(mergedCommit.parents?.[0]?.sha!==base)throw Error('Main changed during merge. The merged change requires manual release review.');
  appendFileSync(process.env.GITHUB_OUTPUT,'sha='+merged.sha+'\n');
  console.log('Validated Studio content merged; portfolio-only release follows.');
}
if(process.argv[1]===fileURLToPath(import.meta.url))await main();
