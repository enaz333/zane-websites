import {attachNavigation} from './navigation.mjs';
import {invitationHref, settings, progress, record, onChange} from './state.mjs';

const catalog = JSON.parse(document.getElementById('exploration-catalog').textContent);
const banner = document.querySelector('.name-banner');
const standalone = document.querySelector('main.project[data-project]')?.dataset.project;
const status = banner.querySelector('.name-status'), meter=status.querySelector('.meter'), bar=meter.querySelector('progress');
const hint = meter.querySelector('.hint'), reward = status.querySelector('a'), announcer=banner.querySelector('[role=status]');
let config, score, lastUnlocked;
reward.href=invitationHref();
function paintProgress() {
  config = settings(catalog); score = progress(catalog, config);
  meter.hidden = !score.revealed || score.unlocked;
  reward.hidden = !score.unlocked;
  hint.textContent = config.hint; reward.textContent = config.unlock;
  bar.max = config.goal; bar.value = score.points;
  bar.setAttribute('aria-valuetext', score.points+' of '+config.goal+' discoveries');
  if (lastUnlocked === false && score.unlocked) announcer.textContent=config.unlock;
  lastUnlocked=score.unlocked;
  status.hidden=!score.revealed;
}
// Strip the short-link marker even if analytics is blocked. Refreshing or
// copying the homepage URL must not attribute a second visit to this link.
const fromPortfolioLink = location.pathname === '/' && location.hash === '#via=portfolio';
if (fromPortfolioLink) history.replaceState(history.state, '', location.pathname + location.search);
let sharedProject;
const landing = new URL(location.href);
if (landing.pathname === '/' && landing.searchParams.get('via') === 'project') {
  const slug = landing.hash.slice(1);
  if (Object.hasOwn(catalog, slug)) sharedProject = slug;
  landing.searchParams.delete('via');
  history.replaceState(history.state, '', landing);
}
// Load independently so a missing analytics module never breaks navigation.
const analytics = import('./analytics.mjs')
  .then(module => module.startAnalytics(catalog, standalone, fromPortfolioLink, sharedProject))
  .catch(() => null);
function visit(project, photo) {
  if (!record(catalog, project, photo)) return;
  const wasLocked = !score.unlocked;
  paintProgress();
  if (wasLocked && score.unlocked) analytics.then(onUnlock => onUnlock?.());
}
paintProgress();
onChange(paintProgress);
document.addEventListener('portfolio:explore', e => visit(e.detail?.project,e.detail?.photo));
if (standalone) visit(standalone);
attachNavigation({getEmail:() => config.contactEmail, previewOnly:false});
