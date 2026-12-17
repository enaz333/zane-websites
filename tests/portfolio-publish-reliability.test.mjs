import test from 'node:test';
import assert from 'node:assert/strict';
import {studioHandler} from '../workers/portfolio-studio.mjs';
import {editorSource} from './portfolio-editor.fixture.mjs';
import {MemoryBucket} from './portfolio-bucket.fixture.mjs';

const handler=studioHandler(async()=>true),origin='https://zanegiordano.com';
const A='a'.repeat(40),B='b'.repeat(40),C='c'.repeat(40);
const latest='deployments/latest.json',current='drafts/current.json';
const base=await editorSource();
base.commit=A;
function fixture(){
  return {PORTFOLIO_DATA:new MemoryBucket(),PORTFOLIO_FIXTURE_SOURCE:structuredClone(base),
    PORTFOLIO_FIXTURE_HISTORY:{[A]:base},PORTFOLIO_GITHUB_TOKEN:'synthetic'};
}
async function api(env,path,data,{canonical=true,status=200}={}) {
  const headers={'X-Portfolio-Canonical':canonical?'1':'0',Origin:origin,'X-Portfolio-Studio':'1','Content-Type':'application/json'};
  const req=new Request(origin+'/studio/api/'+path,{headers,...(data&&{method:'POST',body:JSON.stringify(data)})});
  const res=await handler(req,env),body=await res.json();
  assert.equal(res.status,status,body.error);
  return body;
}
const record=async(env,key)=>(await env.PORTFOLIO_DATA.get(key))?.json();
function github(t,dispatch){
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const path=url.split('/zane-websites/').pop();
    const reply=await dispatch(path,options.body&&JSON.parse(options.body));
    assert.notEqual(reply,undefined,'Unexpected GitHub request to '+path);
    return reply instanceof Response?reply:Response.json(reply);
  });
}
function mockProposal(path) {
  if(path.startsWith('git/commits/'))return {tree:{sha:'tree'}};
  if(path==='git/trees')return {sha:'tree'};
  if(path==='git/commits')return {sha:C};
  if(path==='git/refs')return {};
  if(path==='pulls')return {number:7,html_url:'https://github.com/enaz333/zane-websites/pull/7'};
}

test('moving main after preparation blocks a stale PR and preserves the exact saved editor for retry',async t=>{
  const env=fixture(),edit=await api(env,'state'),parents=[];
  edit.opening.title+=' saved once';
  let proposals=0;
  github(t,(path,body)=>{
    if(path==='git/commits'){parents.push(body.parents);env.PORTFOLIO_FIXTURE_SOURCE.commit=B;}
    if(path==='pulls')proposals++;
    if(path.startsWith('pulls?head='))return [];
    return mockProposal(path);
  });
  const moved=await api(env,'publish',edit,{status:409});
  assert.equal(proposals,0);
  assert.equal(moved.code,'conflict');
  assert.equal(moved.saved,true);
  assert.equal(moved.editor.revision,moved.revision);
  assert.equal(moved.editor.opening.title,edit.opening.title);
  const attemptId=crypto.randomUUID();
  const result=await api(env,'publish',{...moved.editor,attemptId},{canonical:false});
  assert.equal(result.attemptId,attemptId);
  assert.equal((await record(env,latest)).attemptId,attemptId);
  assert.deepEqual(parents,[[A],[B]]);
  assert.equal(proposals,1);
  assert.equal(result.draftId,moved.draftId);
  assert.equal(result.state,'queued');
});

test('legacy stale PR reports an actionable failure before retry',async t=>{
  const env=fixture();
  await env.PORTFOLIO_DATA.put(latest,JSON.stringify({id:'legacy',pr:170,head:C,runId:987}));
  github(t,path=>{
    if(path==='actions/runs/987')return new Response(null,{status:404});
    if(path==='pulls/170')return {state:'open',merged:false,base:{sha:B},head:{sha:C}};
    if(path.startsWith('actions/workflows/validate.yml'))return {workflow_runs:[{head_sha:C,status:'completed',conclusion:'success'}]};
    if(path.startsWith('actions/workflows/studio-auto-publish.yml'))return {workflow_runs:[{display_title:'Studio publish '+C,status:'completed',conclusion:'failure'}]};
    if(path==='git/commits/'+C)return {parents:[{sha:A}]};
  });
  const status=await api(env,'deployment');
  assert.equal(status.id,'legacy');
  assert.equal(status.retryable,true);
  assert.match(status.message,/GitHub changed/);
});

test('a verified run remains historical after newer unrelated edits and polling stops hitting GitHub',async t=>{
  const env=fixture(),edit=await api(env,'state');
  edit.opening.title+=' release';
  let requests=0;
  github(t,path=>{
    requests++;
    if(path==='pulls/7')return {merged:true,merge_commit_sha:B,head:{sha:C}};
    if(path.includes('studio-auto-publish.yml'))return {workflow_runs:[{id:43,display_title:'Studio publish '+C,status:'completed',conclusion:'success'}]};
    if(path==='actions/runs/43/jobs')return {jobs:[{name:'publish',conclusion:'success'}]};
    return mockProposal(path);
  });
  const publication=await api(env,'publish',edit);
  const first=await api(env,'deployment'),last=requests;
  assert.equal(first.id,publication.id);
  assert.equal(first.state,'success');
  assert.equal(first.sourceCommit,B);
  env.PORTFOLIO_FIXTURE_SOURCE.revision='subsequent';
  assert.equal((await api(env,'state')).recovery,null);
  assert.equal((await api(env,'deployment')).sourceCommit,B);
  assert.equal(requests,last);
  assert.equal((await record(env,current)).id,publication.draftId);
});

test('an old poll cannot overwrite a newer operation and a skipped release never counts as published',async t=>{
  const env=fixture(),bucket=env.PORTFOLIO_DATA;
  const operation={id:'first',head:C,pr:7};
  await bucket.put(latest,JSON.stringify(operation));
  let skipped=true;
  github(t,async path=>{
    if(path==='pulls/7')return {merged:true,merge_commit_sha:B,head:{sha:C}};
    if(path.includes('studio-auto-publish.yml'))return {workflow_runs:[{id:43,display_title:'Studio publish '+C,status:'completed',conclusion:'success'}]};
    if(path.includes('portfolio-release.yml'))return {workflow_runs:[]};
    if(path==='actions/runs/43/jobs'){
      if(!skipped)await bucket.put(latest,JSON.stringify({...operation,id:'second'}));
      return {jobs:[{name:'publish',conclusion:skipped?'skipped':'success'}]};
    }
  });
  assert.equal((await api(env,'deployment')).state,'review');
  skipped=false;
  assert.equal((await api(env,'deployment')).state,'success');
  assert.equal((await record(env,latest)).id,'second');
});

test('private projects survive a canonical edit and a later three-way recovery without entering its proposal',async t=>{
  const env=fixture(),initial=await api(env,'state');
  const draft=await api(env,'new',{revision:initial.revision,slug:'private-fixture'});
  const only=await api(env,'publish',draft,{canonical:false});
  assert.equal(only.state,'recovery');
  assert.equal(await record(env,latest),undefined);
  const edit=await api(env,'state');
  edit.opening.title+=' public';
  let tree;
  github(t,(path,body)=>{
    if(path==='git/trees')tree=body.tree;
    return mockProposal(path);
  });
  const publication=await api(env,'publish',edit);
  assert.equal(publication.hasPrivateChanges,true);
  assert.doesNotMatch(JSON.stringify(tree),/private-fixture/);
  assert.equal(publication.editor.projects.at(-1).slug,'private-fixture');
  env.PORTFOLIO_FIXTURE_SOURCE.commit=B;
  env.PORTFOLIO_FIXTURE_SOURCE.revision='subsequent';
  const fresh=await api(env,'state');
  const restored=await api(env,'reconcile',{revision:fresh.revision});
  assert.equal(restored.projects.at(-1).slug,'private-fixture');
  assert((await record(env,current)).files['projects/private-fixture/content/editorial.html']);
});

test('explicitly making a ready project private removes it publicly while retaining the private copy',async t=>{
  const env=fixture(),edit=await api(env,'state');
  const project=edit.projects[0];
  project.status='draft';project.description='Unpublished revision';
  let tree;
  github(t,(path,body)=>{
    if(path==='git/trees')tree=body.tree;
    return mockProposal(path);
  });
  const saved=await api(env,'publish',edit);
  const path='projects/'+project.slug+'/project.json';
  assert.equal(JSON.parse(tree.find(f=>f.path.endsWith(path)).content).status,'archived');
  assert.doesNotMatch(JSON.stringify(tree),/Unpublished revision/);
  assert.equal(saved.editor.projects[0].description,project.description);
  assert.equal(saved.hasPrivateChanges,true);
});

test('busy and validation errors are distinct, and advisory cache errors never hide a durable save',async t=>{
  const env=fixture(),edit=await api(env,'state'),bucket=env.PORTFOLIO_DATA;
  await bucket.put('storage/lease.json',JSON.stringify({until:Date.now()+30000}));
  assert.equal((await api(env,'save',edit,{status:409})).code,'busy');
  await bucket.delete('storage/lease.json');
  assert.equal((await api(env,'save',{...edit,projects:[]},{status:400})).code,'validation');
  assert.equal(await record(env,current),undefined);
  t.mock.method(bucket,'delete',async()=>{throw Error('Cache unavailable');});
  edit.opening.title+=' still saved';
  const saved=await api(env,'save',edit);
  assert.equal((await record(env,current)).id,saved.recovery.id);
  const repeated=await api(env,'save',saved);
  assert.equal(repeated.revision,saved.revision);
  assert.equal(await record(env,'drafts/previous.json'),undefined);
});

test('recovery of a mixed release keeps private material alongside later canonical copy',async t=>{
  const env=fixture(),edit=await api(env,'state');
  edit.projects[0].status='draft';
  edit.projects[0].description='Private revision';
  edit.opening.title+=' first';
  let proposed;
  github(t,(path,body)=>{
    if(path==='git/trees')proposed=body.tree;
    if(path==='pulls/7')return {merged:true,merge_commit_sha:B,head:{sha:C}};
    if(path.includes('studio-auto-publish.yml'))return {workflow_runs:[{id:89,display_title:'Studio publish '+C,status:'completed',conclusion:'success'}]};
    if(path==='actions/runs/89/jobs')return {jobs:[{name:'publish',conclusion:'success'}]};
    return mockProposal(path);
  });
  await api(env,'publish',edit);
  const release=structuredClone(base);
  release.commit=B;
  release.revision='released';
  for(const {path,content} of proposed)release.files[path.split('/portfolio/')[1]]=content;
  env.PORTFOLIO_FIXTURE_HISTORY[B]=release;
  assert.equal((await api(env,'deployment')).state,'success');
  const next=env.PORTFOLIO_FIXTURE_SOURCE=structuredClone(release);
  next.revision='later';next.commit='f'.repeat(40);
  const path='site/homepage/opening.json';
  next.files[path]=JSON.stringify({...edit.opening,title:'Later canonical title'});
  const fresh=await api(env,'state');
  const recovered=await api(env,'reconcile',{revision:fresh.revision});
  assert.equal(recovered.opening.title,'Later canonical title');
  assert.equal(recovered.projects[0].description,'Private revision');
  assert.equal(recovered.projects[0].status,'draft');
});

test('a dropped connection reports the saved revision and interrupted exact operation',async t=>{
  const env=fixture(),edit=await api(env,'state');
  edit.opening.title+=' lost response';
  github(t,path=>{
    if(path==='pulls')throw new TypeError('Connection reset');
    if(path.startsWith('pulls?head='))return [];
    return mockProposal(path);
  });
  const interrupted=await api(env,'publish',edit,{status:503});
  assert.equal(interrupted.saved,true);
  assert.equal(interrupted.code,'temporary');
  assert.equal(interrupted.retryable,true);
  const recovery=await api(env,'deployment');
  assert.equal(recovery.state,'recovery');
  assert.equal(recovery.draftId,interrupted.draftId);
  assert.equal(recovery.head,C);
});

test('a lease expiring during the GitHub read prevents every subsequent Git mutation',async t=>{
  const env=fixture(),edit=await api(env,'state');
  edit.opening.title+=' retained';
  const now=Date.now();
  let elapsed=0,mutations=0;
  t.mock.method(Date,'now',()=>now+elapsed);
  github(t,(path,body)=>{
    if(path.startsWith('git/commits/'))elapsed+=300000;
    if(body)mutations++;
    return mockProposal(path);
  });
  const stopped=await api(env,'publish',edit,{status:409});
  assert.equal(stopped.code,'busy');
  assert.equal(stopped.saved,true);
  assert.equal(mutations,0);
  assert.equal((await record(env,current)).id,stopped.draftId);
});
