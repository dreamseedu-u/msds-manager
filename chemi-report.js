/*
 * CHEM-i 근로자용 / 관리자용 A4 세로 1장 출력물 생성
 * - 공단 원본 2장(C·H·E·M)을 1장으로 재배치 (단순 축소 아님)
 * - 입력된 안전정보는 임의로 빼지 않고 모두 출력
 * - 공단 홍보문구·기관 로고 대신 INCERASOLUTION 로고와 정보보안팀 표기
 */
(function (root) {
  'use strict';

  var GHS = {
    GHS01: '폭발성', GHS02: '인화성', GHS03: '산화성', GHS04: '고압가스', GHS05: '부식성',
    GHS06: '급성독성', GHS07: '경고(자극성 등)', GHS08: '건강유해성', GHS09: '수생환경유해성'
  };

  // GHS 그림문자 (빨간 마름모 + 단순화한 기호). 참고자료용이며 법정 경고표지 원본을 대체하지 않음
  var SYMBOL = {
    GHS01: '<circle cx="50" cy="56" r="13"/><path d="M50 22v12M28 34l9 9M72 34l-9 9M24 56h11M76 56H65M32 76l8-7M68 76l-8-7" stroke="#000" stroke-width="5" fill="none"/>',
    GHS02: '<path d="M50 20c4 12 18 18 15 34-2 10-8 16-15 16s-15-6-15-16c0-9 6-12 8-20 3 6 3 10 7 12 2-8-3-16 0-26z"/><rect x="28" y="72" width="44" height="5"/>',
    GHS03: '<circle cx="50" cy="62" r="11" fill="none" stroke="#000" stroke-width="5"/><path d="M50 20c3 9 13 13 11 25-1 6-6 9-11 9s-10-3-10-9c0-6 4-9 6-14 2 4 2 6 4 7 1-6-2-12 0-18z"/><rect x="30" y="76" width="40" height="4"/>',
    GHS04: '<rect x="26" y="44" width="48" height="20" rx="10"/><rect x="72" y="49" width="8" height="10"/>',
    GHS05: '<path d="M30 26l10 4-6 14-10-4zM58 26l10 4-6 14-10-4z"/><circle cx="31" cy="52" r="3"/><circle cx="58" cy="52" r="3"/><rect x="24" y="64" width="22" height="6"/><path d="M52 60h24v10H52z"/><path d="M62 70v6" stroke="#000" stroke-width="4"/>',
    GHS06: '<circle cx="50" cy="42" r="15"/><circle cx="44" cy="40" r="4" fill="#fff"/><circle cx="56" cy="40" r="4" fill="#fff"/><path d="M30 62l40 14M70 62L30 76" stroke="#000" stroke-width="6"/>',
    GHS07: '<rect x="45" y="24" width="10" height="36" rx="3"/><circle cx="50" cy="70" r="6"/>',
    GHS08: '<circle cx="50" cy="30" r="9"/><path d="M30 76c0-22 8-34 20-34s20 12 20 34z"/><path d="M50 50l3 8h8l-6 5 2 8-7-5-7 5 2-8-6-5h8z" fill="#fff"/>',
    GHS09: '<path d="M30 42l8-16 8 16zM34 42h8v20h-8z"/><path d="M48 66c6-8 18-8 24 0-6 8-18 8-24 0zM72 66l6-5v10z"/><rect x="24" y="72" width="28" height="3"/>'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function list(a) { return (Array.isArray(a) ? a : []).filter(function (x) { return String(x || '').trim(); }); }
  function pictogram(code) {
    if (!SYMBOL[code]) return '';
    return '<figure class="ghs"><svg viewBox="0 0 100 100" aria-label="' + esc(GHS[code]) + '"><polygon points="50,4 96,50 50,96 4,50" fill="#fff" stroke="#e30613" stroke-width="7"/>' +
      SYMBOL[code] + '</svg><figcaption>' + esc(GHS[code]) + '</figcaption></figure>';
  }
  function bullets(items, cls) {
    items = list(items);
    return items.length ? '<ul class="' + (cls || '') + '">' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<p class="none">자료 없음</p>';
  }
  function sec(letter, title, en, body) {
    return '<section class="cs cs-' + letter + '"><div class="cs-h"><b class="lt">' + letter + '</b><span class="tt">' + title +
      '</span><span class="en"><em>' + en.charAt(0) + '</em>' + esc(en.slice(1)) + '</span></div>' + body + '</section>';
  }

  /*
   * r: MSDS 레코드, mode: 'worker' | 'admin'
   * opts: { printed: 'YYYY-MM-DD', logoSrc: 'logo.png', team: '정보보안팀' }
   */
  // 관리대장 기본 정보 → 공단 양식 칸 (공단 PDF 항목이 비어 있을 때 사용)
  var LEGAL_TEXT = { mgmt: '관리대상유해물질', measure: '작업환경측정대상물질', exam: '특수건강진단대상물질', special: '특별관리물질',
    permit: '허가대상물질', limit: '허용기준설정물질', banned: '제조등금지물질' };
  var PPE_TEXT = [['resp', '방독마스크'], ['eye', '보안경'], ['glove', '내화학장갑'], ['body', '보호복']];
  function fromRegister(r) {
    var comps = Array.isArray(r.components) ? r.components : [];
    var main = comps.filter(function (c) { return c && c.cas; })[0] || comps[0] || {};
    var legal = r.legal || {}, pf = r.ppe_flags || {};
    var regList = Object.keys(LEGAL_TEXT).filter(function (k) { return legal[k]; }).map(function (k) { return LEGAL_TEXT[k]; });
    var ppeList = PPE_TEXT.filter(function (x) { return pf[x[0]]; }).map(function (x) { return x[1]; });
    var hasLegal = Object.keys(legal).length > 0 || Object.keys(pf).length > 0;
    return Object.assign({}, r, {
      name_kr: r.name_kr || r.product, name_en: r.name_en || (r.model && r.model !== r.product ? r.model : ''),
      cas_no: main.cas || r.cas_no || '',
      aliases: list(r.aliases).length ? r.aliases : comps.map(function (c) { return c.name; }).filter(function (n) { return n && n !== (r.name_kr || r.product); }),
      // 관리대장 물질종류·보호구 ●가 기준 (●가 하나도 없을 때만 예전 문구 사용)
      reg_osh: regList.length ? regList.join(', ') : (r.reg_osh || (hasLegal ? '해당없음' : '')),
      ppe: ppeList.length ? ppeList.join(', ') : (r.ppe || '')
    });
  }

  // 출력 전에 비어 있는 공단 양식 항목 확인
  var REQUIRED = [['summary', '요약 문구'], ['state', '상태'], ['hazard_classes', '유해성·위험성 분류'], ['health', '건강영향'],
    ['exposure', '노출 감소 방법'], ['spill', '누출사고 대처방법'], ['aid_eye', '응급조치']];
  function missingFields(r, mode) {
    r = fromRegister(r);
    var req = REQUIRED.slice();
    req.push(mode === 'admin' ? ['handling', '취급방법'] : ['handling_short', '취급방법']);
    req.push(mode === 'admin' ? ['storage', '저장방법'] : ['storage_short', '저장방법']);
    if (mode === 'admin') req.push(['fire', '폭발·화재 대처방법']);
    return req.filter(function (x) {
      var v = r[x[0]];
      if (x[0] === 'handling' || x[0] === 'handling_short') v = list(r.handling).concat(list(r.handling_short));
      if (x[0] === 'storage' || x[0] === 'storage_short') v = list(r.storage).concat(list(r.storage_short));
      return Array.isArray(v) ? !v.length : !String(v || '').trim();
    }).map(function (x) { return x[1]; });
  }

  // 사내 제품 정보 한 줄 (공단 양식 본문은 그대로, 제목 아래에만 표시)
  function prodLine(r) {
    var use = [r.process, r.purpose].filter(Boolean);
    var parts = [
      r.product ? ['제품명', r.product] : null,
      r.manufacturer ? ['제조사', r.manufacturer] : null,
      r.code ? ['ERP 번호', r.code] : null,
      use.length ? ['사용처', use[0] + (use[1] ? '(' + use[1] + ')' : '')] : null
    ].filter(Boolean);
    return parts.length ? '<p class="prodline">' + parts.map(function (p) { return '<b>' + p[0] + '</b> ' + esc(p[1]); }).join('<span class="sep">·</span>') + '</p>' : '';
  }

  function buildChemi(r, mode, opts) {
    opts = opts || {};
    r = fromRegister(r);
    var admin = mode === 'admin';
    var health = (Array.isArray(r.health) ? r.health : []).filter(function (h) { return h && (h.k || h.d); });
    var handling = admin ? (list(r.handling).length ? r.handling : r.handling_short) : (list(r.handling_short).length ? r.handling_short : r.handling);
    var storage = admin ? (list(r.storage).length ? r.storage : r.storage_short) : (list(r.storage_short).length ? r.storage_short : r.storage);
    var phys = [['끓는점', r.bp], ['인화점', r.fp], ['증기압', r.vp], ['비중', r.sg]];
    var aid = [['eye', '눈에 들어갔을 때', r.aid_eye], ['skin', '피부에 접촉했을 때', r.aid_skin], ['inh', '흡입했을 때', r.aid_inhale], ['ing', '먹었을 때', r.aid_ingest]];

    var C = sec('C', '어떤 물질일까요?', 'Component and Content',
      '<div class="c-grid"><table class="kv">' +
        '<tr><th>CAS No.</th><td>' + esc(r.cas_no) + (r.un_no ? ' <span class="sub">/ ' + esc(r.un_no) + '</span>' : '') + '</td></tr>' +
        '<tr><th>유사명</th><td>' + esc(list(r.aliases).join(', ')) + '</td></tr>' +
        '<tr><th>상태</th><td>' + esc(r.state) + '</td></tr></table>' +
        '<table class="phys"><tr>' + phys.map(function (p) { return '<th>' + p[0] + '</th>'; }).join('') + '</tr><tr>' +
        phys.map(function (p) { return '<td>' + esc(p[1] || '-') + '</td>'; }).join('') + '</tr></table>' +
      '</div><div class="haz"><div class="lbl">유해성·위험성</div><div class="pics">' +
        (r.ghs_img ? '<img class="ghsimg" src="' + esc(r.ghs_img) + '" alt="GHS 그림문자(공단 원본)">' : list(r.ghs).map(pictogram).join('')) + '</div>' +
        bullets(r.hazard_classes, 'diamond') + '</div>');

    var H = sec('H', '주의사항은 무엇일까요?', 'Hazard and Storage',
      '<div class="row"><div class="rl">건강영향</div><div class="health">' +
        (health.length ? health.map(function (h, i) {
          return '<div class="hi">' + (h.img ? '<img class="kimg" src="' + esc(h.img) + '" alt="' + esc(h.k || '건강영향') + '">' : '<b class="k k' + (i % 4) + '">' + esc(h.k) + '</b>') + '<span>' + esc(h.d) + '</span></div>';
        }).join('') : '<p class="none">자료 없음</p>') + '</div></div>' +
      '<div class="two"><div class="row"><div class="rl">취급방법</div>' + bullets(handling) + '</div>' +
      '<div class="row"><div class="rl">저장방법</div>' + bullets(storage) + '</div></div>');

    var E = sec('E', '어떻게 노출을 감소시킬 수 있을까요?', 'Exposure control and PPE',
      '<div class="two"><div>' + bullets(r.exposure, 'check') + '</div><div>' +
        '<div class="box"><b>개인보호구</b> ' + esc(r.ppe || '자료 없음') + '</div>' +
        (admin ? '<div class="box reg"><b>규제현황</b><table class="kv sm">' +
          '<tr><th>산업안전보건법</th><td>' + esc(r.reg_osh || '-') + '</td></tr>' +
          '<tr><th>화학물질관리법</th><td>' + esc(r.reg_chem || '-') + '</td></tr>' +
          '<tr><th>위험물안전관리법</th><td>' + esc(r.reg_dang || '-') + '</td></tr></table></div>' : '') +
      '</div></div>');

    var M = sec('M', '사고 시 대응은 어떻게 할까요?', 'Management of Emergency',
      '<div class="row"><div class="rl">누출사고<br>대처방법</div>' + bullets(r.spill) + '</div>' +
      (admin ? '<div class="row"><div class="rl">폭발·화재<br>대처방법</div>' + bullets(r.fire) + '</div>' : '') +
      '<div class="row"><div class="rl">응급조치<br>요령</div><div class="aid">' + aid.map(function (a) {
        return '<div class="ai"><b>' + a[1] + '</b><span>' + esc(a[2] || '자료 없음') + '</span></div>';
      }).join('') + '</div></div>');

    // 로고 파일이 확인된 경우에만 이미지, 없으면 글자 표기 (비율 유지: 높이 고정·너비 자동)
    var logo = '<span class="logo">' + (opts.logoOk ? '<img src="' + esc(opts.logoSrc) + '" alt="INCERASOLUTION">' : '<b class="logotext">INCERASOLUTION</b>') + '</span>';

    return '<div class="chemi page ' + (admin ? 'admin' : 'worker') + '">' +
      '<header class="ch-top">' + logo + '<span class="aud">' + (admin ? '관리자용' : '근로자용') + '</span>' +
        '<div class="ttl"><h1>' + esc(r.name_kr) + '</h1><p>' + esc(r.name_en) + '</p></div></header>' +
      prodLine(r) +
      (r.summary ? '<p class="summary">' + esc(r.summary) + '</p>' : '') +
      '<p class="must">- 아래의 필수정보 4가지(C·H·E·M)는 반드시 확인하고 사용하세요! -</p>' +
      C + H + E + M +
      '<footer class="ch-foot"><span>출처: ' + esc(r.source || '안전보건공단 화학물질정보(CHEM-i)') + ' · 공단 개정일 ' + esc(r.kosha_revision || '-') +
        ' · 출력일 ' + esc(opts.printed || '') + '</span>' +
        '<span class="team">INCERASOLUTION ' + esc(opts.team || '정보보안팀') + '</span></footer>' +
      '<p class="disc">본 자료는 공단 참고자료를 재배치한 사내 교육·게시용이며, 제조사 MSDS 및 법정 경고표지를 대체하지 않습니다.</p>' +
    '</div>';
  }

  var api = { buildChemi: buildChemi, GHS: GHS, fromRegister: fromRegister, missingFields: missingFields };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChemiReport = api;
})(this);
