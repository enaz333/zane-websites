import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';

test('release CLI build records the merged release SHA rather than workflow_run SHA',async()=>{
 const out=await mkdtemp(path.join(tmpdir(),'portfolio-merged-revision-'));
 try {
  execFileSync(process.execPath,['scripts/build_portfolio.mjs','--out',out],{env:{...process.env,GITHUB_SHA:'a'.repeat(40),PORTFOLIO_BUILD_SHA:'b'.repeat(40)},stdio:'pipe'});
  const version=JSON.parse(await readFile(path.join(out,'portfolio-version.json'),'utf8'));
  assert.equal(version.commit,'b'.repeat(40));
  assert.match(await readFile(path.join(out,'index.html'),'utf8'),/portfolio-card/);
  const guard="import sys;from pathlib import Path;sys.path.insert(0,'scripts');from check_portfolio_live import built_release;built_release(sys.argv[2],Path(sys.argv[1]))";
  execFileSync('python3',['-c',guard,out,'b'.repeat(40)],{stdio:'pipe'});
  assert.throws(()=>execFileSync('python3',['-c',guard,out,'a'.repeat(40)],{stdio:'pipe'}),/Built portfolio revision/);
 }finally{await rm(out,{recursive:true,force:true});}
});
