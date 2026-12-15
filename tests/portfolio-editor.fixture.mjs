// Exercise editing operations on stable selections while loadLocal still validates
// the complete canonical source. Only this in-memory copy receives fixture data.
import {loadLocal} from '../scripts/build_portfolio.mjs';
import {gallerySettings,json,model} from '../sites/personal/src/portfolio/lib/model.mjs';

export async function editorSource(){
 const source=await loadLocal(),m=model(source);
 const first='neighbors-of-the-past';
 m.site.projectOrder=[first,...m.site.projectOrder.filter(slug=>slug!==first)];
 source.files['site/site-config.json']=json(m.site);
 for(const p of m.projects){
  if(![first,'cicadas','social-impact-buildfest','photography'].includes(p.slug))continue;
  const paths=p.slug==='photography'
   ? ['photography/p01-large.webp','photography/p10-large.webp','photography/p20-large.webp']
   : ['website-1.jpg','website-2.jpg'];
  p.gallery=paths.map(path=>({src:'assets/web/'+path,alt:'Fixture photograph',fit:'cover'}));
  delete p.photography;
  p.photography=gallerySettings(p);
  delete p.photoPlacements;
  delete p.elementLayout;
  delete p.editorialEdits;
  p.status='ready';p.hidden=false;p.description='Fixture project description';
  delete p.highlightsEnabled;
  p.highlights=['One','Two','Three'].map(title=>({title,text:'Fixture highlight'}));
  p.chapters?.forEach(ch=>delete ch.visible);
  source.files[`projects/${p.slug}/project.json`]=json(p);
 }
 return source;
}
