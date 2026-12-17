import {projects, events, sortProjects, yearOf, platformOf} from './projects.js';
import {createProjectCardRenderer} from './project-cards.js';

const $ = selector => document.querySelector(selector);
const schoolOf = p => events[p.event].school;
const catalog = [...projects].sort(sortProjects);
const featured = $('#featured'), allProjects = $('#all-projects'), noResults = $('#no-results');
const search = $('#search'), year = $('#year'), school = $('#school');
const card = createProjectCardRenderer($('#details'), $('#enlarged'));

function update() {
  const query = search.value.trim().toLocaleLowerCase().replaceAll('’', "'").split(/\s+/);
  const matches = p => {
    const text = [p.title, p.team, p.credits, p.about, p.caption, yearOf(p), schoolOf(p), platformOf(p)]
      .join(' ').toLocaleLowerCase().replaceAll('’', "'");
    return query.every(q => text.includes(q));
  };
  const visible = catalog.filter(p => (!year.value || yearOf(p) === year.value) &&
    (!school.value || schoolOf(p) === school.value) && matches(p));
  const picks = visible.filter(p => p.featureRank > 0).sort((a, b) => a.featureRank - b.featureRank);
  $('#reset').hidden = !year.value && !school.value && !search.value;
  $('#count').textContent = `${visible.length} project${visible.length === 1 ? '' : 's'}`;
  featured.hidden = !picks.length;
  allProjects.hidden = !visible.length;
  noResults.hidden = visible.length > 0;
  featured.querySelector('.project-grid').replaceChildren(
    ...picks.map((project, index) => card(project, index, picks))
  );
  allProjects.querySelector('.project-grid').replaceChildren(
    ...visible.map((project, index) => card(project, index + picks.length, visible))
  );
}
function reset() {
  search.value = year.value = school.value = '';
  update();
  search.focus({preventScroll:true});
}
for (const value of new Set(catalog.map(yearOf))) year.add(new Option(value,value));
for (const value of [...new Set(catalog.map(schoolOf))].sort()) school.add(new Option(value,value));
search.oninput = year.onchange = school.onchange = update;
$('#reset').onclick = reset;
noResults.querySelector('button').onclick = reset;
$('#back-to-top').onclick = () => {
  window.scrollTo(0, 0);
  $('.breadcrumb').focus({preventScroll: true});
};
update();
