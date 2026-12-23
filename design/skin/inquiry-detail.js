/* 견적문의: Supermicro 서버, DC 액체냉각 솔루션을 고르면 견적에 필요한 정보를 추가로 받는다.
   구분이 '견적 문의'면 필수 항목을 검사하고, '제품 문의'면 모두 선택 입력, 기술 문의와 전화 상담은 표시하지 않는다.
   입력값은 문의 내용 뒤에 붙어 담당자 메일로 전달된다(메일 속 항목 이름은 항상 한국어).
   항목을 바꾸려면 아래 SERVER, COOLING 만 고친다. need: 1 = 필수, when: [항목, 선택 번호들] = 그 답을 골랐을 때만 표시 */
(() => {
  const form = document.getElementById("inqForm"), root = document.getElementById("inqDetail");
  if (!form || !root) return;
  const en = document.documentElement.lang === "en" || location.pathname.startsWith("/en/");
  const t = pair => Array.isArray(pair) ? pair[en ? 1 : 0] : pair;

  const SERVER = [
    {title: ["제품과 도입 계획", "Product and schedule"], items: [
      {k: "model", need: 1, wide: 1, label: ["희망 모델과 사양", "Model and specifications"], ph: ["예: HGX B300 8-GPU, 메모리 2TB, NVMe 30TB (정해지지 않았으면 미정)", "e.g. HGX B300 8-GPU, 2 TB memory, 30 TB NVMe (or 'undecided')"]},
      {k: "qty", need: 1, label: ["수량", "Quantity"], ph: ["예: 10대", "e.g. 10 units"]},
      {k: "when", need: 1, label: ["도입 희망 시기", "Target delivery"], opts: [["1개월 이내", "Within 1 month"], ["3개월 이내", "Within 3 months"], ["6개월 이내", "Within 6 months"], ["1년 이내", "Within 1 year"], ["미정", "Undecided"]]},
      {k: "phase", label: ["단계별 도입 계획", "Phased rollout plan"], ph: ["예: 1차 20대, 2차 80대", "e.g. 20 units first, then 80"]},
      {k: "budget", label: ["예산 또는 자금 조달 계획", "Budget or funding plan"], ph: ["가능한 범위에서 적어 주세요", "As far as you can share"]}
    ]},
    {title: ["회사 정보", "Company information"], items: [
      {k: "ceo", need: 1, label: ["대표자 성함", "Name of representative (CEO)"]},
      {k: "tel", need: 1, type: "tel", label: ["회사 대표 전화번호", "Company main phone number"]},
      {k: "hq", need: 1, label: ["본사 소재 국가", "Country of headquarters"], ph: ["예: 대한민국", "e.g. Republic of Korea"]},
      {k: "web", label: ["홈페이지", "Website"], ph: ["있는 경우", "If available"]},
      {k: "parent", need: 1, label: ["모회사", "Parent company"], opts: [["없음", "None"], ["있음", "Yes"]]},
      {k: "parentInfo", need: 1, when: ["parent", [2]], label: ["모회사, 최종 모회사의 이름과 본사 국가", "Parent and ultimate parent: names and HQ countries"]}
    ]},
    {title: ["최종 사용자와 사용 목적", "End user and purpose"], items: [
      {k: "user", need: 1, label: ["서버를 실제로 사용할 회사", "Who will use the servers"], opts: [["문의하신 회사가 직접 사용", "Our company"], ["다른 회사가 사용", "Another company"]]},
      {k: "userName", need: 1, when: ["user", [2]], label: ["최종 사용 회사 이름", "End user company name"]},
      {k: "userAddr", need: 1, when: ["user", [2]], label: ["최종 사용 회사 주소", "End user address"]},
      {k: "userRel", need: 1, when: ["user", [2]], label: ["문의하신 회사와의 관계", "Relationship to your company"], ph: ["예: 고객사, 계열사", "e.g. customer, affiliate"]},
      {k: "userParent", need: 1, when: ["user", [2]], label: ["최종 사용 회사의 본사 국가와 모회사", "End user's HQ country and parent company"], ph: ["모회사가 없으면 본사 국가만", "HQ country only if there is no parent"]},
      {k: "purpose", need: 1, wide: 1, label: ["사용 목적(프로젝트)", "Purpose or project"], ph: ["예: 자체 AI 모델 학습", "e.g. training our own AI models"]},
      {k: "service", need: 1, label: ["사용 방식", "How the servers will be used"], opts: [["자체 사용", "Internal use only"], ["클라우드 등 제3자에게 서비스 제공", "Service to third parties (cloud, etc.)"], ["미정", "Undecided"]]},
      {k: "customers", need: 1, when: ["service", [2]], label: ["주요 고객의 국가", "Countries of main customers"]},
      {k: "remote", need: 1, when: ["service", [2]], label: ["해외 기업의 원격 사용", "Remote use by foreign companies"], opts: [["없음", "No"], ["있음", "Yes"], ["미정", "Undecided"]]}
    ]},
    {title: ["설치 장소", "Installation site"], items: [
      {k: "site", need: 1, label: ["설치 장소", "Installation site"], opts: [["정해져 있음 (데이터센터, 자사 전산실 등)", "Decided (data center, own server room, etc.)"], ["미정, 데이터센터 상면도 함께 문의", "Not decided, also asking about data center space"]]},
      {k: "siteAddr", need: 1, when: ["site", [1]], label: ["데이터센터(시설) 이름과 주소", "Facility name and address"]},
      {k: "region", need: 1, when: ["site", [2]], label: ["희망 지역", "Preferred region"], ph: ["예: 수도권", "e.g. Seoul area"]},
      {k: "moveIn", need: 1, when: ["site", [2]], label: ["입주 희망 시기", "Preferred move-in date"], ph: ["예: 2027년 3월", "e.g. March 2027"]}
    ]}
  ];

  const COOLING = [
    {title: ["프로젝트", "Project"], items: [
      {k: "region", need: 1, label: ["설치 국가와 지역", "Installation country and region"], ph: ["예: 경기도 평택 / 미국 텍사스주", "e.g. Texas, USA"]},
      {k: "mw", label: ["단계별 IT 용량(MW)", "IT capacity by phase (MW)"], ph: ["예: 1단계 5MW, 2단계 10MW", "e.g. Phase 1: 5 MW, Phase 2: 10 MW"]},
      {k: "gpu", label: ["GPU 서버 모델", "GPU server model"], ph: ["예: HGX B300, GB300 NVL72", "e.g. HGX B300, GB300 NVL72"]},
      {k: "density", label: ["랙당 전력 밀도(kW/rack)", "Power density (kW/rack)"], ph: ["예: 130kW", "e.g. 130 kW"]}
    ]},
    {title: ["공급 범위와 사양", "Scope and specifications"], items: [
      {k: "scope", need: 1, wide: 1, label: ["공급 범위", "Scope of supply"], opts: [["CDU 단품", "CDU only"], ["냉각 모듈", "Cooling module"], ["냉각, IT, 전력 모듈 포함", "Cooling, IT and power modules"], ["미정, 상담 필요", "Undecided, need advice"]]},
      {k: "cduType", label: ["CDU 형식", "CDU type"], opts: [["인로우(In-row)", "In-row"], ["인랙(In-rack)", "In-rack"], ["미정", "Undecided"]]},
      {k: "cduKw", label: ["CDU 대당 용량(kW)과 수량", "CDU capacity per unit (kW) and quantity"], ph: ["예: 1,350kW 4대", "e.g. 1,350 kW x 4"]},
      {k: "redundancy", label: ["이중화 기준", "Redundancy"], ph: ["예: N+1", "e.g. N+1"]},
      {k: "primary", label: ["1차측 공급 온도와 ΔT", "Primary side supply temperature and ΔT"], ph: ["건물 냉수 쪽", "Facility water side"]},
      {k: "secondary", label: ["2차측 공급 온도와 ΔT", "Secondary side supply temperature and ΔT"], ph: ["서버로 들어가는 냉각수 쪽", "Coolant supplied to the servers"]},
      {k: "cert", label: ["요구 인증, 원산지 제한", "Certifications and origin restrictions"], ph: ["예: UL 필요, 원산지 제한 없음", "e.g. UL required, no origin restriction"]}
    ]},
    {title: ["일정과 미팅", "Schedule and meeting"], items: [
      {k: "order", label: ["CDU 발주 예정 시기", "Planned CDU order date"], ph: ["예: 2027년 3월", "e.g. March 2027"]},
      {k: "delivery", label: ["현장 납품 희망 시기", "Required delivery date on site"], ph: ["예: 2027년 8월", "e.g. August 2027"]},
      {k: "meeting", label: ["화상회의 가능 일정 (2~3개)", "Available times for a video call (2 or 3)"], ph: ["예: 1/5 오전, 1/7 오후", "e.g. Jan 5 AM, Jan 7 PM (with time zone)"]},
      {k: "nda", label: ["NDA 체결", "NDA"], opts: [["필요 없음", "Not needed"], ["상세 협의 전에 필요", "Needed before detailed discussion"]]}
    ]}
  ];

  const esc = s => s.replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  const PANELS = [
    {key: "server", area: /Supermicro/, groups: SERVER, title: ["Supermicro 서버 견적 정보", "Supermicro server quote information"], guide: [
      ["일부 고성능 GPU 서버는 미국 수출통제(EAR) 대상이라 공급 전에 제조사 심사를 거칩니다. 아래 정보를 함께 주시면 견적 검토를 바로 시작할 수 있습니다.", "Some high-performance GPU servers are subject to U.S. export controls (EAR) and need a manufacturer review before supply. With the information below we can start on your quote right away."],
      ["국내에 설치되는 서버에 한해 공급합니다.", "We supply servers for installation in Korea only."],
      ["회사, 최종 사용자, 사용 목적 정보는 수출통제 심사에 필요한 범위에서 제조사(Supermicro, NVIDIA)에 제공될 수 있습니다. 개인정보를 제공해야 할 때는 따로 동의를 받습니다.", "Company, end user and purpose information may be shared with the manufacturers (Supermicro, NVIDIA) as far as the export control review requires. If personal information has to be shared, we will ask for your separate consent."]
    ]},
    {key: "cooling", area: /냉각|Cooling/, groups: COOLING, title: ["DC 액체냉각 검토 정보", "DC liquid cooling project information"], guide: [
      ["아래 내용을 함께 주시면 사양과 견적 검토를 바로 시작할 수 있습니다.", "With the information below we can start reviewing specifications and pricing right away."],
      ["아직 정해지지 않은 항목은 비워 두셔도 됩니다.", "You can leave undecided items blank."]
    ]}
  ];
  const kinds = [...form.querySelectorAll("input[name=kind]")];
  const kind = () => kinds.findIndex(r => r.checked); /* 0 견적, 1 제품, 2 기술, 3 전화 상담 */
  const id = (p, i) => `inqEx_${p.key}_${i.k}`;
  const el = (p, k) => document.getElementById(`inqEx_${p.key}_${k}`);
  const items = p => p.groups.flatMap(g => g.items);
  const active = p => kind() < 2 && p.area.test(form.elements.biz.value);
  const shown = (p, i) => active(p) && (!i.when || i.when[1].includes(el(p, i.when[0]).selectedIndex));

  const control = (p, i) => i.opts
    ? `<select id="${id(p, i)}"><option value="">${en ? "Select" : "선택"}</option>${i.opts.map(o => `<option>${esc(t(o))}</option>`).join("")}</select>`
    : `<input type="${i.type || "text"}" id="${id(p, i)}" maxlength="300" placeholder="${esc(t(i.ph || ""))}">`;
  root.innerHTML = `<style>
#inqDetail .ex { margin: 0 0 32px; padding: 26px 26px 4px; border: 1px solid #cfd8ea; border-top: 2px solid #083291; background: #f7f9fd; }
#inqDetail [hidden] { display: none !important; }
#inqDetail h4 { margin: 0 0 10px; }
#inqDetail .guide { margin: 0 0 26px; padding: 0 0 0 18px; font-size: 14px; line-height: 1.8; color: #444; word-break: keep-all; }
#inqDetail .guide li { list-style: disc; }
#inqDetail h5 { margin: 0 0 18px; padding-top: 20px; border-top: 1px solid #dbe2f0; font-size: 16px; font-weight: 700; color: #083291; }
#inqDetail .row { gap: 22px 40px; }
#inqDetail .wide { grid-column: 1 / -1; }
#inqDetail label.lb { word-break: keep-all; }
@media (max-width: 640px) { #inqDetail .ex { padding: 20px 14px 2px; } }
</style>` + PANELS.map(p => `<div class="ex" data-panel="${p.key}" hidden><h4>${esc(t(p.title))}</h4>
<ul class="guide">${p.guide.map(x => `<li>${esc(t(x))}</li>`).join("")}</ul>
${p.groups.map(g => `<h5>${esc(t(g.title))}</h5><div class="row">${g.items.map(i =>
    `<div data-item="${i.k}"${i.wide ? ' class="wide"' : ""}><label class="lb" for="${id(p, i)}">${esc(t(i.label))}</label>${control(p, i)}</div>`).join("")}</div>`).join("")}</div>`).join("");

  const file1 = form.querySelector('label[for="inqFile1"]'), file1Text = file1.textContent;
  function sync() {
    PANELS.forEach(p => {
      const on = active(p);
      root.querySelector(`[data-panel="${p.key}"]`).hidden = !on;
      if (p.key === "server") file1.textContent = on ? (en ? "Business registration certificate (attachment 1)" : "사업자등록증 사본 (첨부파일1, 해외 법인은 법인 등록 서류)") : file1Text;
      items(p).forEach(i => {
        const show = shown(p, i), box = el(p, i.k), need = show && !!i.need && kind() === 0;
        box.parentNode.hidden = !show;
        box.previousElementSibling.classList.toggle("req", need);
        /* 페이지의 필수 항목 검사는 data-req 가 있는 칸만 본다 */
        if (need) box.setAttribute("data-req", t(i.label));
        else { box.removeAttribute("data-req"); box.classList.remove("bad"); }
      });
    });
  }
  form.addEventListener("change", sync);

  /* 메일에 붙일 글. 해당 분야가 아니거나 적은 내용이 없으면 빈 글자 */
  window.aikInquiryDetail = target => {
    const p = target === form && PANELS.find(active);
    if (!p || !items(p).some(i => shown(p, i) && el(p, i.k).value.trim())) return "";
    return `\n\n━━ ${p.title[0]} ━━` + p.groups.map(g => `\n\n■ ${g.title[0]}\n` + g.items.filter(i => shown(p, i)).map(i =>
      `- ${i.label[0]}: ${el(p, i.k).value.trim() || "(미기재)"}`).join("\n") +
      (g.title[0] === "회사 정보" ? `\n- 사업자등록증: ${form.elements.file1.files.length ? "첨부함" : "첨부 안 함"}` : "")).join("");
  };

  /* 서버, 냉각 페이지에서 넘어오면 분야를 미리 골라 둔다 */
  const from = PANELS.find(p => p.key === new URLSearchParams(location.search).get("area"));
  if (from && !form.elements.biz.value) form.elements.biz.value = [...form.elements.biz.options].find(o => from.area.test(o.value)).value;
  sync();
})();
