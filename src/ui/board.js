// A split-flap departure board: each letter is a hinged tile that flips to the next one.
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const still = matchMedia('(prefers-reduced-motion: reduce)');

function tile(ch) {
  const el = document.createElement('span');
  el.className = 'tile';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<span class="half top"><b></b></span><span class="half bottom"><b></b></span><span class="leaf"><b></b></span>';
  set(el, ch);
  return el;
}

function set(el, ch) {
  el.dataset.ch = ch;
  for (const b of el.querySelectorAll('b')) b.textContent = ch;
}

function flip(el, to, delay) {
  clearTimeout(el._t);
  if (still.matches) { set(el, to); return; }
  let left = 3 + Math.floor(Math.random() * 4);
  const step = () => {
    const next = left === 0 ? to : ABC[Math.floor(Math.random() * ABC.length)];
    const [top, bottom, leaf] = el.children;
    leaf.firstChild.textContent = el.dataset.ch;
    top.firstChild.textContent = next;
    leaf.classList.remove('go');
    void leaf.offsetWidth; // restart the hinge animation
    leaf.classList.add('go');
    el._t = setTimeout(() => {
      set(el, next);
      leaf.classList.remove('go');
      if (left-- > 0) step();
    }, 85);
  };
  el._t = setTimeout(step, delay);
}

/** @param words {{text:string, level?:string, label:string}[]} */
export function showBoard(root, words) {
  const old = [...root.querySelectorAll('.flapword')];
  words.forEach((w, i) => {
    let box = old[i];
    if (!box) {
      box = document.createElement('span');
      root.append(box);
    }
    box.className = `flapword ${w.level ?? ''}`;
    box.setAttribute('role', 'img');
    box.setAttribute('aria-label', w.label);
    const chars = [...w.text.toUpperCase()];
    while (box.children.length < chars.length) box.append(tile(' '));
    while (box.children.length > chars.length) box.lastChild.remove();
    chars.forEach((c, j) => { if (box.children[j].dataset.ch !== c) flip(box.children[j], c, i * 70 + j * 35); });
  });
  old.slice(words.length).forEach((b) => b.remove());
}
