// English build only: romanize Korean substation names (Revised Romanization, main sound-change rules).
// Names come from OpenStreetMap (Korean). Automatic conversion; proper names may differ from official spellings.
const I = ['g','kk','n','d','tt','r','m','b','pp','s','ss','','j','jj','ch','k','t','p','h'];
const V = ['a','ae','ya','yae','eo','e','yeo','ye','o','wa','wae','oe','yo','u','wo','we','wi','yu','eu','ui','i'];
const F = ['','k','k','k','n','n','n','t','l','k','m','l','l','l','p','l','m','p','p','t','t','ng','t','t','k','t','p','t'];
// final consonant index -> consonant moved to next syllable when the next initial is silent (ㅇ)
const LINK = {1:'g',2:'kk',4:'n',7:'d',8:'r',16:'m',17:'b',19:'s',20:'ss',22:'j',23:'ch',24:'k',25:'t',26:'p',27:''};
const K_ = [1,2,24,3,9], T_ = [7,19,20,22,23,25,27], P_ = [17,26,18,14];
export function romanize(str) {
  const out = []; const chars = [...str];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i].charCodeAt(0);
    if (c < 0xAC00 || c > 0xD7A3) { out.push(chars[i]); continue; }
    const n = c - 0xAC00, ini = Math.floor(n / 588), med = Math.floor((n % 588) / 28), fin = n % 28;
    const prev = out.length ? out[out.length - 1] : null;
    let iniR = I[ini];
    if (prev && typeof prev === 'object') {            // previous syllable final + this initial
      const pf = prev.fin; let pr = F[pf];
      if (ini === 11 && pf && pf !== 21) { pr = ''; iniR = LINK[pf] ?? F[pf]; }
      else if (ini === 2 || ini === 6) {                // ㄴ, ㅁ
        if (K_.includes(pf)) pr = 'ng'; else if (T_.includes(pf)) pr = 'n'; else if (P_.includes(pf)) pr = 'm';
        if (ini === 2 && (pf === 8 || (pf >= 9 && pf <= 15))) { pr = 'l'; iniR = 'l'; }
      } else if (ini === 5) {                           // ㄹ
        if (pf === 4 || pf === 8) { pr = 'l'; iniR = 'l'; }
        else if (pf === 16 || pf === 21) iniR = 'n';
        else if (K_.includes(pf)) { pr = 'ng'; iniR = 'n'; }
        else if (P_.includes(pf)) { pr = 'm'; iniR = 'n'; }
      } else if (pf === 27 && (ini === 0 || ini === 3 || ini === 12)) { pr = ''; iniR = ini === 0 ? 'k' : ini === 3 ? 't' : 'ch'; }
      prev.r = prev.base + pr;
    }
    out.push({ base: iniR + V[med], fin, r: iniR + V[med] + F[fin] });
  }
  const s = out.map((x) => typeof x === 'object' ? x.r : x).join('');
  return s.replace(/(^|[\s(·-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
}
export function subName(name) {
  const n = String(name).trim(), sub = /\s*변전소$/.test(n);
  const base = n.replace(/\s*변전소$/, '').trim();
  return (romanize(base) + (sub ? ' Substation' : '')).replace(/\s+/g, ' ').trim();
}
