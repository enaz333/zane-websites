import {progress, settings, onChange} from './state.mjs';
const catalog=JSON.parse(document.querySelector('#exploration-catalog').textContent);
const studioPreview=new URLSearchParams(location.search).get('preview')==='studio';
function render() {
  const config=settings(catalog), show=studioPreview || location.hash==='#invited' || progress(catalog,config).unlocked;
  document.querySelector('#locked').hidden=show;
  document.querySelector('#invitation').hidden=!show;
  for (const [id,key] of [['club-copy','clubCopy'],['note-copy','noteCopy'],['code','code']]) document.getElementById(id).textContent=config[key];
  const button=document.querySelector('#request-placeholder'), link=document.querySelector('#request-link');
  button.hidden=!!config.requestURL; link.hidden=!config.requestURL;
  if (config.requestURL) link.href=config.requestURL; else link.removeAttribute('href');
}
document.querySelector('#request-placeholder').onclick=()=>document.querySelector('#form-info').showModal();
render(); onChange(render);
