export {projects} from "./catalog.js";

export const events = {
  '2026-usc': { school: 'USC', date: '2026-11-06', platform: 'Scenery' },
  '2026-cu':  { school: 'CU Boulder', date: '2026-04-10', platform: 'Scenery' },
  '2026-ut':  { school: 'UT Austin', date: '2026-02-27', platform: 'Scenery' },
  '2026-umd': { school: 'University of Maryland', date: '2026-03-27', platform: 'Scenery' },
  '2025-ut':  { school: 'UT Austin', date: '2025-02-21', platform: 'DataFeel' },
  '2024-ut':  { school: 'UT Austin', date: '2024-02-16', platform: 'Meta Horizon Worlds' },
  '2023-ut':  { school: 'UT Austin', date: '2023-03-24', platform: '8th Wall' },
  '2022-ut':  { school: 'UT Austin', date: '2022-02-25', platform: 'Snapchat Lens Studio' }
};

export const yearOf = project => events[project.event].date.slice(0, 4);
export const platformOf = project => project.platform || events[project.event].platform;

export function sortProjects(a, b) {
  return yearOf(b).localeCompare(yearOf(a)) || a.title.localeCompare(b.title, 'en');
}

export function projectMedia(project) {
  const {deck = [], images = [], teamImage, teamSlide} = project;
  const team = teamImage || (teamSlide ? deck.find(image => image.slide === teamSlide) : undefined);
  const cover = deck[0] || images[0] || team || { kind: 'title', alt: project.title };
  const previews = [...new Set([cover, team, ...images].filter(Boolean))];
  return {cover, previews, team};
}

// Browsing card photos never changes the starting point of a project visit.
export function projectSections(project) {
  const {team, cover} = projectMedia(project);
  const {deck, images, video} = project;
  const groups = [];
  if (deck?.length) groups.push({name: 'Deck', items: deck});
  if (video) groups.push({name: 'Video', video, label: project.videoLabel});
  if (images?.length) {
    const name = images.every(image => image.kind === 'recap') ? 'Photos' : 'Screenshots';
    groups.push({name, items: images});
  }
  if (team) groups.push({name: 'Team', items: [team]});
  if (!groups.length) groups.push({name: 'Project', items: [cover]});
  return groups;
}
