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
    parts.push(table('Rewordings, judged on noise that played no part in choosing them (first version, which also tried “say it twice”)',
      ['Fragile words', 'Better', 'No real change', 'Worse', 'Mean doubt before', 'After'],
      [[b.h3.flaggedWords, b.h3.better, b.h3.same, b.h3.worse, pct(b.h3.meanBefore), pct(b.h3.meanAfter)].map(String)]));
    parts.push('<p>This did not work as we hoped: on average the rewordings did not help. Saying a word twice did worst, so we removed it. That choice came after seeing the results and has not been tested again. It is why the page only recommends a rewording that passes a check on fresh noise.</p>');
    const other = [['Moonshine tiny, station noise (planned)', b.h4], ['Moonshine base, station noise (added later)', get('h4-followup-snr3')], ['Moonshine base, quieter station, 12 dB (added later)', get('h4-followup-snr12')]].filter(([, x]) => x);
    parts.push(table('Does an unrelated recogniser agree? Share of plays where it missed the word, with 95% range',
      ['Second recogniser', 'Words we called fragile', 'Words we called clear'],
      other.map(([l, x]) => [l, `${pct(x.flagged.missRate)} (${range(x.flagged.ci)})`, `${pct(x.clear.missRate)} (${range(x.clear.ci)})`])));
    parts.push('<p>We could not confirm this. In the planned test the second recogniser heard almost nothing, so it could not tell the groups apart. In quieter noise it missed fragile words somewhat more often, but the ranges overlap.</p>');
  }
  root.innerHTML = parts.join('') || '<p>Run npm run eval to generate the results.</p>';
}
