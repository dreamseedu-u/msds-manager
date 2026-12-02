/*
 * 기존 엑셀 대장 불러오기
 *  - MSDS 관리대장 (관리번호/Code, 제품명, 구성성분, 물질종류 ●, 보호구 ● …) → 제품
 *  - 시유효성 자재 관리대장 (제품명, 모델명, DOE, 상태, 비고 …) → 제품 아래 입고분(Lot)
 *  시효성 자재에 있는데 MSDS 대장에 없는 자재는 새 제품으로 등록 (MSDS 미확보 표시)
 * 입력: 시트를 2차원 배열(행×열)로 바꾼 값. 브라우저에서는 SheetJS(XLSX)로 읽음
 */
(function (root) {
  'use strict';
  var C = root.MSDSCore || (typeof require !== 'undefined' ? require('./msds-core.js') : null);

  function key(v) { return String(v == null ? '' : v).replace(/[\s.·\n\r]/g, '').toLowerCase(); }
  function text(v) { return v instanceof Date ? C.toIsoDate(v) : String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
  function mark(v) { return /^[●○◎◯ovy✓✔]$/i.test(text(v)); }
  function blankDash(v) { var t = text(v); return t === '-' ? '' : t; }
  function content(v) {
    if (typeof v === 'number') return v <= 1 ? Math.round(v * 1000) / 10 + '%' : String(v);
    return blankDash(v);
  }

  function findRow(rows, test) {
    for (var i = 0; i < Math.min(rows.length, 40); i++) if (test((rows[i] || []).map(key))) return i;
    return -1;
  }

  function detect(rows) {
    if (findRow(rows, function (r) { return r.indexOf('code') >= 0; }) >= 0 && findRow(rows, function (r) { return r.indexOf('cas번호') >= 0; }) >= 0) return 'msds';
    if (findRow(rows, function (r) { return r.indexOf('doe') >= 0 && r.some(function (k) { return k.indexOf('모델명') === 0; }); }) >= 0) return 'shelf';
    return '';
  }

  // ---- MSDS 관리대장 ----
  function parseMsds(rows) {
    var sub = findRow(rows, function (r) { return r.indexOf('code') >= 0; });
    var main = rows[sub - 1] || [], subRow = rows[sub] || [];
    var MAP = {
      'no': 'no', 'code': 'code', '사용처(공정)': 'process', '사용용도': 'purpose', '제품명': 'product', '제조사': 'manufacturer',
      '제개정일자': 'rev_date', '제개정주요내용': 'rev_note', '화학물질명': 'c_name', 'cas번호': 'c_cas', '함유량': 'c_content',
      '단위': 'unit', '수량': 'qty', '사용빈도': 'freq'
    };
    C.LEGAL.forEach(function (x) { MAP[key(x[1])] = 'L_' + x[0]; });
    C.PPE.forEach(function (x) { MAP[key(x[1])] = 'P_' + x[0]; });
    var cols = {}, last = 0, width = Math.max(main.length, subRow.length);
    for (var c = 0; c < width; c++) {
      var f = MAP[key(subRow[c])] || MAP[key(main[c])];
      if (f && cols[f] == null) { cols[f] = c; last = Math.max(last, c); }
    }
    if (cols.product == null) throw new Error('MSDS 관리대장에서 "제품명" 칸을 찾지 못했습니다.');
    var noteCol = last + 1, out = [];
    for (var i = sub + 1; i < rows.length; i++) {
      var row = rows[i] || [], get = function (f) { return cols[f] == null ? '' : row[cols[f]]; };
      if (!text(get('product'))) continue;
      var r = {
        code: text(get('code')), process: text(get('process')), purpose: text(get('purpose')), product: text(get('product')),
        manufacturer: text(get('manufacturer')), rev_date: C.toIsoDate(get('rev_date')), rev_note: text(get('rev_note')),
        unit: blankDash(get('unit')), qty: blankDash(get('qty')), freq: blankDash(get('freq')), note: text(row[noteCol]),
        components: [], lots: [], legal: {}, ppe_flags: {}
      };
      var comp = { name: text(get('c_name')), cas: text(get('c_cas')), content: content(get('c_content')) };
      if (comp.name || comp.cas || comp.content) r.components.push(comp);
      C.LEGAL.forEach(function (x) { if (mark(get('L_' + x[0]))) r.legal[x[0]] = true; });
      C.PPE.forEach(function (x) { if (mark(get('P_' + x[0]))) r.ppe_flags[x[0]] = true; });
      out.push(r);
    }
    return out;
  }

  // ---- 시유효성 자재 관리대장 ----
  function parseShelf(rows) {
    var h = findRow(rows, function (r) { return r.indexOf('doe') >= 0; });
    var head = (rows[h] || []).map(key), col = function (pred) { for (var c = 0; c < head.length; c++) if (pred(head[c])) return c; return -1; };
    var cols = {
      category: col(function (k) { return k === '제품명'; }), model: col(function (k) { return k.indexOf('모델명') === 0; }),
      waste: col(function (k) { return k.indexOf('폐기물') === 0; }), manufacturer: col(function (k) { return k === '제조사'; }),
      stock: col(function (k) { return k.indexOf('단위') === 0; }), made_date: col(function (k) { return k.indexOf('구입') === 0 || k.indexOf('제조일') >= 0; }),
      doe: col(function (k) { return k === 'doe'; }), status: col(function (k) { return k === '상태'; }), note: col(function (k) { return k === '비고'; })
    };
    var out = [];
    for (var i = h + 1; i < rows.length; i++) {
      var row = rows[i] || [], g = function (f) { return cols[f] < 0 ? '' : row[cols[f]]; };
      if (!text(g('category')) && !text(g('model'))) continue;
      var parts = text(g('note')).split('|').map(function (s) { return s.trim(); });
      var basis = parts[0] || '', lotInfo = parts[1] && parts[1] !== '미연결' ? parts[1] : '';
      var disp = (text(g('note')).match(/폐기일\s*(\d{4}-\d{2}-\d{2})/) || [])[1] || '';
      var status = text(g('status'));
      out.push({
        category: text(g('category')), model: text(g('model')), manufacturer: text(g('manufacturer')), waste: text(g('waste')),
        lot: {
          stock: text(g('stock')), made_date: C.toIsoDate(g('made_date')), doe: C.toIsoDate(g('doe')), basis: basis,
          disposed_date: disp, disposed: status === '폐기' || !!disp, note: lotInfo
        }
      });
    }
    return out;
  }

  // 시효성 자재 묶음 → 기존 제품 찾기 (모델명이 제품명에 포함, 또는 품목명이 제품명·성분명과 일치)
  function findProduct(records, g) {
    var m = C.compact(g.model), k = C.compact(g.category);
    var hits = records.filter(function (r) {
      var names = [r.product, r.model].concat((r.components || []).map(function (c) { return c.name; }), r.aliases || []).map(C.compact);
      if (m.length >= 3 && names.some(function (n) { return n === m || (n && n.indexOf(m) >= 0); })) return true;
      // 품목명(예: IPA)이 성분명과 같거나 제품명 끝에 붙은 약칭(예: ISOPROPYL ALCOHOL(IPA))일 때
      return k.length >= 2 && names.some(function (n) { return n === k || (k.length >= 3 && n.length > k.length && n.slice(-k.length) === k); });
    });
    if (hits.length > 1 && g.manufacturer) {
      var same = hits.filter(function (r) { return C.compact(r.manufacturer) === C.compact(g.manufacturer); });
      if (same.length) hits = same;
    }
    return { hit: hits[0] || null, ambiguous: hits.length > 1 };
  }

  function lotKey(l) { return [l.stock, l.made_date, l.doe, l.disposed_date, l.note, l.basis].join('|'); }

  /*
   * existing: 현재 등록된 제품 목록, sheets: [{name, rows}]
   * 결과: { records: 새 전체 목록, report: { msdsAdded, msdsUpdated, linked:[…], created:[…], ambiguous:[…], lotsAdded } }
   */
  function importRegisters(existing, sheets) {
    var records = existing.map(function (r) { return JSON.parse(JSON.stringify(r)); });
    var rep = { msdsAdded: 0, msdsUpdated: 0, linked: [], created: [], ambiguous: [], lotsAdded: 0, unknown: [] };
    var kinds = sheets.map(function (s) { return { s: s, kind: detect(s.rows) }; });
    kinds.forEach(function (x) { if (!x.kind) rep.unknown.push(x.s.name); });

    kinds.filter(function (x) { return x.kind === 'msds'; }).forEach(function (x) {
      parseMsds(x.s.rows).forEach(function (p) {
        var cur = records.filter(function (r) { return (p.code && r.code === p.code) || (!p.code && C.compact(r.product) === C.compact(p.product)); })[0];
        if (cur) {
          ['code', 'process', 'purpose', 'product', 'manufacturer', 'rev_date', 'rev_note', 'unit', 'qty', 'freq', 'note'].forEach(function (k) { if (p[k]) cur[k] = p[k]; });
          if (p.components.length) cur.components = p.components;
          cur.legal = Object.assign({}, cur.legal, p.legal); cur.ppe_flags = Object.assign({}, cur.ppe_flags, p.ppe_flags);
          rep.msdsUpdated++;
        } else {
          p.id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
          if (!p.code) p.code = C.nextCode(records);
          records.push(p); rep.msdsAdded++;
        }
      });
    });

    kinds.filter(function (x) { return x.kind === 'shelf'; }).forEach(function (x) {
      var groups = [], byKey = {};
      parseShelf(x.s.rows).forEach(function (row) {
        var k = C.compact(row.model) || C.compact(row.category);
        if (!byKey[k]) { byKey[k] = { category: row.category, model: row.model, manufacturer: row.manufacturer, waste: row.waste, lots: [] }; groups.push(byKey[k]); }
        var g = byKey[k];
        if (!g.manufacturer) g.manufacturer = row.manufacturer;
        if (!g.waste) g.waste = row.waste;
        g.lots.push(row.lot);
      });
      groups.forEach(function (g) {
        var f = findProduct(records, g), r = f.hit;
        if (!r) {
          r = {
            id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), code: C.nextCode(records),
            product: [g.category, g.model && g.model !== g.category ? g.model : ''].filter(Boolean).join(' '),
            category: g.category, model: g.model, manufacturer: g.manufacturer, components: [], lots: [], legal: {}, ppe_flags: {},
            note: '시유효성 자재 관리대장에서 등록 — MSDS 확보·입력 필요'
          };
          records.push(r); rep.created.push(r.product);
        } else {
          rep.linked.push(g.model + ' → ' + r.product);
          if (f.ambiguous) rep.ambiguous.push(g.model + ' → ' + r.product);
          if (!r.category) r.category = g.category;
          if (!r.model) r.model = g.model;
          if (!r.manufacturer) r.manufacturer = g.manufacturer;
        }
        if (!r.waste && g.waste) r.waste = g.waste;
        r.lots = r.lots || [];
        var have = r.lots.map(lotKey);
        g.lots.forEach(function (l) { if (have.indexOf(lotKey(l)) < 0) { r.lots.push(l); rep.lotsAdded++; } });
      });
    });
    return { records: records, report: rep };
  }

  var api = { importRegisters: importRegisters, parseMsds: parseMsds, parseShelf: parseShelf, detect: detect, findProduct: findProduct };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RegisterImport = api;
})(this);
