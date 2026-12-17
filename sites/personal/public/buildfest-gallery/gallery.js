import {projects, events, projectMedia, projectSections, sortProjects} from './projects.js';

const $ = selector => document.querySelector(selector);
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`;
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const external = (text, href) => `<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${escape(text)} ${icon('diagonal')}</a>`;
const path = name => '/buildfest-gallery/media/' + name + '.webp';
const yearOf = p => events[p.event].date.slice(0, 4);
const schoolOf = p => events[p.event].school;
const meta = p => `<span class="meta">${yearOf(p)}<span aria-hidden="true">·</span>${schoolOf(p)}</span>`;
const catalog = [...projects].sort(sortProjects);
const results = $('#results'), search = $('#search'), year = $('#year'), school = $('#school');
const details = $('#details'), enlarged = $('#enlarged');
let visible = catalog;

function picture(item, p, lazy = false) {
  if (item.kind === 'title') {
    return `<div class="type-cover" role="img" aria-label="Gallery title card for ${escape(p.title)}">
      <svg viewBox="0 0 500 270" aria-hidden="true" preserveAspectRatio="none">
        <g fill="none" stroke="currentColor" stroke-width="1.2">
          ${Array.from({length: 13}, (_, i) => `<path transform="translate(0 ${i*8})" d="M-20 156 Q74 131 153 181 T347 170 T530 163"/>`).join('')}
          <circle cx="386" cy="65" r="14"/><circle cx="411" cy="26" r="8"/><circle cx="425" cy="85" r="5"/>
        </g>
      </svg>
      <em>${escape(p.title)}</em></div>`;
  }
  return `<img src="${path(item.file)}" alt="${escape(item.alt)}" class="kind-${item.kind}" ${lazy ? 'loading="lazy"' : ''} draggable="false">`;
}

for (const dialog of [details, enlarged]) {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)
      dialog.close();
  });
}

// Horizontal gestures leave vertical page scrolling and pinch zoom to the browser.
function swipe(el, step) {
  let start;
  el.ontouchstart = e => {
    const first = e.touches[0];
    start = e.touches.length === 1 && !el.classList.contains('zoomed') ? [first.clientX, first.clientY] : null;
  };
  el.ontouchend = e => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start[0], dy = e.changedTouches[0].clientY - start[1];
    start = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
      if (e.cancelable) e.preventDefault();
      step(dx < 0 ? 1 : -1);
    }
  };
}

// A horizontal trackpad gesture can emit many wheel events, including momentum.
// Only claim sideways movement over a photo. Vertical scrolling stays on the page.
function trackpad(el, step) {
  const preview = el.querySelector('.preview');
  let last = 0, distance = 0, moved = false;
  el.addEventListener('wheel', e => {
    if (e.ctrlKey || Math.abs(e.deltaX) <= 1.5 * Math.abs(e.deltaY)) return;
    const rect = preview.getBoundingClientRect();
    if (e.clientY < rect.top || e.clientY > rect.bottom) return;
    e.preventDefault();
    if (e.timeStamp - last > 170 || distance * e.deltaX < 0) {
      distance = 0;
      moved = false;
    }
    last = e.timeStamp;
    distance += e.deltaX * (e.deltaMode === 0 ? 1 : 32);
    if (!moved && Math.abs(distance) > 30) {
      moved = true;
      step(Math.sign(distance));
    }
  }, {passive: false});
}

function card(p, index) {
  const frames = projectMedia(p).previews;
  let pos = 0;
  const multi = frames.length > 1;
  const el = document.createElement('article');
  el.className = 'project';
  el.dataset.id = p.id;
  el.innerHTML = `
    <div class="preview">
      <div class="preview-image">${picture(frames[0],p,index > 5)}</div>
      ${multi ? `<div class="mini-pager" role="group" aria-label="${escape(p.title)} images">
        <button type="button" data-step="-1" aria-label="Previous image of ${escape(p.title)}">${icon('left')}</button>
        <span class="sr" aria-live="polite"></span>
        <button type="button" data-step="1" aria-label="Next image of ${escape(p.title)}">${icon('right')}</button>
      </div>` : ''}
    </div>
    <div class="dots" aria-hidden="true">${multi ? frames.map((_,i) => `<i class="${i ? '' : 'active'}"></i>`).join('') : ''}</div>
    <div class="summary">
      <h3><button type="button" class="open-project" aria-haspopup="dialog">${escape(p.title)}${icon('diagonal')}</button></h3>
      <p>${escape(p.caption)}</p>
      <div class="card-foot">${meta(p)}</div>
    </div>`;
  const open = el.querySelector('.open-project');
  open.onclick = () => openProject(p);
  const photo = el.querySelector('.preview-image');
  photo.onclick = open.onclick;
  if (multi) {
    const next = step => {
      pos = (pos + step + frames.length) % frames.length;
      photo.innerHTML = picture(frames[pos], p);
      el.querySelectorAll('.dots i').forEach((x, i) => x.classList.toggle('active', i === pos));
      el.querySelector('.sr').textContent = `Image ${pos+1} of ${frames.length}. ${frames[pos].alt}`;
    };
    for (const button of el.querySelectorAll('[data-step]')) button.onclick = () => next(Number(button.dataset.step));
    swipe(el, next);
    trackpad(el, next);
    el.onkeydown = e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        next(e.key === 'ArrowLeft' ? -1 : 1);
      }
    };
  }
  return el;
}

function update() {
  const query = search.value.trim().toLocaleLowerCase().replaceAll('’', "'").split(/\s+/);
  const matches = p => {
    const text = [p.title, p.team, p.credits, p.about, p.caption, yearOf(p), schoolOf(p)]
      .join(' ').toLocaleLowerCase().replaceAll('’', "'");
    return query.every(q => text.includes(q));
  };
  visible = catalog.filter(p => (!year.value || yearOf(p) === year.value) &&
    (!school.value || schoolOf(p) === school.value) && matches(p));
  $('#reset').hidden = !year.value && !school.value && !search.value;
  $('#count').textContent = `${visible.length} project${visible.length === 1 ? '' : 's'}`;
  const content = document.createDocumentFragment();
  let previousGroup;
  for (const [index, project] of visible.entries()) {
    const group = project.featureRank ? 'Featured' : `${yearOf(project)} · ${schoolOf(project)}`;
    if (group !== previousGroup) {
      const heading = document.createElement('h2');
      heading.className = 'event-heading';
      heading.textContent = group;
      content.append(heading);
      previousGroup = group;
    }
    content.append(card(project, index));
  }
  results.replaceChildren(content);
  if (!visible.length) {
    results.innerHTML = '<div class="empty"><h2>No matching projects</h2><p>Try a different school, year or search.</p><button class="primary" type="button">Show all projects</button></div>';
    results.querySelector('button').onclick = reset;
  }
}
function reset() {
  search.value = year.value = school.value = '';
  update();
  search.focus({preventScroll:true});
}
for (const value of new Set(catalog.map(yearOf))) year.add(new Option(value,value));
for (const value of new Set(catalog.map(schoolOf))) school.add(new Option(value,value));
search.oninput = year.onchange = school.onchange = update;
$('#reset').onclick = reset;
$('#back-to-top').onclick = () => {
  window.scrollTo(0, 0);
  $('.breadcrumb').focus({preventScroll: true});
};
update();

function openProject(p) {
  const groups = projectSections(p);
  const index = visible.indexOf(p);
  const multiple = visible.length > 1;
  const sources = [...(p.links || [])];
  if (p.devpost) sources.unshift(['Read on Devpost', 'https://devpost.com/software/' + p.devpost]);
  const linkList = sources.map(([label, href]) => external(label, href)).join('');
  details.innerHTML = `
    <div class="dialog-bar">
      <div class="project-nav">
        ${multiple ? `<button class="round" data-project="-1" aria-label="Previous project">${icon('left')}</button>` : ''}
        <span>Project ${index+1} of ${visible.length}</span>
        ${multiple ? `<button class="round" data-project="1" aria-label="Next project">${icon('right')}</button>` : ''}
      </div>
      <button class="round close" aria-label="Close project" autofocus>${icon('close')}</button>
    </div>
    <div class="detail-inner">
      <div class="detail-title">${meta(p)}<h2 id="project-name">${escape(p.title)}</h2></div>
      <div class="media-side">
        <div class="media-choices" role="group" aria-label="Project media">
          ${groups.map((g,i) => `<button type="button" data-group="${i}" aria-pressed="false">${g.video ? icon('play') : ''}${g.name}${g.items?.length > 1 ? ` <small>${g.items.length}</small>` : ''}</button>`).join('')}
        </div>
        <div class="viewer"></div>
      </div>
      <div class="reading">
        <p>${escape(p.about)}</p>
        ${p.quote ? `<figure class="quote"><blockquote>“${escape(p.quote)}”</blockquote><figcaption>From the team’s Devpost submission</figcaption></figure>` : ''}
        ${p.team || p.credits ? `<section class="credits"><h3>${p.team ? (p.team.startsWith('Team ') ? '' : 'Team · ') + escape(p.team) : 'Team'}</h3>
        ${p.credits ? `<p>${escape(p.credits)}</p>` : ''}</section>` : ''}
        ${p.award ? `<p class="award">${escape(p.award)} · ${schoolOf(p)} ${yearOf(p)}</p>` : ''}
        ${linkList ? `<div class="sources">${linkList}</div>` : ''}
      </div>
    </div>`;
  details.querySelector('.close').onclick = () => details.close();
  for (const b of details.querySelectorAll('[data-project]')) b.onclick = () => {
    openProject(visible[(index + Number(b.dataset.project) + visible.length) % visible.length]);
    details.querySelector(`[data-project="${b.dataset.project}"]`).focus({preventScroll:true});
  };
  const viewer = details.querySelector('.viewer');
  const tabs = [...details.querySelectorAll('[data-group]')];
  const positions = groups.map(() => 0);
  function choose(i) {
    const group = groups[i];
    tabs.forEach((b,j) => b.setAttribute('aria-pressed', j===i));
    if (group.video) {
      viewer.innerHTML = `<div class="video">
        <iframe title="${escape(p.title)} on YouTube" src="https://www.youtube-nocookie.com/embed/${group.video}?rel=0" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>
        <div class="sources">${group.label ? `<span class="note">${escape(group.label)}</span>` : ''}${external('Watch on YouTube','https://www.youtube.com/watch?v='+group.video)}</div>`;
      details.onkeydown = null;
      return;
    }
    const items = group.items;
    const multi = items.length > 1;
    viewer.innerHTML = `
      <button class="stage" aria-label="Enlarge current image"><span class="main-image"></span><span class="expand">${icon('expand')}</span></button>
      <div class="caption">
        <span class="position" aria-live="polite"></span>
        ${multi ? `<div class="media-nav"><button class="round" data-step="-1" aria-label="Previous image">${icon('left')}</button>
        <button class="round" data-step="1" aria-label="Next image">${icon('right')}</button></div>` : ''}
      </div>
      ${multi ? `<div class="thumbs">${items.map((item,j) => `<button aria-label="${escape(item.slide ? 'Slide '+item.slide : 'Image '+(j+1))}" data-thumb="${j}">${picture(item,p,true)}</button>`).join('')}</div>` : ''}
      ${group.name === 'Deck' && p.deckNote ? `<p class="note">${escape(p.deckNote)}</p>` : ''}`;
    const strip = viewer.querySelector('.thumbs');
    const step = delta => show(positions[i] + delta);
    function show(position) {
      const n = positions[i] = (position + items.length) % items.length;
      const item = items[n];
      const description = group.name === 'Team' ? item.alt : item.slide ? `Slide ${item.slide} of ${item.total}` :
        item.kind === 'title' ? 'Gallery title card' : `${multi ? (n+1) + ' / ' + items.length + ' · ' : ''}${item.alt}`;
      const html = picture(item,p);
      viewer.querySelector('.main-image').innerHTML = html;
      viewer.querySelector('.position').textContent = description;
      if (strip) {
        [...strip.children].forEach((b,j)=> b.setAttribute('aria-pressed',n===j));
        const selected = strip.children[n];
        strip.scrollLeft = selected.offsetLeft - (strip.clientWidth - selected.clientWidth)/2;
      }
      if (enlarged.open) {
        enlarged.querySelector('.zoom-surface').innerHTML = html;
        zoom(false);
        enlarged.querySelector('.position').textContent = description;
      }
    }
    function zoom(active) {
      const area = enlarged.querySelector('.big-image');
      const toggle = enlarged.querySelector('.zoom');
      area.classList.toggle('zoomed',active);
      toggle.setAttribute('aria-pressed',active);
      toggle.querySelector('span').textContent = active ? 'Zoom out' : 'Zoom in';
      const surface = area.querySelector('.zoom-surface');
      if (active) area.scrollTo((surface.clientWidth-area.clientWidth)/2,(surface.clientHeight-area.clientHeight)/2);
    }
    function handleKeys(e) {
      if (enlarged.querySelector('.zoomed') && e.target.matches('.big-image')) return;
      if (!multi || e.altKey || e.ctrlKey || e.metaKey) return;
      if (['ArrowRight','ArrowLeft'].includes(e.key)) {
        e.preventDefault();
        step(e.key==='ArrowRight' ? 1 : -1);
      }
    }
    details.onkeydown = handleKeys;
    for (const b of viewer.querySelectorAll('[data-thumb]')) b.onclick = () => show(+b.dataset.thumb);
    for (const b of viewer.querySelectorAll('[data-step]')) b.onclick = () => step(+b.dataset.step);
    const stage = viewer.querySelector('.stage');
    if (multi) swipe(stage,step);
    stage.onclick = () => {
      enlarged.innerHTML = `<div class="big-bar"><strong>${escape(p.title)}</strong>
        <button class="zoom" aria-pressed="false">${icon('search-icon')}<span>Zoom in</span></button>
        <button class="round close" aria-label="Close enlarged view" autofocus>${icon('close')}</button></div>
        <div class="big-image" tabindex="0"><div class="zoom-surface"></div></div>
        <div class="big-foot">
          ${multi ? `<button class="round" data-step="-1" aria-label="Previous image">${icon('left')}</button>` : ''}
          <span class="position" aria-live="polite"></span>
          ${multi ? `<button class="round" data-step="1" aria-label="Next image">${icon('right')}</button>` : ''}
        </div>`;
      enlarged.onkeydown = handleKeys;
      enlarged.querySelector('.close').onclick = () => enlarged.close();
      enlarged.querySelector('.zoom').onclick = () => zoom(!enlarged.querySelector('.zoomed'));
      for (const b of enlarged.querySelectorAll('[data-step]')) b.onclick = () => step(+b.dataset.step);
      if (multi) swipe(enlarged.querySelector('.big-image'),step);
      enlarged.showModal();
      show(positions[i]);
    };
    show(positions[i]);
  }
  tabs.forEach((b,i) => b.onclick = () => choose(i));
  if (!details.open) details.showModal();
  choose(0);
  details.scrollTop = 0;
}
details.onclose = () => {details.replaceChildren(); details.onkeydown = null;};
enlarged.onclose = () => {enlarged.replaceChildren(); enlarged.onkeydown = null;};
