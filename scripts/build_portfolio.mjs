import {readFile,readdir,mkdir,writeFile,copyFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {calendarPage} from '../sites/personal/src/yearboard/build.mjs';
import {fileURLToPath} from 'node:url';
import {sourceTextPath,sourceAssetPath,digest,publicMediaURL,validateCloudMedia} from '../sites/personal/src/portfolio/lib/source.mjs';
import {renderWebsite,explorationCatalog} from '../sites/personal/src/portfolio/lib/render.mjs';
import {model,validateModel,json} from '../sites/personal/src/portfolio/lib/model.mjs';
export const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const portfolioRoot=path.join(root,'sites/personal/src/portfolio');
export async function loadLocal() {
  const files={},assets={},exploration={};const entries=[];
  // These browser assets ship with the build and do not enter Studio's editable cloud snapshots.
  const buildTextPath=p=>sourceTextPath(p)||/^exploration\/[a-z-]+\.(?:css|mjs|html)$/.test(p);
  async function walk(dir) {for(const p of await readdir(dir,{withFileTypes:true})) {if(p.isSymbolicLink())throw Error('Symlink in portfolio source.');const full=path.join(dir,p.name),rel=path.relative(portfolioRoot,full).split(path.sep).join('/');if(p.isDirectory())await walk(full);else if(buildTextPath(rel)||sourceAssetPath(rel)){const bytes=await readFile(full);entries.push([rel,await digest(bytes)]);if(rel.startsWith('exploration/'))exploration[p.name]=bytes.toString('utf8');else if(sourceTextPath(rel))files[rel]=bytes.toString('utf8');else assets[rel]={path:rel,size:bytes.length,sha256:await digest(bytes),url:'/'+rel.replace(/^projects\//,'').replace(/^site\/homepage\//,'shared/homepage/')};}}}
  await walk(portfolioRoot);const media=JSON.parse(files['media.json']);for(const [p,a]of Object.entries(media)){validateCloudMedia(p,a);assets[p]={...a,url:publicMediaURL(a)};}
  const source={files,assets,exploration,revision:await digest(JSON.stringify(entries.sort())),commit:'local'};validateModel(model(source),source);return source;
}
export async function build(output=path.join(root,'sites/personal/public'),revision=process.env.PORTFOLIO_BUILD_SHA??process.env.GITHUB_SHA??'local') {
  const source=await loadLocal(),pages=renderWebsite(source);await mkdir(output,{recursive:true});
  for(const project of model(source).projects)if(!pages[project.slug+'/index.html'])
    await rm(path.join(output,project.slug,'index.html'),{force:true});
  for(const [p,html] of Object.entries(pages)){const dest=path.join(output,p);await mkdir(path.dirname(dest),{recursive:true});await writeFile(dest,html);}
  const utility=(title,message)=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} · Zane Giordano</title><style>body{margin:0;padding:10vw 6vw;background:#F7FAF9;color:#12363A;font:18px/1.6 Arial,Helvetica,sans-serif}main{max-width:42rem;margin:auto}a{color:inherit}</style></head><body><main><h1>${title}</h1><p>${message}</p><a href="/">Back to portfolio</a></main></body></html>`;
  await writeFile(path.join(output,'404.html'),utility('Page not found.','That address does not have a page.'));
  await mkdir(path.join(output,'thanks'),{recursive:true});await writeFile(path.join(output,'thanks/index.html'),utility('Updates are paused.','Project update signups are currently unavailable.'));
  for(const [p,a]of Object.entries(source.assets))if(!a.key){const dest=path.join(output,a.url);await mkdir(path.dirname(dest),{recursive:true});await copyFile(path.join(portfolioRoot,p),dest);}
  const editor=await readFile(path.join(portfolioRoot,'studio-hub/index.html'),'utf8');await mkdir(path.join(output,'__studio'),{recursive:true});await writeFile(path.join(output,'__studio/index.html'),editor);
  for(const name of ['video.mjs','alignment.mjs'])await copyFile(path.join(portfolioRoot,'lib',name),path.join(output,'__studio',name));
  for(const view of ['owner','guest']){
    await writeFile(path.join(output,'__studio','calendar-'+view+'.html'),await calendarPage(view));
  }
  const publicFeature=path.join(output,'_exploration');
  await mkdir(publicFeature,{recursive:true});
  for (const file of Object.keys(source.exploration).filter(p=>/\.(mjs|css)$/.test(p))) {
    await writeFile(path.join(publicFeature,file),source.exploration[file]);
  }
  const withCatalog=file=>source.exploration[file].replace('</head>',explorationCatalog(model(source))+'</head>');
  await mkdir(path.join(output,'secret-page'),{recursive:true});
  await writeFile(path.join(output,'secret-page/index.html'),withCatalog('invitation.html'));
  await writeFile(path.join(output,'__studio/exploration.html'),withCatalog('studio.html'));
  const manifest=Object.fromEntries(Object.values(source.assets).filter(a=>a.key).map(a=>[publicMediaURL(a),a]));await writeFile(path.join(root,'sites/personal/src/portfolio-media.json'),json(manifest));
  // Static Assets may omit Content-Length inside the Worker. Use the actual build
  // size for the one walkthrough that opts in to byte-range playback.
  const film=source.assets['projects/agentic-studio/assets/web/walkthrough.mp4'];
  const videoSizes=film && !film.key ? {[film.url]:film.size} : {};
  await writeFile(path.join(root,'sites/personal/src/portfolio-video-sizes.json'),json(videoSizes));
  await writeFile(path.join(output,'portfolio-version.json'),json({commit:revision,sourceRevision:source.revision}));
  console.log(`Built ${Object.keys(pages).length} portfolio pages from canonical source (${source.revision.slice(0,12)}). No deployment performed.`);
}
if(process.argv[1]===fileURLToPath(import.meta.url)){const i=process.argv.indexOf('--out');await build(i<0?undefined:path.resolve(process.argv[i+1]));}
