import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,normalize} from '../sites/personal/src/portfolio/exploration/state.mjs';

const catalog={photography:3,cicadas:2,tedx:0};
test('the invitation stays attainable for the visible portfolio',()=>{
  assert.equal(normalize({goal:99,photoLimit:1},catalog).goal,5);
  assert.equal(normalize({reveal:8,goal:1},catalog).reveal,3);
  assert.equal(normalize({reveal:8,goal:1},catalog).goal,3);
  assert.equal(normalize({hint:'   ',requestURL:'javascript:void(0)'},catalog).hint,defaults.hint);
  assert.equal(normalize({},catalog).requestURL,'https://forms.gle/GocvcowesVVEQqfH6');
  assert.equal(normalize({requestURL:''},catalog).requestURL,'');
  assert.equal(normalize({requestURL:'http://example.com'},catalog).requestURL,'');
  assert.equal(normalize({requestURL:'https://example.com/invitation'},catalog).requestURL,'https://example.com/invitation');
});
test('project and photo discoveries use stable identities and survive a new page',async()=>{
  const saved=new Map();
  globalThis.window={localStorage:{get length(){return saved.size},key:i=>[...saved.keys()][i],getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)}};
  globalThis.location=new URL('http://127.0.0.1:8891/');
  try {
    const state=await import('../sites/personal/src/portfolio/exploration/state.mjs?first');
    const config=normalize({photoLimit:1,goal:3},catalog);
    state.record(catalog,'photography','/photo.jpg');
    state.record(catalog,'photography','http://127.0.0.1:8891/photo.jpg#same');
    state.record(catalog,'photography','/another.jpg');
    assert.deepEqual(state.progress(catalog,config),{projects:1,points:2,revealed:false,unlocked:false});
    const next=await import('../sites/personal/src/portfolio/exploration/state.mjs?next');
    assert.equal(next.record(catalog,'photography','/photo.jpg'),false);
    assert.equal(next.record(catalog,'missing'),false);
    next.record(catalog,'tedx');
    assert.deepEqual(next.progress(catalog,config),{projects:2,points:3,revealed:true,unlocked:true});
    next.resetProgress();
    assert.deepEqual(next.progress(catalog,config),{projects:0,points:0,revealed:false,unlocked:false});
  } finally {delete globalThis.window;delete globalThis.location;}
});
