export {projects} from "./catalog.js";

export const events = {
  '2026-usc': { school: 'USC', date: '2026-11-06' },
  '2026-cu':  { school: 'CU Boulder', date: '2026-04-10' },
  '2026-ut':  { school: 'UT Austin', date: '2026-02-27' },
  '2026-umd': { school: 'University of Maryland', date: '2026-03-27' },
  '2025-ut':  { school: 'UT Austin', date: '2025-02-21' },
  '2024-ut':  { school: 'UT Austin', date: '2024-02-16' },
  '2023-ut':  { school: 'UT Austin', date: '2023-03-24' },
  '2022-ut':  { school: 'UT Austin', date: '2022-02-25' }
};

// A positive featureRank pins a project. Unranked projects stay together by event.
export function sortProjects(a, b) {
  return ((a.featureRank || Infinity) - (b.featureRank || Infinity))
    || events[b.event].date.localeCompare(events[a.event].date)
    || a.event.localeCompare(b.event);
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
