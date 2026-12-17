(() => {
  const selector = '[data-editorial="social-impact-buildfest"]';
  const story = document.currentScript?.previousElementSibling;
  const mounted = Symbol.for('portfolio.buildfest.story-media');
  if (!story?.matches(selector) || story[mounted]) return;
  story[mounted] = true;

  const highlights = story.querySelector('[data-buildfest-projects]');
  if (highlights) {
    import('/buildfest-gallery/highlights.js')
      .then(({mountHighlights}) => mountHighlights(highlights))
      .catch(error => console.error('Could not load BuildFest project cards.', error));
  }

  function pauseVideos(container, except) {
    for (const video of container.querySelectorAll('video')) {
      if (video !== except && !video.paused) video.pause();
    }
  }

  story.addEventListener('play', event => {
    if (event.target instanceof HTMLVideoElement) pauseVideos(story, event.target);
  }, true);
  story.addEventListener('toggle', event => {
    if (event.target.matches('.bf-chapter:not([open])')) pauseVideos(event.target);
  }, true);

  const shelf = story.closest('.inline-details');
  if (shelf) {
    new MutationObserver(() => {
      if (shelf.getAttribute('aria-hidden') === 'true') pauseVideos(story);
    }).observe(shelf, { attributeFilter: ['aria-hidden'] });
  }

  // One document listener also covers stories mounted later in a preview.
  if (!document[mounted]) {
    document[mounted] = true;
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      for (const visibleStory of document.querySelectorAll(selector)) pauseVideos(visibleStory);
    });
  }
})();
