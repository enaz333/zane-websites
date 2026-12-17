import {projects} from './projects.js';
import {createProjectCardRenderer} from './project-cards.js';

export function mountHighlights(host) {
  const selected = host.dataset.buildfestProjects.split(/\s+/)
    .map(id => projects.find(project => project.id === id))
    .filter(Boolean);
  const root = host.attachShadow({mode: 'open'});
  root.innerHTML = `
    <link rel="stylesheet" href="/buildfest-gallery/gallery.css">
    <div class="project-grid"></div>
    <dialog aria-labelledby="project-name"></dialog>
    <dialog aria-label="Enlarged media"></dialog>`;
  const card = createProjectCardRenderer(...root.querySelectorAll('dialog'));
  root.querySelector('.project-grid').replaceChildren(
    ...selected.map((project, index) => card(project, index, selected))
  );
}
