export const words = (s) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
export function celebration(title) {
  const text = words(title.slice(0, 500));
  if (
    /\b(maybe|tentative|possible|hold|planning|plan|prep|buy|book|order|gift|registry|rsvp|fitting|dress|anniversary|flights?|hotel|reminder|cancelled|canceled|photography|shoot|client|work)\b/.test(
      text,
    )
  )
    return false;
  return /\b(weddings?|(?:bachelor|bachelorette|bach|bachlor) (?:part(?:y|ies)|weekend|trip|celebration)|(?:bachelor|bachelorette) bash)\b/.test(
    text,
  );
}
const patterns = [
  [
    'tasks',
    /\b(pay (?:my |the )?(?:rent|bill|bills|utilities|taxes)|pick up (?:my |the )?(?:prescription|laundry|groceries)|renew|errands?|dry cleaning|laundry|groceries|oil change|clean (?:the |my )?(?:house|apartment)|return package|take out trash|chores?|to do|todo|dentist|doctor appointment)\b/,
  ],
  [
    'travel',
    /\b(flights?|airbnb|airport|boarding|train to|road trip|rental car|hotel|southwest airlines|check in at)\b/,
  ],
  [
    'work',
    /\b(client|stand ?up|sprint planning|team meeting|interview|project deadline|buildfest|texas immersive|staff meeting|workshop|design review|work)\b/,
  ],
  [
    'social',
    /\b(lunch|dinner|brunch|birthday|concert|party|happy hour|date night|drinks with|coachella|hangout)\b/,
  ],
];
// A local nearest-example classifier. Weak matches are suggestions only.
// Never send event content to a model service or let it control availability.
const examples = {
  tasks: [
    'buy groceries',
    'schedule appointment',
    'fix car',
    'drop off package',
    'call pharmacy',
    'pay insurance',
    'walk dog',
  ],
  work: [
    'weekly planning',
    'team sync',
    'review proposal',
    'project meeting',
    'presentation prep',
    'office hours',
    'coffee with client',
  ],
  social: [
    'catch up with friends',
    'meet for coffee',
    'family reunion',
    'movie night',
    'game night',
    'meet mom',
    'family lunch',
  ],
  travel: [
    'trip to city',
    'ride to station',
    'depart for airport',
    'drive to town',
    'train station',
    'book accommodation',
  ],
};
function suggest(title, rules) {
  const tokens = new Set(
    title.split(' ').filter((w) => w.length > 2 && !['with', 'the', 'for', 'and'].includes(w)),
  );
  const scores = Object.entries(examples)
    .map(([category, seeds]) => {
      const corpus = [...seeds, ...rules.filter((r) => r.category === category).map((r) => words(r.phrase))];
      const score = Math.max(
        ...corpus.map((sample) => {
          const terms = [...new Set(sample.split(' '))];
          return (
            terms.filter((w) => tokens.has(w)).length / Math.sqrt(Math.max(1, tokens.size) * terms.length)
          );
        }),
      );
      return { category, score };
    })
    .sort((a, b) => b.score - a.score);
  return scores[0].score >= 0.3 && scores[0].score > scores[1].score ? scores[0].category : null;
}
export function classify(title, rules = []) {
  const text = words(title.slice(0, 500));
  const hit = rules.find((r) => (' ' + text + ' ').includes(' ' + words(r.phrase) + ' '));
  if (hit) return { category: hit.category, source: 'rule' };
  if (celebration(title)) return { category: 'social', source: 'title' };
  const matches = patterns.filter(([, pattern]) => pattern.test(text));
  if (matches.length === 1) return { category: matches[0][0], source: 'title' };
  return { category: 'other', source: 'review', suggestion: suggest(text, rules) };
}
