import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../sites/personal/src/portfolio/studio-hub/index.html',import.meta.url),'utf8');
const helper=html.slice(html.indexOf('function scrollOpeningPreview('),html.indexOf('let pendingPreview='));

test('opening navigation scrolls only the preview window',()=>{
  const calls=[];
  const target={getBoundingClientRect:()=>({top:350}),scrollIntoView:()=>assert.fail('Must not scroll editor ancestors')};
  const frame={contentWindow:{scrollY:120,scrollTo:options=>calls.push([options.top,options.behavior])},contentDocument:{querySelector:selector=>{calls.push(selector);return target}}};
  const context={$:selector=>{assert.equal(selector,'#preview');return frame},window:{scrollTo:()=>assert.fail('Must not scroll editor window')}};
  runInNewContext(helper+"\nscrollOpeningPreview('philosophy');scrollOpeningPreview('intro');",context);
  assert.deepEqual(calls,['.opening-philosophy',[470,'instant'],'.opening-screen',[470,'instant']]);
  frame.contentDocument=null;
  assert.doesNotThrow(()=>runInNewContext(helper+"\nscrollOpeningPreview('philosophy');",context));
});

test('opening preview refresh and controls use iframe-only scrolling',()=>{
  assert.equal((html.match(/scrollOpeningPreview\('philosophy',next\)/g)||[]).length,1);
  assert.match(html,/scrollOpeningPreview\(openingView\)/);assert.match(html,/frame.contentWindow.scrollTo\(\{top:scroll,behavior:'instant'\}\)/);
  assert.doesNotMatch(html,/\.scrollIntoView\s*\(/);
});
