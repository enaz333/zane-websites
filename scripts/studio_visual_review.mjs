// Inspect canonical JSON only. Use a checkout of the verified live revision for release review.
import {readdir,readFile} from 'node:fs/promises';
import {visualReviewQueue} from '../sites/personal/src/portfolio/lib/alignment.mjs';
const root=new URL('../sites/personal/src/portfolio/',import.meta.url);
const json=async path=>JSON.parse(await readFile(new URL(path,root),'utf8'));
const folders=await readdir(new URL('projects/',root),{withFileTypes:true});
const projects=await Promise.all(folders.filter(f=>f.isDirectory()).map(f=>json('projects/'+f.name+'/project.json')));
console.log(JSON.stringify(visualReviewQueue({projects,opening:await json('site/homepage/opening.json')}),null,2));
