import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const html=readFileSync(new URL('../sites/personal/src/portfolio/studio-hub/index.html',import.meta.url),'utf8');
const selectionSource=html.slice(html.indexOf('const alignmentKey='),html.indexOf('function renderAlignmentControls('));
const code=selectionSource.slice(0,selectionSource.indexOf('function movementUnits('))+selectionSource.slice(selectionSource.indexOf('function alignmentSession('));
const ranges={x:[-2048,2048],y:[-48,48],scale:[85,115]};
function element(parent=null,width=400){const e={parentElement:{getBoundingClientRect:()=>({width})},classList:{remove(){}},closest:()=>null,contains:n=>n===e||n.parent===e,parent};return e;}
function target(id,el,start){return {id,slug:'synthetic',element:el,tune:{},read:()=>({...start}),ranges:()=>structuredClone(ranges)};}
function execute(targets,body){return runInNewContext(code+'\n'+body,{previewSelections:targets,previewSelection:targets.at(-1),preserveStudioScroll:cb=>cb(),renderAlignmentControls:()=>{},structuredClone,movementUnits:()=>({x:1,y:1})})}
test('group movement retains individual offsets, parent widths and relative scales',()=>{
 const a=target('a',element(null,400),{x:1,y:-8,scale:95}),b=target('b',element(null,800),{x:-1,y:11,scale:105});
 const values=execute([a,b],`const session=alignmentSession();JSON.stringify(session.items.map(item=>sessionValues(session,item,{x:24,y:-2,scale:104})))`);
 const [first,second]=JSON.parse(values);assert.deepEqual(first,{x:24,y:-2,scale:104});assert.equal(second.x,22);assert.equal(second.y,17);assert(Math.abs(second.scale-105*104/95)<.001);
 const limits=JSON.parse(execute([a,b],'JSON.stringify(alignmentSession().ranges)'));assert(limits.scale[1]<105);assert(limits.y[1]===29);
});
test('Shift-selection replaces nested ancestors and toggles peers without double offsets',()=>{
 const parent=element(),child=element(parent),peer=element();const a=target('parent',parent,{x:0,y:0,scale:100}),b=target('child',child,{x:0,y:0,scale:100}),c=target('peer',peer,{x:0,y:0,scale:100});
 const context={previewSelections:[a],previewSelection:a,next:b,peer:c,preserveStudioScroll:cb=>cb(),renderAlignmentControls:()=>{}};
 runInNewContext(code+"\nselectAlignment(next,true);selectAlignment(peer,true)",context);assert.deepEqual(context.previewSelections.map(t=>t.id),['child','peer']);
 runInNewContext("selectAlignment(next,true)",context);assert.equal(context.previewSelections.length,1);assert.equal(context.previewSelections[0].id,'peer');
});

test('metadata label and text move through their existing parent line exactly once',()=>{
 const line=element(),label=element(line),text=element(line),a=target('label',label,{x:0,y:0,scale:100}),b=target('text',text,{x:0,y:0,scale:100}),group=target('line',line,{x:2,y:7,scale:102});
 line.querySelector=s=>s==='.meta-label'?label:text;line._studioAlign=group;label.closest=text.closest=()=>line;
 assert.equal(execute([a,b],"effectiveAlignmentTargets().length"),1);assert.equal(execute([a,b],"effectiveAlignmentTargets()[0].id"),'line');
 const result=JSON.parse(execute([a,b],"const s=alignmentSession();JSON.stringify(sessionValues(s,s.items[0],{x:8,y:12,scale:103}))"));assert.equal(result.x,8);assert.equal(result.y,12);assert.equal(result.scale,103);
});
