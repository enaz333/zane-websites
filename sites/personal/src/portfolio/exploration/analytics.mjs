// Public portfolio only. No tracker in the shared renderer, editor or downloads.
const websiteId = '353a8fe9-edb6-48e6-a309-9cd66868e3de';
const disabledKey = 'umami.disabled';
let optedOut = false;

function excluded() {
  try {
    return optedOut || Boolean(localStorage.getItem(disabledKey)) || navigator.globalPrivacyControl ||
      ['1', 'yes'].includes(navigator.doNotTrack);
  } catch {
    return true; // Can't check this browser's preference.
  }
}

function excludeBrowser() {
  if (location.hash !== '#analytics-off') return;
  optedOut = true;
  try {
    localStorage.setItem(disabledKey, '1');
  } catch {
    alert('This browser could not save your preference. Analytics will stay off for this page.');
    return;
  }
  history.replaceState(history.state, '', location.pathname + location.search);
  alert('Your visits to this portfolio are now excluded from Umami in this browser.');
}

function loadTracker() {
  const script = document.createElement('script');
  script.src = 'https://cloud.umami.is/script.js';
  script.defer = true;
  script.referrerPolicy = 'no-referrer';
  // Explicit pageviews keep in-page anchors, query strings and form fields out.
  Object.assign(script.dataset, {
    websiteId, domains: 'zanegiordano.com', autoTrack: 'false',
    excludeSearch: 'true', excludeHash: 'true', doNotTrack: 'true'
  });
  return new Promise(resolve => {
    script.onload = () => resolve(window.umami);
    script.onerror = () => resolve(null);
    document.head.append(script);
  });
}

export function startAnalytics(catalog, standalone, fromPortfolioLink, sharedProject) {
  if (location.origin !== 'https://zanegiordano.com' || window !== window.top ||
      new URLSearchParams(location.search).has('preview')) return;
  const path = standalone ? '/' + standalone + '/' : '/';
  if (location.pathname !== path && location.pathname !== path + 'index.html') return;

  addEventListener('hashchange', excludeBrowser);
  if (location.hash === '#analytics-off') return excludeBrowser();
  if (excluded()) return;

  const tracker = loadTracker();
  const sent = new Set();
  const referrer = /^https?:\/\//.test(document.referrer) ? new URL(document.referrer).origin : '';
  // Only public slugs and chapter IDs cross this boundary. Never forward
  // exploration objects (which may contain media URLs) or DOM event targets.
  function track(name, project, chapter) {
    if (project && !Object.hasOwn(catalog, project)) return;
    const key = [name, project, chapter].join(':');
    if (sent.has(key) || excluded()) return;
    sent.add(key);
    const data = project ? {project, chapter} : undefined;
    tracker.then(umami => {
      if (umami && !excluded()) {
        return umami.track(props => ({...props, url: path, referrer, name, data}));
      }
    }).catch(() => {}); // A blocked tracker must never interrupt the portfolio.
  }
  track(); // One pageview per document, including direct project visits.
  if (fromPortfolioLink || sharedProject) {
    // A background tab or prerender counts only when the page becomes visible.
    const opened = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', opened);
      track(fromPortfolioLink ? 'portfolio-link-open' : 'project-link-open', sharedProject);
    };
    document.addEventListener('visibilitychange', opened);
    opened();
  }

  if (!standalone && 'IntersectionObserver' in window) {
    const impressions = new IntersectionObserver(entries => {
      for (const {target, intersectionRatio} of entries) {
        if (intersectionRatio < 0.25 || !target.offsetHeight) continue;
        impressions.unobserve(target);
        track('project-seen', target.parentElement.dataset.project);
      }
    }, {threshold: 0.25});
    for (const card of document.querySelectorAll('.project-shelf > portfolio-card')) impressions.observe(card);
  }

  document.addEventListener('portfolio:explore', event => {
    const {project, photo} = event.detail ?? {};
    if (!Object.hasOwn(catalog, project)) return;
    // Shelves emit a bubbling open. Cards emit highlights and photos on document.
    if (event.target.matches?.('.project-shelf')) {
      track('project-seen', project);
      track('project-open', project);
    } else if (event.target === document) {
      track(photo ? 'gallery-use' : 'highlights-open', project);
    }
  });
  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest('.name-contact')) track('contact-open');
    const summary = event.target.closest('details[data-chapter-id] > summary');
    // Click bubbles before the browser toggles the disclosure. Ignore closes.
    if (!summary || event.defaultPrevented || summary.parentElement.open) return;
    const project = summary.closest('[data-project]').dataset.project;
    const id = summary.parentElement.dataset.chapterId;
    // The homepage prefixes each chapter ID with its project slug.
    const chapter = !standalone && id.startsWith(project + '-') ? id.slice(project.length + 1) : id;
    track('chapter-open', project, chapter);
  });
  return () => track('invitation-unlocked');
}
