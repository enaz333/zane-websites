// Native details and video controls work without JavaScript. Enhancement keeps
// sticky headings in view and runs the silent process loop only while visible.
if (!customElements.get('cicada-chapters')) customElements.define('cicada-chapters', class extends HTMLElement {
  connectedCallback() {
    this.cleanup?.();
    const controller = new AbortController();
    const on = (target, type, callback, options = {}) => target.addEventListener(type, callback, {...options, signal:controller.signal});
    const shelf = this.closest('.inline-details');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const loops = [...this.querySelectorAll('[data-cj-loop]')];
    const visible = new WeakMap();
    const syncLoops = () => {
      for (const video of loops) {
        const allowed = visible.get(video) && video.closest('details')?.open && !shelf?.inert && !document.hidden && !video.userPaused && (!reduced.matches || video.userRequested);
        if (allowed) video.play().catch(() => {});
        else video.pause();
      }
    };
    for (const video of loops) {
      video.muted = true;
      video.controls = false;
      const button = video.parentElement.querySelector('.cj-loop-toggle');
      button.hidden = false;
      const label = () => {
        button.textContent = video.paused ? 'Play' : 'Pause';
        button.setAttribute('aria-label', video.paused ? 'Play placement loop' : 'Pause placement loop');
      };
      on(video, 'play', label);
      on(video, 'pause', label);
      on(button, 'click', () => {
        video.userPaused = !video.paused;
        video.userRequested = true;
        syncLoops();
      });
      label();
    }
    const visibility = new IntersectionObserver(entries => {
      for (const entry of entries) visible.set(entry.target, entry.isIntersecting);
      syncLoops();
    });
    loops.forEach(video => visibility.observe(video));
    on(document, 'visibilitychange', syncLoops);
    on(reduced, 'change', () => {
      loops.forEach(video => { video.userRequested = false; });
      syncLoops();
    });
    on(this, 'click', event => {
      const summary = event.target.closest('summary');
      if (!summary || !this.contains(summary)) return;
      const chapter = summary.parentElement;
      if (!chapter.open) return;
      event.preventDefault();
      const above = chapter.getBoundingClientRect().top < 0;
      chapter.querySelectorAll('video').forEach(video => video.pause());
      chapter.open = false;
      summary.focus({preventScroll:true});
      if (above) chapter.scrollIntoView({block:'start',behavior:'instant'});
    });
    on(this, 'toggle', event => {
      if (!event.target.open) event.target.querySelectorAll('video').forEach(video => video.pause());
      syncLoops();
    }, {capture:true});
    let shelfObserver;
    if (shelf) {
      shelfObserver = new MutationObserver(() => {
        if (shelf.inert) this.querySelectorAll('video').forEach(video => video.pause());
        syncLoops();
      });
      shelfObserver.observe(shelf, {attributes:true,attributeFilter:['inert']});
    }
    this.cleanup = () => {
      controller.abort();
      visibility.disconnect();
      shelfObserver?.disconnect();
      loops.forEach(video => video.pause());
    };
  }
  disconnectedCallback() { this.cleanup?.(); }
});
