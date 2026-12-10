// Tables are built from the evaluation output, so the page cannot drift from the data.
const files = import.meta.glob('../../eval/results-*.json', { eager: true, import: 'default' });
const get = (name) => files[`../../eval/results-${name}.json`];
const pct = (x) => `${Math.round(x * 100)}%`;
const range = ([a, b]) => `${pct(a)} to ${pct(b)}`;

function table(caption, head, rows) {
  const row = (cells, tag) => `<tr>${cells.map((c, i) => `<${i === 0 && tag === 'td' ? 'th scope="row"' : tag}>${c}</${i === 0 && tag === 'td' ? 'th' : tag}>`).join('')}</tr>`;
  return `<div class="scroll"><table><caption>${caption}</caption><thead>${row(head, 'th')}</thead><tbody>${rows.map((r) => row(r, 'td')).join('')}</tbody></table></div>`;
}

export function renderEvidence(root) {
  const a = get('h12');
  const b = get('h34');
  const parts = [];
  if (a) {
    const names = { place: 'Place of the tongue or lips (pin, tin)', voicing: 'Voicing (pin, bin)', nasality: 'Nasality (bat, mat)', teenty: 'Teens and tens (fifteen, fifty)' };
    parts.push(table('Share of plays where the AI listener picked the wrong word of a pair, white noise',
      ['What differs', 'Silence', '6 dB', '0 dB', 'Minus 6 dB'],
      Object.entries(names).filter(([k]) => a[k]).map(([k, label]) => [label, ...['quiet', '6', '0', '-6'].map((s) => pct(a[k][s].error))])));
  }
  if (b) {
    parts.push(table('Rewordings, judged on noise that played no part in choosing them',
      ['Fragile words', 'Re-tested', 'Better', 'No real change', 'Worse', 'Mean doubt before', 'After'],
      [[b.h3.flaggedWords, b.h3.retested, b.h3.better, b.h3.same, b.h3.worse, pct(b.h3.meanBefore), pct(b.h3.meanAfter)]].map((r) => r.map(String))));
    parts.push(table('A second, unrelated recogniser (Moonshine tiny) on the same messages',
      ['Earproof said', 'Words', 'Missed by the second recogniser', '95% range'],
      [['Fragile', b.h4.flagged], ['Got through', b.h4.clear]].map(([l, x]) => [l, String(x.n), pct(x.missRate), range(x.ci)])));
  }
  root.innerHTML = parts.join('') || '<p>Run npm run eval to generate the results.</p>';
}
