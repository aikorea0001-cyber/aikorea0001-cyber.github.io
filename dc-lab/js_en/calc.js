// English build of ../js/calc.js (Korean UI strings replaced). Keep in sync with ../js/calc.js.
// 데이터센터 개략 구성 계산. 화면과 분리된 순수 계산이라 node 로 검산할 수 있다(tools/test_calc.mjs).
// 모든 결과는 교육·상담용 개략 추정값이다. 실제 설계, 해석, 견적을 units체하지 않는다.
// 아래 "가정"의 단위 용량·계수는 제sets사 사양이 아니라 계산을 위한 가상 값이다. 화면에 그units로 공개한다.

export const WORKLOADS = {
  biz: { name: 'General business · Web', desc: 'Internal systems, websites, file storage', density: 8, server: 'smc-1u', cooling: 'air', it: 200 },
  cloud: { name: 'Cloud · Virtualization', desc: 'Running many services in one place', density: 15, server: 'smc-2u-hyper', cooling: 'air', it: 2000 },
  inf: { name: 'AI inference', desc: 'Serving trained AI models', density: 40, server: 'smc-hgx-b300', cooling: 'dlc', it: 5000 },
  train: { name: 'Large-scale AI training', desc: 'Training AI models on thousands of GPUs', density: 130, server: 'smc-gb300', cooling: 'dlc', it: 30000 },
};

// 서버: 이름·크기·냉각 방lot은 Supermicro 공lot 페이지 확인값(2026-11-25). 소비Power은 싣지 않는다.
export const SERVERS = {
  'smc-1u': { name: 'Supermicro 1U rackmount server', model: 'SYS-122C-TN', size: '1U', cool: 'air', variant: 'cpu1u', fit: ['biz', 'cloud'], note: 'Slimmest general-purpose server', url: 'https://www.supermicro.com/en/products/system/clouddc/1u/sys-122c-tn' },
  'smc-2u-hyper': { name: 'Supermicro 2U Hyper server', model: 'SYS-212H-TN', size: '2U', cool: 'air', variant: 'cpu2u', fit: ['biz', 'cloud', 'inf'], note: 'Highly expandable 2U server', url: 'https://www.supermicro.com/en/products/system/hyper/2u/sys-212h-tn' },
  'smc-storage': { name: 'Supermicro storage server', model: 'SSG-221E-DN2R24R', size: '2U', cool: 'air', variant: 'storage', fit: ['biz', 'cloud'], note: 'Dedicated to data storage', url: 'https://www.supermicro.com/en/products/system/storage/2u/ssg-221e-dn2r24r' },
  'smc-gpu-air': { name: 'Supermicro air-cooled GPU server', model: 'SYS-822GS-NB3RT', size: '8U', cool: 'air', variant: 'gpu', fit: ['inf', 'train'], note: '8 GPUs, fan-cooled', url: 'https://www.supermicro.com/en/products/system/gpu/8u/sys-822gs-nb3rt' },
  'smc-hgx-b300': { name: 'Supermicro HGX B300 8-GPU server (liquid-cooled)', model: 'SYS-422GS-NB3RT-ALC', size: '4U', cool: 'liquid', variant: 'hgx', fit: ['inf', 'train'], note: '8 GPUs, direct liquid cooling', url: 'https://www.supermicro.com/en/products/system/gpu/4u/sys-422gs-nb3rt-alc' },
  'smc-gb300': { name: 'Supermicro GB300 NVL72', model: 'SRS-GB300-NVL72', size: '48U rack', cool: 'liquid', variant: 'nvl72', fit: ['train'], note: '72 GPUs in a single rack, liquid cooling required', url: 'https://www.supermicro.com/en/products/rack/srs-gb300-nvl72' },
};

export const COOLING = {
  air: { name: 'Air cooling', desc: 'CRAH/FWU units blow cool air' },
  inrow: { name: 'High-density air cooling', desc: 'In-row coolers between racks cool at close range' },
  dlc: { name: 'Liquid cooling', desc: 'Coolant delivered directly to the chips (DLC + CDU)' },
};
// 통로 구성: 랙을 어떻게 마주 보게 놓고 어느 쪽 통로를 막을지
export const CONTAIN = {
  cac: { name: 'Cold aisle containment (Cold Aisle)', desc: 'Rack fronts face each other. Cool air is contained in the aisle, while hot air returns through the room.' },
  hac: { name: 'Hot aisle containment (Hot Aisle)', desc: 'Rack backs face each other. Hot air is contained in the aisle, keeping the rest of the room cool.' },
};
export const REJECT = {
  chiller: { name: 'Chiller-based', desc: 'Chillers produce chilled water' },
  dry: { name: 'Dry cooler-based', desc: 'Cools with outside air only; low water use' },
  mix: { name: 'Dry cooler + chiller backup', desc: 'Outside air normally, chillers on hot days' },
};
// 수전 전압. 기준 용량은 국내에서 일반적으로 쓰이는 구분을 단순화한 것이며, 실제 수전 방lot은 한전과 협의해 정한다.
export const VOLTAGE = {
  auto: { name: 'Auto (match the scale)', desc: 'Selects the voltage that fits total facility power' },
  '22.9': { name: '22.9kV', desc: 'Up to approx. 10MW. Supplied from a nearby distribution line' },
  '154': { name: '154kV', desc: 'Approx. 10–400MW. On-site substation required' },
  '345': { name: '345kV', desc: 'Approx. 400MW and above. Large substation required' },
};
export const EXPANSION = { 1: { name: 'No margin', desc: 'Current scale only' }, 1.5: { name: '1.5× site', desc: 'Room for future expansion' }, 2: { name: '2× site', desc: 'Room for a second construction phase' } };

export const REDUNDANCY = { N: { name: 'No redundancy (N)' }, 'N+1': { name: 'One spare unit (N+1)' }, '2N': { name: 'Full redundancy (2N)' } };

// 가정 (가상 값). 화면의 "계산 가정" 표에 그units로 표시한다.
export const A = {
  liquidCapture: 0.8,      // Heat removed by liquid cooling via chilled water의 비율
  airLimit: 25,            // 일반 Air cooling으로 감당하기 쉬운 랙당 kW
  inrowLimit: 50,          // High-density air cooling(In-row)의 랙당 kW
  crahKw: 150, fwuKw: 400, inrowKw: 40,
  cduRackKw: 250, cduRowKw: 1300,
  chillerSmallKw: 500, chillerKw: 1500, dryKw: 1000,
  upsSmallKw: 250, upsKw: 1000, genKw: 2500,
  rackArea: 2.6, supportRatio: 0.35,
  deltaT: 10,              // 냉각수 공급·환수 온도 차 (K)
  otherLoss: 0.08,         // Power 변환 손실, sets명 등
  powerFactor: 0.95, rxMargin: 0.1,           // 역률, Utility capacity 여유
  trKva: { '22.9': 2500, '154': 60000, '345': 250000 },   // Capacity per main transformer (kVA)
  subBase: { '22.9': 40, '154': 1200, '345': 5000 }, subPerTr: { '22.9': 25, '154': 400, '345': 1500 },   // 변전소 면적 = 기본 + 변압기 1units당 (㎡)
  bldgRatio: 1.6,          // 서버실 면적 units비 Building floor area (기계·Power실, 복도 포함)
  yardPerCooler: 45, yardPerGen: 50,          // 옥외 설비 1units가 차지하는 면적 (㎡)
  siteRatio: 1.8,          // 건물·설비 면적 units비 부지 (도로, 주차, 이격거리, 녹지)
};
export const ASSUMPTIONS = [
  ['Heat removed by liquid cooling via chilled water', '80%', 'The remaining 20% is removed by air (residual air-cooling load)'],
  ['Recommended limit for standard air cooling', '25kW per rack', 'Above this, consider high-density air cooling or liquid cooling'],
  ['Recommended limit for high-density air cooling (In-row)', '50kW per rack', ''],
  ['Capacity per air handling unit', 'CRAH 150kW / FWU 400kW / In-row 40kW', 'IT load of 2MW or more is calculated with FWUs'],
  ['Capacity per CDU', 'In-rack 250kW / In-row 1,300kW', 'Liquid heat load of 1MW or less is calculated with in-rack CDUs'],
  ['Capacity per heat rejection unit', 'Chiller 500kW·1,500kW / Dry Cooler 1,000kW', ''],
  ['Capacity per UPS', '250kW (under 1MW) / 1,000kW', ''],
  ['Capacity per emergency generator', '2,500kW', 'Calculated when IT load is 500kW or more'],
  ['Floor area per rack', '2.6㎡ + 35% support space', 'Including aisles'],
  ['Chilled water temperature difference (ΔT)', '10K', 'Flow = heat load ÷ (4.18 × ΔT)'],
  ['Power losses, lighting, etc.', '8% of IT load', 'For the example PUE calculation'],
  ['Utility capacity', 'Total facility power ÷ power factor 0.95 × margin 1.1', 'In MVA'],
  ['Service voltage classes', 'Up to 10MW: 22.9kV / up to 400MW: 154kV / above: 345kV', 'Simplified classification. Actual voltage is decided in consultation with KEPCO'],
  ['Capacity per main transformer', '22.9kV 2.5MVA / 154kV 60MVA / 345kV 250MVA', ''],
  ['Substation (service equipment) area', '22.9kV 40+25㎡ / 154kV 1,200+400㎡ / 345kV 5,000+1,500㎡', 'Base area + area per transformer. Rough value assuming indoor GIS'],
  ['Building floor area', 'Data hall area × 1.6', 'Includes mechanical rooms, electrical rooms and corridors. Single story assumed'],
  ['Outdoor equipment area', '45㎡ per cooling unit / 50㎡ per generator', ''],
  ['Site area', '(Building + outdoor equipment + substation) × 1.8 × expansion margin', 'Includes roads, parking, setbacks and green space'],
];

const ceil = Math.ceil;
function withRedundancy(n, r) { if (n <= 0) return 0; return r === '2N' ? n * 2 : r === 'N+1' ? n + 1 : n; }

/** input: { workload, itKw, density, server, cooling, reject, redundancy } */
export function plan(input) {
  const { itKw, density, cooling, reject, redundancy } = input;
  const server = SERVERS[input.server];
  const racks = ceil(itKw / density);
  const liquid = cooling === 'dlc';
  const liqKw = liquid ? itKw * A.liquidCapture : 0;
  const airKw = itKw - liqKw;

  // 공기 쪽 냉각 장비
  let airType, airCap;
  if (cooling === 'inrow') { airType = 'In-row cooler'; airCap = A.inrowKw; }
  else if (itKw >= 2000) { airType = 'FWU (fan wall unit)'; airCap = A.fwuKw; }
  else { airType = 'CRAH (chilled water air handler)'; airCap = A.crahKw; }
  const airBase = ceil(airKw / airCap), airUnits = withRedundancy(airBase, redundancy);

  // 액체 쪽: CDU, 매니폴드, 유량
  let cduType = null, cduBase = 0, cduUnits = 0, flowLpm = 0;
  if (liquid) {
    const row = liqKw > 1000; cduType = row ? 'In-Row CDU' : 'In-Rack CDU';
    cduBase = ceil(liqKw / (row ? A.cduRowKw : A.cduRackKw)); cduUnits = withRedundancy(cduBase, redundancy);
    flowLpm = liqKw / (4.18 * A.deltaT) * 60;
  }

  // PUE 예시
  let airF = cooling === 'inrow' ? 0.24 : 0.28 + Math.max(0, Math.min(density, A.airLimit) - 15) * 0.006;
  if (liquid) airF = 0.30;
  const liqF = reject === 'chiller' ? 0.09 : 0.05;
  if (!liquid && reject !== 'chiller') airF -= 0.02;
  const coolKw = airKw * airF + liqKw * liqF, otherKw = itKw * A.otherLoss;
  const facilityKw = itKw + coolKw + otherKw, pue = facilityKw / itKw;

  // Heat rejection 설비
  const heatKw = itKw + otherKw * 0.5;
  const chCap = itKw < 1000 ? A.chillerSmallKw : A.chillerKw;
  let chillers = 0, dry = 0;
  if (reject === 'chiller') chillers = withRedundancy(ceil(heatKw / chCap), redundancy);
  else if (reject === 'dry') dry = withRedundancy(ceil(heatKw / A.dryKw), redundancy);
  else { dry = withRedundancy(ceil((liquid ? liqKw : heatKw * 0.6) / A.dryKw), redundancy); chillers = withRedundancy(ceil((liquid ? airKw : heatKw * 0.4) / chCap), redundancy); }
  const pumps = withRedundancy(Math.max(1, ceil(heatKw / 3000)), redundancy === 'N' ? 'N' : 'N+1');

  // Power 설비
  const upsCap = itKw < 1000 ? A.upsSmallKw : A.upsKw;
  const ups = withRedundancy(ceil(itKw / upsCap), redundancy);
  const gens = itKw >= 500 ? withRedundancy(ceil(facilityKw / A.genKw), redundancy === 'N' ? 'N' : 'N+1') : 0;

  const area = racks * A.rackArea * (1 + A.supportRatio);

  // 수전(전기를 받는 설비)과 부지
  const recVoltage = facilityKw <= 10000 ? '22.9' : facilityKw <= 400000 ? '154' : '345';
  const voltage = !input.voltage || input.voltage === 'auto' ? recVoltage : String(input.voltage);
  const mva = facilityKw / A.powerFactor * (1 + A.rxMargin) / 1000;
  const trBase = ceil(mva * 1000 / A.trKva[voltage]);
  const transformers = redundancy === '2N' ? trBase * 2 : redundancy === 'N' ? trBase : trBase + 1;
  const expansion = Number(input.expansion || 1);
  const bldgArea = area * A.bldgRatio;
  const yardArea = (chillers + dry) * A.yardPerCooler + gens * A.yardPerGen;
  const subArea = A.subBase[voltage] + A.subPerTr[voltage] * transformers;
  const siteArea = (bldgArea + yardArea + subArea) * A.siteRatio * expansion;
  const buildings = Math.max(1, ceil(itKw / 40000));

  // 적합성 점검
  const checks = [];
  const add = (level, text) => checks.push({ level, text });
  if (cooling === 'air' && density > A.inrowLimit) add('bad', `${density}kW per rack cannot be cooled by air alone. Liquid cooling is required.`);
  else if (cooling === 'air' && density > A.airLimit) add('bad', `${density}kW per rack is too much for standard air cooling. Choose high-density air cooling (In-row) or liquid cooling.`);
  if (cooling === 'inrow' && density > A.inrowLimit) add('bad', `${density}kW per rack exceeds the limit of high-density air cooling. Liquid cooling is required.`);
  if (server.cool === 'liquid' && !liquid) add('bad', `${server.name} is liquid-cooled only. Change the cooling method to liquid cooling.`);
  if (server.variant === 'nvl72' && density < 100) add('warn', 'The GB300 NVL72 is a high-density product with 72 GPUs in a single rack. Setting rack power density to 100kW or more is closer to reality.');
  if (liquid && server.cool === 'air') add('warn', 'The selected server is an air-cooled model. Liquid cooling requires a liquid-cooled server.');
  if (liquid && density <= 15) add('warn', 'At this density, air cooling is simpler and more economical. Consider the burden of piping work and leak management.');
  if (liquid && reject === 'chiller') add('info', 'Liquid cooling can work with relatively warm water, so using dry coolers can further reduce cooling power.');
  if (!liquid && reject === 'dry') add('warn', 'Air cooling needs colder water, so dry coolers alone may be insufficient on hot days. Consider chiller backup.');
  if (input.contain === 'hac') add('info', 'Hot aisle containment keeps the whole room cool for a better working environment, and returns hot air at a higher temperature, which tends to improve cooling efficiency. The contained aisle gets very hot, so take care during maintenance work.');
  else if (!liquid) add('info', 'Cold aisle containment is easy to retrofit into existing server rooms. However, the room fills with hot air, so the area behind and around the racks becomes warm.');
  if (redundancy === 'N') add('warn', 'Without redundancy, a single equipment failure can bring the service down.');
  const order = ['22.9', '154', '345'];
  if (order.indexOf(voltage) < order.indexOf(recVoltage)) add('bad', `Total facility power of ${powerLabel(Math.round(facilityKw))} is too large for ${voltage}kV service. ${recVoltage}kV service and an on-site substation are required.`);
  else if (order.indexOf(voltage) > order.indexOf(recVoltage)) add('info', `This scale can also be served at ${recVoltage}kV. ${voltage}kV means a larger substation and higher cost.`);
  if (voltage !== '22.9') add('info', `${voltage}kV service takes a long time for transmission line connection and substation construction. Confirm power supply availability with KEPCO before finalizing the site.`);
  if (!server.fit.includes(input.workload)) add('info', 'The selected server is not a common choice for this workload. It is possible, but please double-check.');
  if (!checks.some((c) => c.level === 'bad') && !checks.some((c) => c.level === 'warn')) add('ok', 'The selected configuration is well matched.');
  const feasible = !checks.some((c) => c.level === 'bad');

  // 개략 자재 목록 (수량만. 가격은 싣지 않는다)
  const bom = [];
  const row = (cat, item, qty, unit, note) => { if (qty > 0) bom.push({ cat, item, qty, unit, note }); };
  row('Servers · Racks', 'Server rack', racks, 'units', `${density}kW per rack`);
  bom[bom.length] = { cat: 'Servers · Racks', item: server.name, qty: 'Per detailed design', unit: '', note: `Reference model ${server.model}, size ${server.size}. Quantity to be finalized in detailed design` };
  row('Air cooling equipment', airType, airUnits, 'units', `${airCap}kW class, ${airBase} required + spare`);
  if (liquid) {
    row('Liquid cooling', cduType, cduUnits, 'units', `${(cduType === 'In-Row CDU' ? A.cduRowKw : A.cduRackKw).toLocaleString()}kW class, ${cduBase} required + spare`);
    row('Liquid cooling', 'Rack manifold (1 supply/return set)', racks, 'sets', '1 set per rack');
    row('Liquid cooling', 'Secondary chilled water piping', 1, 'lot', `Flow approx. ${Math.round(flowLpm).toLocaleString()} L/min (ΔT ${A.deltaT}K)`);
  }
  row('Heat rejection', 'Chiller', chillers, 'units', `${chCap.toLocaleString()}kW class`);
  row('Heat rejection', 'Dry cooler', dry, 'units', `${A.dryKw.toLocaleString()}kW class`);
  row('Heat rejection', 'Circulation pump', pumps, 'units', '');
  row('Heat rejection', 'Primary chilled water piping', 1, 'lot', 'Between plant and data hall');
  row('Utility service · Substation', voltage === '22.9' ? 'Service transformer' : `Main transformer (${voltage}kV)`, transformers, 'units', `${(A.trKva[voltage] / 1000).toLocaleString()}MVA class, ${trBase} required + spare`);
  row('Utility service · Substation', voltage === '22.9' ? 'High-voltage switchgear' : `${voltage}kV GIS (gas-insulated switchgear)`, 1, 'lot', voltage === '22.9' ? '' : 'Indoor type assumed');
  row('Utility service · Substation', voltage === '22.9' ? 'Distribution line connection' : 'Transmission line connection', 1, 'lot', `Utility capacity approx. ${mva.toFixed(mva < 10 ? 1 : 0)}MVA. Subject to KEPCO consultation`);
  row('Power', 'UPS', ups, 'units', `${upsCap.toLocaleString()}kW class`);
  row('Power', 'Emergency generator', gens, 'units', `${A.genKw.toLocaleString()}kW class`);
  row('Power', 'Switchboard · PDU', 1, 'lot', '');

  return { racks, liqKw, airKw, airType, airCap, airBase, airUnits, cduType, cduBase, cduUnits, flowLpm, coolKw, otherKw, facilityKw, pue, heatKw, chillers, dry, pumps, ups, gens, area, voltage, recVoltage, mva, trBase, transformers, expansion, bldgArea, yardArea, subArea, siteArea, buildings, checks, feasible, bom: bom.filter((b) => b.qty !== null), server, liquid };
}

export function fmt(v, d = 0) { return Number(v).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }); }
export function powerLabel(kw) { return kw >= 1000 ? `${fmt(kw / 1000, kw % 1000 ? 1 : 0)} MW` : `${fmt(kw)} kW`; }
