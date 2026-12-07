// Native details and a direct video link work without JavaScript. Enhancement
// keeps sticky headings in view and enlarges the silent placement loop on click.
if (!customElements.get('cicada-chapters')) customElements.define('cicada-chapters', class extends HTMLElement {
  connectedCallback() {
    this.cleanup?.();
    const controller = new AbortController();
    const on = (target, type, callback, options = {}) => target.addEventListener(type, callback, {...options, signal:controller.signal});
    const shelf = this.closest('.inline-details');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const loops = [...this.querySelectorAll('[data-cj-loop]')];
    const visible = new WeakMap();
    let activeViewer;
    const syncLoops = () => {
      for (const video of loops) {
        const allowed = visible.get(video) && video.closest('details')?.open && !shelf?.inert && !document.hidden && !reduced.matches && !activeViewer;
        if (allowed) video.play().catch(() => {});
        else video.pause();
      }
    };
    const closeViewer = () => {
      if (!activeViewer) return;
      const {dialog, video, opener, overflow} = activeViewer;
      activeViewer = null;
      video.pause();
      if (dialog.open) dialog.close();
      dialog.remove();
      document.body.style.overflow = overflow;
      if (opener.isConnected) opener.focus({preventScroll:true});
      syncLoops();
    };
    const openViewer = (video, opener) => {
      closeViewer();
      const dialog = document.createElement('dialog');
      dialog.className = 'cj-video-dialog';
      dialog.setAttribute('aria-label', 'Cicada placement video');
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'cj-video-close';
      close.textContent = '×';
      close.setAttribute('aria-label', 'Close video viewer');
      const full = document.createElement('video');
      full.src = video.currentSrc || video.querySelector('source').src;
      full.poster = video.poster;
      full.muted = true;
      full.loop = true;
      full.playsInline = true;
      full.setAttribute('aria-label', 'Diego placing a cicada shell on burlap');
      const position = video.currentTime;
      full.addEventListener('loadedmetadata', () => { full.currentTime = Math.min(position, Math.max(0, full.duration - .05)); }, {once:true});
      dialog.append(close, full);
      activeViewer = {dialog, video:full, opener, overflow:document.body.style.overflow};
      document.body.append(dialog);
      on(close, 'click', closeViewer);
      on(dialog, 'close', () => { if (activeViewer?.dialog === dialog) closeViewer(); }, {once:true});
      on(dialog, 'click', event => { if (event.target === dialog) closeViewer(); });
      dialog.showModal();
      document.body.style.overflow = 'hidden';
      syncLoops();
      full.play().catch(() => {});
      close.focus();
    };
    loops.forEach(video => { video.muted = true; video.controls = false; });
    const visibility = new IntersectionObserver(entries => {
      for (const entry of entries) visible.set(entry.target, entry.isIntersecting);
      syncLoops();
    });
    loops.forEach(video => visibility.observe(video));
    on(document, 'visibilitychange', syncLoops);
    on(reduced, 'change', syncLoops);
    on(this, 'click', event => {
      const opener = event.target.closest('.cj-loop-open');
      if (opener && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        openViewer(opener.querySelector('video'), opener);
        return;
      }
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
      closeViewer();
      controller.abort();
      visibility.disconnect();
      shelfObserver?.disconnect();
      loops.forEach(video => video.pause());
    };
  }
  disconnectedCallback() { this.cleanup?.(); }
});
