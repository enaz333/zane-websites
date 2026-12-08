// Small, escaped inline format shared by every website preview and card.
// Content remains text: HTML, links, images and executable markup are never accepted.
export function inlineText(value) {
  const escape = s => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const lines = s => escape(s).replace(/\r\n?|\n/g,'<br>');
  return String(value ?? '').split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map(part => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return '<strong>'+lines(part.slice(2,-2))+'</strong>';
    if (/^\*[^*]+\*$/.test(part)) return '<em>'+lines(part.slice(1,-1))+'</em>';
    return lines(part);
  }).join('');
}
