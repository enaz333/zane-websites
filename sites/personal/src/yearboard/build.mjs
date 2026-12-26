import { readFile } from 'node:fs/promises';
const read = (name) => readFile(new URL(name, import.meta.url), 'utf8');
// Build two isolated documents. The guest bundle never contains the owner implementation.
export async function calendarPage(view) {
  if (!['guest', 'owner'].includes(view)) throw Error('Invalid calendar view');
  const [html, css, board, actions] = await Promise.all(
    ['page.html', 'board.css', 'board.js', view + '.js'].map(read),
  );
  const markup = html.replace(/<!-- (owner|guest) -->([\s\S]*?)<!-- end -->/g, (_, type, body) =>
    type === view ? body : '',
  );
  const classifier = view === 'owner' ? (await read('classify.mjs')).replace(/^export /gm, '') : '';
  const script = board.replace('// VIEW ACTIONS', () => classifier + '\n' + actions);
  if (/<\/script/i.test(script) || !script.includes('function loadView'))
    throw Error('Calendar script build failed.');
  return markup.replace('/* STYLE */', () => css).replace('// SCRIPT', () => script);
}
