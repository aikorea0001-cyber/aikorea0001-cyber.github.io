// English build of ../js/planner.js (Korean UI strings replaced). Keep in sync with ../js/planner.js.
// 화면: 선택 → 계산 → Results(지표, 점검, 자재 목록, 3D 배치), 엑셀 저장
import { WORKLOADS, SERVERS, COOLING, CONTAIN, REJECT, REDUNDANCY, VOLTAGE, EXPANSION, ASSUMPTIONS, plan, fmt, powerLabel } from './calc.js?v=20261214';
import { makeLevel, Viewer } from './scene.js';
import { initMap } from './map.js';
import { landInfo } from './land.js';

const INQUIRY_URL = new URLSearchParams(location.search).get('lang') === 'en' ? '../en/board/inquiry.html' : '../board/inquiry.html';
const $ = (s) => document.querySelector(s);
const state = { workload: 'inf', itKw: 5000, density: 40, server: 'smc-hgx-b300', cooling: 'dlc', contain: 'cac', reject: 'mix', redundancy: 'N+1', voltage: 'auto', expansion: '1' };
let result = null, viewer = null, buildT = null, mapApi = null, site = null, land = null, landSeq = 0;

// 단계: 한 화면에 한 단계씩, 아래 '다음' 버튼으로 넘어간다
const STEPS = [['Site', 'Choose where to build'], ['Workload & Scale', 'What and how big'], ['Servers', 'Which servers to deploy'], ['Cooling', 'How to cool'], ['Power & Site', 'Utility supply and land size'], ['Results', 'Materials list & consultation']];
let step = 1, maxStep = 1;

// IT load 슬라이더: 50kW ~ 300MW 를 로그 눈금으로
const IT_MIN = 50, IT_MAX = 300000;
const fromItSafe = (kw) => Math.max(0, Math.min(1000, fromIt(kw)));
const toIt = (v) => { const kw = IT_MIN * Math.pow(IT_MAX / IT_MIN, v / 1000); const step = kw < 1000 ? 10 : kw < 10000 ? 100 : 1000; return Math.round(kw / step) * step; };
const fromIt = (kw) => Math.round(Math.log(kw / IT_MIN) / Math.log(IT_MAX / IT_MIN) * 1000);

function optButtons(el, entries, key, extra = () => '') {
  el.innerHTML = entries.map(([k, o]) => `<button class="opt ${state[key] === k ? 'on' : ''} ${o.dim ? 'dim' : ''}" data-k="${k}"><b>${o.name}${extra(k, o)}</b>${o.desc ? `<span>${o.desc}</span>` : ''}</button>`).join('');
  el.onclick = (e) => { const b = e.target.closest('.opt'); if (!b || e.target.closest('a')) return; set(key, b.dataset.k); };
}

function set(key, val) {
  state[key] = val;
  if (key === 'workload') { const w = WORKLOADS[val]; Object.assign(state, { itKw: w.it, density: w.density, server: w.server, cooling: w.cooling }); }
  if (key === 'server') { const s = SERVERS[val]; if (s.cool === 'liquid') state.cooling = 'dlc'; if (s.variant === 'nvl72' && state.density < 100) state.density = 130; }
  render();
}

function render() {
  optButtons($('#o-workload'), Object.entries(WORKLOADS), 'workload');
  const servers = Object.entries(SERVERS).map(([k, s]) => [k, { name: s.name, desc: `${s.size} · ${s.note} · Model ${s.model} <a href="${s.url}" target="_blank" rel="noopener">Official page ↗</a>`, dim: !s.fit.includes(state.workload), cool: s.cool, rec: WORKLOADS[state.workload].server === k }]);
  optButtons($('#o-server'), servers, 'server', (k, o) => `<span class="tag ${o.cool}">${o.cool === 'liquid' ? 'Liquid cooling' : 'Air cooling'}</span>${o.rec ? '<span class="tag rec">Recommended</span>' : ''}`);
  optButtons($('#o-cooling'), Object.entries(COOLING), 'cooling');
  optButtons($('#o-contain'), Object.entries(CONTAIN), 'contain');
  optButtons($('#o-reject'), Object.entries(REJECT), 'reject');
  optButtons($('#o-redundancy'), Object.entries(REDUNDANCY), 'redundancy');
  const rec = plan(state).recVoltage;
  optButtons($('#o-voltage'), Object.entries(VOLTAGE), 'voltage', (k) => (k === rec ? '<span class="tag rec">Fits this scale</span>' : ''));
  optButtons($('#o-expansion'), Object.entries(EXPANSION), 'expansion');
  $('#s-it').value = Math.max(0, Math.min(1000, fromIt(state.itKw))); $('#v-it').textContent = powerLabel(state.itKw);
  $('#s-den').value = Math.min(140, state.density); $('#v-den').textContent = `${state.density} kW`;
  if (document.activeElement !== $('#n-den')) $('#n-den').value = state.density;
  if (document.activeElement !== $('#n-it')) { const u = state.itKw >= 1000 ? 1000 : 1; $('#u-it').value = String(u); $('#n-it').value = +(state.itKw / u).toFixed(3); }

  const r = (result = plan(state));
  const k = (label, val, sub = '') => `<div class="kpi"><span>${label}</span><b>${val}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  $('#kpis').innerHTML = [
    k('Racks required', `${fmt(r.racks)} racks`, `${state.density}kW per rack`),
    k('IT load', powerLabel(state.itKw), 'Heat output is nearly the same'),
    k('Total facility power (example)', powerLabel(Math.round(r.facilityKw)), `${powerLabel(Math.round(r.coolKw))} for cooling`),
    k('PUE (example)', fmt(r.pue, 2), 'Closer to 1 is more efficient'),
    k('Data hall area', `${fmt(r.area)}㎡`, ``),
    k('Utility capacity', `${fmt(r.mva, r.mva < 10 ? 1 : 0)} MVA`, `${r.voltage}kV · ${r.transformers} transformers`),
    k('Site area required', `${fmt(r.siteArea)}㎡`, `${r.buildings} building(s)`),
    r.liquid ? k('Chilled water flow rate', `${fmt(r.flowLpm)} L/min`, `${powerLabel(Math.round(r.liqKw))} by water, ${powerLabel(Math.round(r.airKw))} by air`) : k('Heat removed by air', powerLabel(Math.round(r.airKw)), `${r.airType.split(' ')[0]} × ${r.airUnits}`),
  ].join('');
  const icon = { ok: '✅', warn: '⚠️', bad: '⛔', info: '💡' };
  $('#checks').innerHTML = r.checks.map((c) => `<div class="chk ${c.level}"><i>${icon[c.level]}</i><span>${c.text}</span></div>`).join('');
  $('#bom').innerHTML = '<tr><th>Category</th><th>Item</th><th style="text-align:right">Qty</th><th>Notes</th></tr>'
    + r.bom.map((b) => `<tr><td class="c">${b.cat}</td><td>${b.item}</td><td class="n">${typeof b.qty === 'number' ? fmt(b.qty) + ' ' + b.unit : b.qty}</td><td class="c" style="white-space:normal">${b.note}</td></tr>`).join('');
  const shown = Math.min(r.racks, 48);
  state._note = { hall: (r.racks > shown ? `Only a representative zone of ${shown} racks out of ${fmt(r.racks)} total is shown. ` : '') + 'Drag to rotate, hold the middle button and drag to pan, and scroll to zoom. Hover over equipment to see its name. This is a conceptual model for education.',
    site: `Site approx. ${fmt(r.siteArea)}㎡, ${r.buildings} building(s)${r.buildings > 4 ? ' (only 4 buildings shown)' : ''}, ${r.voltage === '22.9' ? '22.9kV service equipment' : r.voltage + 'kV substation'}. The layout is conceptual and will vary with actual site conditions.` };
  $('#vnote').textContent = state._note[view];
  if (mapApi) mapApi.setNeed(needKv()); renderSite(); renderRecap(); renderNav();
  if (step > 1) { clearTimeout(buildT); buildT = setTimeout(build3d, 250); }
}

const MODES = [['normal', 'Normal'], ['air', 'Airflow'], ['liquid', 'Chilled water'], ['power', 'Power'], ['heat', 'Heat map'], ['xray', 'X-Ray']];
let mode = 'normal', view = 'site';
function renderModes() {
  $('#views').innerHTML = [['site', 'Whole site'], ['hall', 'Inside the data hall']].map(([v, n]) => `<button data-v="${v}" class="${view === v ? 'on' : ''}">${n}</button>`).join('');
  $('#modes').innerHTML = view === 'hall' ? MODES.map(([m, n]) => `<button data-m="${m}" class="${mode === m ? 'on' : ''}">${n}</button>`).join('') : '';
  $('#modes').style.display = view === 'hall' ? '' : 'none';
  $('#thermal').classList.toggle('hidden', !(view === 'hall' && mode === 'heat'));
  $('#aislekey').classList.toggle('hidden', !(view === 'hall' && mode === 'air'));
  $('#pipekey').classList.toggle('hidden', !(view === 'hall' && mode === 'liquid'));
}
function build3d() {
  if (!viewer) {
    try { viewer = new Viewer($('#view3d')); } catch (e) { $('#view3d').innerHTML = '<p style="padding:20px;color:#5b6b80">This browser cannot display the 3D view. You can still see the calculation results below.</p>'; viewer = false; return; }
  }
  if (viewer) { viewer.view = view; viewer.show(makeLevel(state, result), state, result); }
}

// ---------------------------------------------------------------- 단계 이동
function renderRecap() {
  const el = $('#site-recap'); if (!el || !result) return; const r = result;
  const row = (a, b) => `<div class="recap-row"><span>${a}</span><b>${b}</b></div>`;
  el.innerHTML = '<h2>What this configuration requires</h2>'
    + row('Utility capacity', `${fmt(r.mva, r.mva < 10 ? 1 : 0)} MVA (${r.voltage}kV)`) + row(r.voltage === '22.9' ? 'Service transformer' : 'Main transformer', `${r.transformers} units`)
    + row('Substation (service equipment) area', `${fmt(r.subArea)}㎡`) + row('Buildings', `${r.buildings} building(s), floor area ${fmt(r.bldgArea)}㎡`) + row('Site area required', `${fmt(r.siteArea)}㎡`)
    + (site && site.match ? row('Nearest substation to selected site', `${site.match.name} ${site.match.kv}kV · ${fmt(site.match.km, 1)}km`) : row('Site', 'Not selected in step 1'))
    + (land && land.ok ? row('Land use (public map, for reference)', landText().replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))) : '');
}
function landText() { return (land.admin ? land.admin + ' · ' : '') + (land.kinds.length ? land.kinds.map((k) => k.label).join(', ') : 'Not mapped'); }
function renderNav() {
  $('#stepper').innerHTML = STEPS.map((x, i) => `<button data-s="${i + 1}" class="${step === i + 1 ? 'on' : i + 1 < step ? 'done' : ''}" ${i + 1 > maxStep ? 'disabled' : ''} title="${x[1]}"><i>${i + 1}</i><span>${x[0]}</span></button>`).join('');
  const last = step === STEPS.length;
  const nextText = last ? 'Start over' : step === 1 && !site ? 'Next without a site: Workload & Scale →' : `Next: ${STEPS[step][0]} →`;
  document.querySelectorAll('[data-nav=next]').forEach((b) => { b.textContent = nextText; });
  document.querySelectorAll('[data-nav=prev]').forEach((b) => { b.style.visibility = step === 1 ? 'hidden' : ''; });
  $('#nav-title').textContent = `${step} / ${STEPS.length} · ${STEPS[step - 1][0]}`;
  const bad = result && result.checks.find((c) => c.level === 'bad');
  $('#nav-hint').textContent = step === 1 ? (site && site.match ? `Nearest substation: ${site.match.name} ${site.match.kv}kV · ${fmt(site.match.km, 1)}km` : 'Click the map to choose a site and we’ll show you the nearest substation')
    : bad ? `Check required: ${bad.text}` : result ? `${fmt(result.racks)} racks · ${powerLabel(state.itKw)} · PUE (example) ${fmt(result.pue, 2)}` : '';
  $('#nav-hint').style.color = step > 1 && bad ? '#c53030' : '';
}
// 단계마다 보기 좋은 3D 화면을 자동으로 고른다 (사용자가 바꿀 수 있다)
const STEP_VIEW = { 2: 'site', 3: 'hall', 4: 'hall', 5: 'site', 6: 'site' };
function go(n) {
  step = Math.max(1, Math.min(STEPS.length, n)); maxStep = Math.max(maxStep, step);
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('on', +p.dataset.step === step));
  $('#split').classList.toggle('on', step > 1);
  $('.stage').scrollTop = 0;
  if (step === 1 && mapApi) setTimeout(() => mapApi.resize(), 60);
  if (step > 1) {
    const v = STEP_VIEW[step]; if (v && v !== view) { view = v; renderModes(); if (viewer) viewer.setView(view); if (state._note) $('#vnote').textContent = state._note[view]; }
    if (!viewer) { clearTimeout(buildT); buildT = setTimeout(build3d, 80); } else setTimeout(() => viewer.resize(), 60);
  }
  renderNav();
}

// ---------------------------------------------------------------- Site 찾기 (변전소 지도)
function needKv() { return result && result.voltage !== '22.9' ? Number(result.voltage) : 154; }
function renderSite() {
  const el = $('#finder-side'); if (!site || !result) return;
  const m = site.match, need = needKv(), low = result.voltage === '22.9';
  const col = mapApi.colors;
  const head = m
    ? `<div class="pick ${m.km > 15 ? 'warn' : ''}"><b>${m.name} · ${m.kv}kV</b><span>Straight-line distance approx. ${fmt(m.km, 1)}km</span><span>${low ? 'At this scale, power is supplied via a 22.9kV distribution line. This is the nearest substation feeding that line.' : `This is the nearest substation suited to this scale (${need}kV service).`}${m.km > 15 ? ' The long distance may require a longer supply line.' : ''}</span></div>`
    : `<div class="pick warn"><b>No substation of ${need}kV or higher was found</b><span>Turn on the voltage display or click a different location.</span></div>`;
  el.innerHTML = head + `<h3 style="font-size:13px;color:#5b6b80;margin:10px 0 2px">5 nearest substations</h3><ul class="near">`
    + site.list.map((s) => `<li><i style="background:${col[s.kv]}"></i><span>${s.name} <em>${s.kv}kV</em></span><b>${fmt(s.km, 1)}km</b></li>`).join('')
    + `</ul><p class="hint">Selected location: ${site.lat.toFixed(4)}°N, ${site.lon.toFixed(4)}°E. Distances are straight-line and differ from actual line routes.</p>` + landHtml();
}
// 찍은 곳의 대략적인 Land use (based on public map, for reference)
function landHtml() {
  const head = '<h3 style="font-size:13px;color:#5b6b80;margin:14px 0 6px">Land use at this location <span style="font-weight:400">(based on map coloring, for reference)</span></h3>';
  if (!land) return '';
  if (land.loading) return head + '<div class="land none">Looking up…</div>';
  if (!land.ok) return head + '<div class="land none">We couldn’t read the map colors right now. Please click the same spot again in a moment.</div>';
  const icon = { good: '🟢', warn: '🟡', bad: '🔴' };
  const body = land.kinds.length
    ? land.kinds.map((k) => `<div class="land ${k.level}"><b>${icon[k.level]} ${k.label}</b><span>${k.note}</span></div>`).join('')
    : '<div class="land none">This land is not classified on the map. Farmland and vacant land are often unmarked, so this alone is not enough to judge.</div>';
  return head + (land.admin ? `<p class="hint" style="margin:0 0 6px">Administrative area: ${String(land.admin).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))}</p>` : '') + body
    + '<p class="hint">This reflects land-use markings colored on the map (within approx. 300m), not the legal zoning designation. Whether you can actually build depends on zoning, local ordinances, and power supply availability.</p>';
}
async function loadLand(lat, lon) {
  const seq = ++landSeq; land = { loading: true }; renderSite();
  const r = await landInfo(lat, lon);
  if (seq !== landSeq) return;                 // 그사이 다른 곳을 눌렀으면 버린다
  land = r; renderSite(); renderRecap();
}

async function startMap() {
  try {
    let lastKey = '';
    mapApi = await initMap($('#map'), { onPick: (s) => { site = s; const key = s.lat.toFixed(5) + ',' + s.lon.toFixed(5); if (key !== lastKey) { lastKey = key; loadLand(s.lat, s.lon); } renderSite(); renderRecap(); renderNav(); } });
    const c = mapApi.colors, by = mapApi.meta.by_kv;
    $('#legend').innerHTML = [765, 345, 154].map((kv) => `<label data-kv="${kv}"><input type="checkbox" checked><i style="background:${c[kv]}"></i>${kv}kV · ${by[kv]} sites</label>`).join('');
    $('#legend').onchange = (e) => { const l = e.target.closest('label'); l.classList.toggle('off', !e.target.checked); mapApi.toggle(+l.dataset.kv, e.target.checked); };
    $('#regions').innerHTML = mapApi.regions.map((r, i) => `<button data-i="${i}">${r[0]}</button>`).join('');
    $('#regions').onclick = (e) => { const b = e.target.closest('button'); if (b) mapApi.fly(+b.dataset.i); };
    // 주소 찾기 (홈페이지 판 추가, tools/add_dc_lab.py)
    const addrEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const addrName = (d) => d.split(', ').filter((w) => w !== '대한민국' && w !== 'South Korea' && !/^\d{5}$/.test(w)).reverse().join(' ');
    const addrKm = (a, b) => { const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((+a.lat + +b.lat) / 2 * r), y = (b.lat - a.lat) * r; return (6371 * Math.hypot(x, y)).toFixed(1); };
    let addrBusy = false, addrHits = [], addrCalls = 0;
    async function addrQuery(q) {                // 이용 정책: 초당 1회 이하
      if (addrCalls++) await new Promise((r) => setTimeout(r, 1100));
      const u = 'https://nominatim.openstreetmap.org/search?' + new URLSearchParams({ q, format: 'jsonv2', countrycodes: 'kr', limit: '5', 'accept-language': 'en,ko' });
      return (await fetch(u)).json();
    }
    // 지역 크기(place_rank): 도 8, 시군 12, 구 14, 읍면 18, 동 20, 도로 26, Buildings 30. 시군구보다 넓으면 핀을 찍지 않고 지도만 옮긴다
    const addrZoom = (rank) => rank >= 30 ? 16 : rank >= 26 ? 15 : 14;
    const addrGo = (h, z) => { mapApi.focus(+h.lat, +h.lon, z); mapApi.pick(+h.lat, +h.lon); };
    $('#addr').onsubmit = async (e) => {
      e.preventDefault();
      const q0 = $('#addr-q').value.trim().replace(/\s+/g, ' '), out = $('#addr-res');
      if (!q0 || addrBusy) return;
      addrBusy = true; addrCalls = 0; out.innerHTML = '<span>Searching...</span>';
      try {
        const words = q0.split(' '), n = words.length, num = /^\d+(-\d+)?$/.test(words[n - 1]) ? words[n - 1] : '';
        let used = q0, hits = await addrQuery(q0);
        // 1) 앞의 도, 시군구를 떼고 다시 찾는다("경기도 성남시 분당구 판교로 289"는 못 찾고 "분당구 판교로 289"는 찾는 경우).
        //    다른 지역의 같은 도로명이 걸리지 않게, 뗀 시, 군, 구 이름이 Results 주소에 있어야 인정한다
        for (let k = 1; !hits.length && n - k >= 2; k++) {
          const drop = words.slice(0, k).filter((w) => /[시군구]$/.test(w));
          used = words.slice(k).join(' ');
          hits = (await addrQuery(used)).filter((h) => drop.every((w) => !/[가-힣]/.test(h.display_name) || h.display_name.includes(w.replace(/(특별자치시|특별시|광역시|시|군|구)$/, '') || w)));
        }
        // 2) 그래도 없으면 뒤에서부터 한 단어씩 줄인다(번지, 도로를 빼고 동, 시군구 기준). 2단어 미만으로는 줄이지 않는다
        for (let k = n - 1; !hits.length && k >= 2; k--) { used = words.slice(0, k).join(' '); hits = await addrQuery(used); }
        if (!hits.length) { out.innerHTML = '<span>Address not found. Try again with only the city/county/district and town/neighborhood, or click the map directly.</span>'; return; }
        addrHits = hits;
        const h = hits[0], rank = +h.place_rank || 30, name = addrName(h.display_name);
        const missNum = num && !h.display_name.split(', ').includes(num);
        const notes = [];
        if (!q0.endsWith(used)) notes.push(`Could not find "${addrEsc(q0)}" as a whole, so the map shows "${addrEsc(used)}" instead.`);
        else if (missNum) notes.push(`Could not find number ${addrEsc(num)}, so the map shows the surrounding area (${addrEsc(name)}).`);
        if (rank < 16) {
          mapApi.focus(+h.lat, +h.lon, rank < 12 ? 9 : 11);
          notes.push(`${addrEsc(name)} is a wide area, so the map was only moved there. Click the map to choose the site.` + (site ? ' Until then, the previously selected site is still used.' : ''));
        } else {
          addrGo(h, missNum ? 15 : addrZoom(rank));
          notes.push((missNum ? '' : `Showing: ${addrEsc(name)}. `) + 'Click the map to adjust the exact location.');
        }
        // 다른 후보: 이름이 같은 후보가 있으면 첫 Results와의 거리를 붙여 구분한다
        const names = hits.map((x) => addrName(x.display_name));
        out.innerHTML = '<span>' + notes.join(' ') + '</span>' + (hits.length > 1 ? '<br>Other matches: ' + hits.slice(1).map((x, i) => {
          const nm = names[i + 1], dup = names.filter((v) => v === nm).length > 1;
          return `<button type="button" data-i="${i + 1}">${addrEsc(nm)}${dup ? ` (${addrKm(h, x)} km from the first result)` : ''}</button>`;
        }).join('') : '');
      } catch (err) {
        out.innerHTML = '<span>Could not connect to the address search service. Please click the map directly.</span>';
      } finally { addrBusy = false; }
    };
    $('#addr-res').onclick = (e) => { const b = e.target.closest('button'); const x = b && addrHits[+b.dataset.i]; if (x) { if ((+x.place_rank || 30) < 16) mapApi.focus(+x.lat, +x.lon, 11); else addrGo(x, addrZoom(+x.place_rank || 30)); } };
    $('#map-note').textContent = `Substation locations (${fmt(mapApi.meta.count)} sites) are from OpenStreetMap open data (as of ${mapApi.meta.fetched.slice(0, 4)}-${mapApi.meta.fetched.slice(4, 6)}-${mapApi.meta.fetched.slice(6)}). As this is not official KEPCO data, some may be missing or incorrect, and spare substation capacity is unknown. Actual power supply availability must be confirmed with KEPCO.`;
    mapApi.setNeed(needKv());
  } catch (e) {
    $('#map').innerHTML = '<p style="padding:20px;color:#5b6b80">Could not load the map. Please check your internet connection. The design tool below can still be used.</p>';
  }
}

// ---------------------------------------------------------------- 내보내기
function summaryText() {
  const r = result, w = WORKLOADS[state.workload];
  return [
    '[AI KOREA Data Center Build Simulator - Configuration Summary]',
    `Workload: ${w.name}`, `IT load: ${powerLabel(state.itKw)} / ${state.density}kW per rack / ${fmt(r.racks)} racks`,
    `Servers: ${r.server.name} (${r.server.model})`,
    `Aisle layout: ${CONTAIN[state.contain].name}`,
    `Cooling: ${COOLING[state.cooling].name} / Heat rejection: ${REJECT[state.reject].name} / Redundancy: ${REDUNDANCY[state.redundancy].name}`,
    `Total facility power (example): ${powerLabel(Math.round(r.facilityKw))} / PUE (example) ${fmt(r.pue, 2)} / Data hall area approx. ${fmt(r.area)}㎡`,
    `Utility service: ${r.voltage}kV, approx. ${fmt(r.mva, r.mva < 10 ? 1 : 0)}MVA, ${r.transformers} transformers / Site approx. ${fmt(r.siteArea)}㎡, ${r.buildings} building(s)`,
    r.liquid ? `Chilled water flow approx. ${fmt(r.flowLpm)} L/min, ${r.cduType} × ${r.cduUnits}` : `${r.airType} × ${r.airUnits}`,
    ...(site ? [`Candidate site: ${site.lat.toFixed(4)}°N, ${site.lon.toFixed(4)}°E${site.match ? ` / Nearest ${site.match.kv}kV substation: ${site.match.name}, approx. ${fmt(site.match.km, 1)}km straight-line` : ''}`] : []),
    ...(land && land.ok ? [`Land use (based on public map, for reference): ${landText()}`] : []),
    '※ These are rough estimates for education and consultation and do not replace actual design or quotations.',
  ].join('\n');
}
function csv() {
  const q = (s) => `"${String(s).replace(/"/g, '""')}"`; const r = result;
  const rows = [['AI KOREA Data Center Build Simulator'], ['These are rough estimates for education and consultation and do not replace actual design or quotations.'], [],
    ['Item', 'Value'], ['Workload', WORKLOADS[state.workload].name], ['IT load (kW)', state.itKw], ['Rack power density (kW)', state.density], ['Number of racks', r.racks],
    ['Servers', `${r.server.name} (${r.server.model})`], ['Cooling method', COOLING[state.cooling].name], ['Aisle layout', CONTAIN[state.contain].name], ['Heat rejection', REJECT[state.reject].name], ['Redundancy', REDUNDANCY[state.redundancy].name],
    ['Total facility power, example (kW)', Math.round(r.facilityKw)], ['Cooling power, example (kW)', Math.round(r.coolKw)], ['PUE (example)', r.pue.toFixed(2)], ['Data hall area (㎡)', Math.round(r.area)], ['Service voltage (kV)', r.voltage], ['Utility capacity (MVA)', r.mva.toFixed(1)], ['Transformers (units)', r.transformers], ['Building floor area (㎡)', Math.round(r.bldgArea)], ['Substation area (㎡)', r.subArea], ['Site area (㎡)', Math.round(r.siteArea)], ['Buildings (count)', r.buildings],
    ['Heat removed by chilled water (kW)', Math.round(r.liqKw)], ['Heat removed by air (kW)', Math.round(r.airKw)], ['Chilled water flow (L/min)', Math.round(r.flowLpm)],
    ...(land && land.ok ? [['Land use (based on public map, for reference)', landText()]] : []),
    ...(site ? [['Candidate site (latitude, longitude)', `${site.lat.toFixed(4)}, ${site.lon.toFixed(4)}`], ...site.list.map((x, i) => [`Nearest substation ${i + 1}`, `${x.name} ${x.kv}kV, ${x.km.toFixed(1)}km straight-line`])] : []), [],
    ['Category', 'Item', 'Qty', 'Unit', 'Notes'], ...r.bom.map((b) => [b.cat, b.item, b.qty, b.unit, b.note]), [],
    ['Calculation assumptions', 'Value', 'Description'], ...ASSUMPTIONS];
  const text = '﻿' + rows.map((x) => x.map(q).join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = `AIKOREA_DataCenter_Config_${powerLabel(state.itKw).replace(' ', '')}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2200); }

// ---------------------------------------------------------------- 시작
$('#cta-top').href = $('#cta-bottom').href = INQUIRY_URL;
$('#s-it').addEventListener('input', (e) => { state.itKw = toIt(+e.target.value); render(); });
$('#s-den').addEventListener('input', (e) => { state.density = +e.target.value; render(); });
// 숫자로 직접 입력: 규모는 0.05MW(50kW)~1,000MW, 밀도는 1~300kW
const typedIt = () => { const v = parseFloat($('#n-it').value) * Number($('#u-it').value); if (isFinite(v) && v > 0) { state.itKw = Math.max(50, Math.min(1000000, Math.round(v))); render(); } };
$('#n-it').addEventListener('input', typedIt); $('#u-it').addEventListener('change', typedIt);
$('#n-den').addEventListener('input', (e) => { const v = parseFloat(e.target.value); if (isFinite(v) && v > 0) { state.density = Math.max(1, Math.min(300, +v.toFixed(1))); render(); } });
$('#o-it').innerHTML = [50, 500, 5000, 30000, 100000, 300000].map((v) => `<button data-v="${v}">${powerLabel(v)}</button>`).join('');
$('#o-it').onclick = (e) => { const b = e.target.closest('button'); if (b) { state.itKw = +b.dataset.v; render(); } };
$('#modes').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return; mode = b.dataset.m; renderModes(); if (viewer) viewer.setMode(mode);
};
$('#views').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; view = b.dataset.v; renderModes(); if (viewer) viewer.setView(view); $('#vnote').textContent = state._note[view]; };
$('#b-csv').onclick = () => { csv(); toast('Saved as a CSV file. You can open it in Excel.'); };
$('#b-copy').onclick = async () => { try { await navigator.clipboard.writeText(summaryText()); toast('Configuration summary copied.'); } catch (e) { toast('Could not copy. Please check your browser permissions.'); } };
$('#assume').innerHTML = '<tr><th>Assumption</th><th>Value</th><th>Description</th></tr>' + ASSUMPTIONS.map((a) => `<tr><td>${a[0]}</td><td class="c" style="white-space:normal">${a[1]}</td><td class="c" style="white-space:normal">${a[2]}</td></tr>`).join('');
document.addEventListener('click', (e) => { const b = e.target.closest('[data-nav]'); if (!b) return; if (b.dataset.nav === 'prev') go(step - 1); else go(step === STEPS.length ? 1 : step + 1); });
// 3D 크게 보기
const setExpand = (on) => { $('.viewer').classList.toggle('max', on); $('#b-expand').textContent = on ? '✕ Close' : '⛶ Full screen'; setTimeout(() => viewer && viewer.resize(), 60); };
$('#b-expand').onclick = () => setExpand(!$('.viewer').classList.contains('max'));
addEventListener('keydown', (e) => { if (e.key === 'Escape') setExpand(false); });
$('#stepper').onclick = (e) => { const b = e.target.closest('button'); if (b && !b.disabled) go(+b.dataset.s); };
addEventListener('keydown', (e) => { if (e.target.matches('input, textarea')) return; if (e.key === 'ArrowRight' && e.altKey) go(step + 1); if (e.key === 'ArrowLeft' && e.altKey) go(step - 1); });
renderModes(); render(); go(1); startMap();
window.__planner = { get land() { return land; }, go, get step() { return step; }, get map() { return mapApi; }, get site() { return site; }, state, set, setView: (v) => { view = v; renderModes(); if (viewer) viewer.setView(v); }, get result() { return result; }, get viewer() { return viewer; }, summaryText, render };
