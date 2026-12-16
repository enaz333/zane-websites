import {attachContact} from './contact.mjs';
import {settings, saveSettings, progress, resetProgress, onChange, normalize} from './state.mjs';
const catalog=JSON.parse(document.querySelector('#exploration-catalog').textContent);
const form=document.querySelector('#settings'), message=document.querySelector('#message');
let sample='exploring';
const draft=()=>Object.fromEntries(new FormData(form));
attachContact(document.querySelector('#sample-contact'),()=>normalize(draft(),catalog).contactEmail,{previewOnly:true});
const current=settings(catalog);
for (const [key,value] of Object.entries(current)) form.elements[key].value=value;
function preview() {
  const data=normalize(draft(),catalog);
  const max=Object.values(catalog).reduce((n,photos)=>n+1+Math.min(data.photoLimit,photos),0);
  form.elements.reveal.max=Object.keys(catalog).length;
  form.elements.goal.min=data.reveal; form.elements.goal.max=max;
  const status=document.querySelector('#sample-status'), bar=status.querySelector('progress');
  status.hidden=sample==='first'; bar.hidden=sample!=='exploring'; bar.max=data.goal; bar.value=Math.max(1,Math.round(data.goal*.45));
  status.querySelector('small').textContent=sample==='unlocked'?data.unlock+' ↗':data.hint;
}
function updatePoints() {
  const config=settings(catalog), score=progress(catalog,config);
  document.querySelector('#points').textContent=score.projects+' projects · '+score.points+' / '+config.goal+' points'+(score.unlocked?' · Secret page unlocked':'');
}
for (const button of document.querySelectorAll('[data-state]')) button.onclick=()=>{
  sample=button.dataset.state;
  for (const item of document.querySelectorAll('[data-state]')) item.setAttribute('aria-pressed',String(item===button));
  preview();
};
form.oninput=()=>{form.elements.requestURL.setCustomValidity('');form.elements.contactEmail.setCustomValidity('');message.textContent='';preview();};
form.onsubmit=e=>{
  e.preventDefault();
  const raw=draft(), safe=normalize(raw,catalog);
  if (raw.contactEmail.trim()&&!safe.contactEmail) {form.elements.contactEmail.setCustomValidity('Enter a valid public email address.');form.reportValidity();return;}
  if (raw.requestURL.trim()&&!safe.requestURL) {form.elements.requestURL.setCustomValidity('Enter an HTTPS address without credentials.');form.reportValidity();return;}
  for (const key of ['hint','unlock','clubCopy','noteCopy','code']) if (!raw[key].trim()) {form.elements[key].focus();message.textContent='Enter text before applying these settings.';return;}
  const saved=saveSettings(safe,catalog);
  updatePoints();message.textContent=saved?'Applied. Open portfolio previews update automatically.':'This browser blocks local storage. Allow site storage to save these settings across pages.';
};
const confirmReset=document.querySelector('#confirm-reset');
document.querySelector('#restart').onclick=()=>confirmReset.showModal();
confirmReset.onclose=()=>{if(confirmReset.returnValue==='restart'){resetProgress();updatePoints();message.textContent='Discovery progress cleared.';}confirmReset.returnValue='';};
preview();updatePoints();onChange(updatePoints);
