import {readdir,readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {loadLocal,portfolioRoot,root} from './build_portfolio.mjs';
import {model,validateModel} from '../sites/personal/src/portfolio/lib/model.mjs';
import {renderWebsite,renderer} from '../sites/personal/src/portfolio/lib/render.mjs';
import {PDF_ENABLED} from '../sites/personal/src/portfolio/lib/features.mjs';
const source=await loadLocal(),m=validateModel(model(source),source),pages=renderWebsite(source);let checks=0;
const registry=JSON.parse(await readFile(path.join(root,'projects.json'),'utf8'));
for(const c of m.projects)if(Object.values(registry).some(p=>p.short_path===c.route))throw Error('Portfolio project conflicts with an application reservation: '+c.slug);
for(const [p,html]of Object.entries(pages)) {
  if(html.includes('assets/originals')||html.includes('source-notes.md')||html.includes('X-Portfolio-Studio')||html.includes('Local portfolio workspace'))throw Error('Private authoring material in output: '+p);
  for(const match of html.matchAll(/\b(?:src|poster)="([^"]+)"/g)) {const u=match[1];if(u.startsWith('data:'))continue;if(u.startsWith('/portfolio-media/'))continue;if(u==='/_exploration/banner.mjs' && await readFile(path.join(root,'sites/personal/public',u),'utf8')===source.exploration['banner.mjs']){checks++;continue;}if(!Object.values(source.assets).some(a=>a.url===u))throw Error(`Unknown output asset ${p}: ${u}`);checks++;}
}
async function scan(dir) {for(const item of await readdir(dir,{withFileTypes:true})) {const p=path.join(dir,item.name),rel=path.relative(portfolioRoot,p);if(item.isSymbolicLink())throw Error('Source symlink: '+rel);if(/(^|\/)(originals|\.studio-history|private|previews)(\/|$)|source-notes\.md|project-notes\.md|\.env|\.pem$|\.key$/.test(rel))throw Error('Private material in public source: '+rel);if(item.isDirectory())await scan(p);else {if((await stat(p)).size>25*1024*1024)throw Error('Large media must use private object storage: '+rel);if(/\.(json|html|css|js|mjs|md)$/.test(p)){const text=await readFile(p,'utf8');if(/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}/.test(text))throw Error('Possible credential in '+rel);}checks++;}}}
await scan(portfolioRoot);
const map=JSON.parse(source.files['media.json'])['projects/cicadas/assets/web/tree-map/chicago-naip.pmtiles'];
if(map.size!==37455625||map.sha256!=='9f96c4f79909a9009e2e6c827f1efcb02533e2f612d92ef5e4d32618a22470d7')throw Error('Unexpected Cicada archive identity.');
const cicada=structuredClone(m.projects.find(c=>c.slug==='cicadas'));
for(const chapter of cicada.chapters)if(chapter.id!=='gallery')chapter.visible=true;
const offline=renderer(source,{offline:true}).standalone(cicada);
if(offline.includes('type="module"')||!offline.includes('byte-range'))throw Error('Local HTML map fallback is missing.');
if(PDF_ENABLED)for(const c of m.projects)if(c.pdf.include&&renderer(source).print(c).includes('<cicada-tree-map'))throw Error('Interactive map leaked into print.');
console.log(`${checks} portfolio source and output checks passed; ${Object.keys(pages).length} pages; originals and private notes excluded.`);
