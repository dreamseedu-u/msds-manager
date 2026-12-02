/*
 * MSDS 관리대장 핵심 로직 (화면과 분리, 브라우저·Node 공용)
 * 제품 1건 = 회사 MSDS 관리대장 1행 + 시유효성 자재 관리대장의 입고분(Lot) 여러 줄 + 공단 CHEM-i 자료
 * - 검색 규칙은 GPT 작업본 search.py 를 옮김 (CAS 체크숫자, UN, 이름 부분일치)
 * - 실제 업무 데이터나 접속 정보는 이 파일에 넣지 않음
 */
(function (root) {
  'use strict';

  var CAS_RE = /^\d{2,7}-\d{2}-\d$/;

  // 회사 MSDS 관리대장의 ● 칸
  var LEGAL = [
    ['mgmt', '관리대상'], ['measure', '측정대상'], ['exam', '검진대상'], ['special', '특별관리'],
    ['permit', '허가대상'], ['limit', '허용기준'], ['banned', '금지유해']
  ];
  var PPE = [['resp', '호흡기보호'], ['eye', '보안경'], ['body', '보호의'], ['glove', '보호장갑']];

  function norm(value) { return String(value == null ? '' : value).normalize('NFKC').trim().toLowerCase(); }
  function compact(value) { return norm(value).replace(/[\s\-_().,·]+/g, ''); }

  function validCas(value) {
    var s = norm(value);
    if (!CAS_RE.test(s)) return false;
    var digits = s.replace(/-/g, '');
    var body = digits.slice(0, -1).split('').reverse();
    var sum = 0;
    for (var i = 0; i < body.length; i++) sum += (i + 1) * Number(body[i]);
    return sum % 10 === Number(digits[digits.length - 1]);
  }
  function unNumber(value) { return norm(value).replace(/^un\s*/, ''); }
  function validUn(value) { return /^\d{4}$/.test(unNumber(value)); }

  function casList(r) {
    var out = (r.components || []).map(function (c) { return norm(c.cas); });
    if (r.cas_no) out.push(norm(r.cas_no));
    return out.filter(Boolean);
  }

  // field: all | name | cas_no | code
  function search(records, query, field) {
    field = field || 'all';
    var q = norm(query);
    if (!q) return records.slice();
    if (field === 'cas_no' && !validCas(q)) throw new Error('CAS 번호 형식이 올바르지 않습니다 (예: 67-64-1)');
    if (field === 'all' && CAS_RE.test(q)) return search(records, q, 'cas_no');
    if (['all', 'name', 'cas_no', 'code'].indexOf(field) < 0) throw new Error('알 수 없는 검색 항목');
    var cq = compact(q);
    return records.filter(function (r) {
      if (field === 'cas_no') return casList(r).indexOf(q) >= 0;
      if (field === 'code') return norm(r.code) === q || compact(r.code).indexOf(cq) >= 0;
      var names = [r.product, r.category, r.model, r.name_kr, r.name_en].concat(r.aliases || [], (r.components || []).map(function (c) { return c.name; }));
      if (names.some(function (n) { return compact(n) && compact(n).indexOf(cq) >= 0; })) return true;
      if (field !== 'all') return false;
      return compact(r.code).indexOf(cq) >= 0 || compact(r.manufacturer).indexOf(cq) >= 0 || compact(r.process).indexOf(cq) >= 0 ||
        (r.lots || []).some(function (l) { return compact(l.note).indexOf(cq) >= 0; });
    });
  }

  // ---- 날짜 ----
  function parseDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return null;
    var p = s.split('-').map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    return d.getUTCMonth() === p[1] - 1 ? d : null;
  }
  function fmtDate(d) { return d ? d.toISOString().slice(0, 10) : ''; }
  function addDays(s, days) { var d = parseDate(s); if (!d) return ''; d.setUTCDate(d.getUTCDate() + Number(days)); return fmtDate(d); }
  function daysBetween(a, b) { var x = parseDate(a), y = parseDate(b); return x && y ? Math.round((y - x) / 86400000) : null; }
  // 2025.10.18 / 2025-10-18 / 엑셀 날짜 → YYYY-MM-DD
  function toIsoDate(v) {
    if (v == null || v === '') return '';
    if (v instanceof Date && !isNaN(v)) return fmtDate(new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate())));
    var m = String(v).trim().match(/^(\d{4})[.\-\/]\s*(\d{1,2})[.\-\/]\s*(\d{1,2})/);
    if (!m) return '';
    var s = m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    return parseDate(s) ? s : '';
  }

  // ---- MSDS 최신본 확인 기한 ----
  // unchecked(확인일 없음) | overdue(기한 경과) | soon(임박) | ok
  function dueStatus(record, today, cfg) {
    var cycle = Number(cfg && cfg.reviewCycleDays) || 365;
    var warn = Number(cfg && cfg.warnDays) || 30;
    if (!parseDate(record.last_check)) return { status: 'unchecked', due: '', left: null };
    var due = addDays(record.last_check, cycle);
    var left = daysBetween(today, due);
    return { status: left < 0 ? 'overdue' : left <= warn ? 'soon' : 'ok', due: due, left: left };
  }

  // ---- 입고분(Lot) 유효기간 ----
  // disposed(폐기) | expired(만료) | soon(임박) | valid(유효) | nodate(유효기간 미기재)
  function lotStatus(lot, today, cfg) {
    var warn = Number(cfg && cfg.warnDays) || 30;
    if (lot.disposed || parseDate(lot.disposed_date)) return { status: 'disposed', left: null };
    if (!parseDate(lot.doe)) return { status: 'nodate', left: null };
    var left = daysBetween(today, lot.doe);
    return { status: left < 0 ? 'expired' : left <= warn ? 'soon' : 'valid', left: left };
  }
  // 제품 단위: 사용 중인 입고분 중 가장 급한 상태
  function shelfStatus(record, today, cfg) {
    var lots = record.lots || [];
    if (!lots.length) return { status: 'none', active: 0, left: null };
    var order = { expired: 0, soon: 1, nodate: 2, valid: 3 };
    var active = lots.map(function (l) { return lotStatus(l, today, cfg); }).filter(function (s) { return s.status !== 'disposed'; });
    if (!active.length) return { status: 'disposed', active: 0, left: null };
    active.sort(function (a, b) { return order[a.status] - order[b.status] || (a.left == null ? 1 : b.left == null ? -1 : a.left - b.left); });
    return { status: active[0].status, active: active.length, left: active[0].left };
  }

  // MSDS 자료를 아직 확보·입력하지 않은 제품 (시효성 자재에만 있는 경우 등)
  function msdsMissing(r) {
    return !(r.components || []).some(function (c) { return c.name || c.cas; }) && !r.cas_no && !r.rev_date;
  }

  function summarize(records, today, cfg) {
    var s = { total: records.length, overdue: 0, soon: 0, unchecked: 0, ok: 0, missing: 0, shelfAlert: 0, disposed: 0 };
    records.forEach(function (r) {
      s[dueStatus(r, today, cfg).status]++;
      if (msdsMissing(r)) s.missing++;
      var sh = shelfStatus(r, today, cfg).status;
      if (sh === 'expired' || sh === 'soon') s.shelfAlert++;
      if (sh === 'disposed') s.disposed++;
    });
    return s;
  }

  // ---- 공단 CHEM-i 규제현황·보호구 → ● 자동 표시 (켜기만 하고 끄지는 않음) ----
  function flagsFromKosha(r) {
    var reg = [r.reg_osh, r.reg_chem, r.reg_dang].join(' ');
    var ppe = [r.ppe].concat(r.exposure || []).join(' ');
    var legal = Object.assign({}, r.legal || {}), p = Object.assign({}, r.ppe_flags || {});
    if (/관리대상/.test(reg)) legal.mgmt = true;
    if (/작업환경측정/.test(reg)) legal.measure = true;
    if (/특수건강진단/.test(reg)) legal.exam = true;
    if (/특별관리/.test(reg)) legal.special = true;
    if (/허가대상/.test(reg)) legal.permit = true;
    if (/허용기준/.test(reg)) legal.limit = true;
    if (/제조\s*등\s*금지|금지물질|금지유해/.test(reg)) legal.banned = true;
    if (/마스크|호흡/.test(ppe)) p.resp = true;
    if (/보안경|고글|안면/.test(ppe)) p.eye = true;
    if (/보호복|보호의|앞치마/.test(ppe)) p.body = true;
    if (/장갑/.test(ppe)) p.glove = true;
    return { legal: legal, ppe_flags: p };
  }

  // ---- 예전 저장 형식(1차 버전) → 통합 형식 ----
  function migrate(r) {
    r = Object.assign({}, r);
    if (!r.product) r.product = r.name_kr || '';
    if (!r.process && r.location) r.process = r.location;
    if (!r.rev_date && r.revision_date) r.rev_date = r.revision_date;
    if (!Array.isArray(r.components)) r.components = r.cas_no || r.name_kr ? [{ name: r.name_kr || '', cas: r.cas_no || '', content: '' }] : [];
    if (!Array.isArray(r.lots)) r.lots = [];
    r.legal = r.legal || {}; r.ppe_flags = r.ppe_flags || {};
    if (r.supplier && (r.note || '').indexOf(r.supplier) < 0) r.note = [r.note, '공급처: ' + r.supplier].filter(Boolean).join(' / ');
    ['location', 'revision_date', 'supplier', 'hazard', 'sds_no', 'un_no'].forEach(function (k) { delete r[k]; });
    return r;
  }

  function nextCode(records, prefix) {
    prefix = prefix || 'ICSC-';
    var max = 0;
    records.forEach(function (r) { var m = String(r.code || '').match(/(\d+)\s*$/); if (m && String(r.code).indexOf(prefix) === 0) max = Math.max(max, +m[1]); });
    return prefix + ('00' + (max + 1)).slice(-3);
  }

  // ---- 입력 검증 ----
  function validateRecord(r) {
    var errors = [];
    if (!String(r.product || '').trim()) errors.push('제품명은 필수입니다.');
    (r.components || []).forEach(function (c, i) {
      if (c.cas && !validCas(c.cas)) errors.push('성분 ' + (i + 1) + '의 CAS 번호(' + c.cas + ')가 올바르지 않습니다.');
    });
    if (r.cas_no && !validCas(r.cas_no)) errors.push('CHEM-i CAS 번호가 올바르지 않습니다.');
    ['rev_date', 'last_check', 'kosha_revision'].forEach(function (k) { if (r[k] && !parseDate(r[k])) errors.push(k + ' 날짜 형식이 올바르지 않습니다.'); });
    (r.lots || []).forEach(function (l, i) {
      ['made_date', 'doe', 'disposed_date'].forEach(function (k) { if (l[k] && !parseDate(l[k])) errors.push('입고분 ' + (i + 1) + ' 날짜 형식이 올바르지 않습니다.'); });
    });
    return errors;
  }

  // ---- CSV (Excel 한글 깨짐 방지 BOM, 회사 대장 열 순서) ----
  var STATUS_LABEL = { overdue: '기한 경과', soon: '기한 임박', unchecked: '미확인', ok: '정상' };
  var SHELF_LABEL = { expired: '만료', soon: '임박', valid: '유효', nodate: '기한 미기재', disposed: '폐기', none: '-' };

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCsv(records, today, cfg) {
    var head = ['관리번호', '사용처(공정)', '사용용도', '제품명', '품목 구분', '모델명(품번)', '제조사', '제.개정 일자', '제.개정 주요내용',
      '화학물질명', 'CAS번호', '함유량', '단위', '수량', '사용빈도']
      .concat(LEGAL.map(function (x) { return x[1]; }), PPE.map(function (x) { return x[1]; }),
        ['폐기물 분류', '최신본 확인일', 'MSDS 확인 기한', '유효기간 상태', '사용 중 입고분', '입고분 상세', '비고']);
    var lines = [head.join(',')];
    records.forEach(function (r) {
      var comps = (r.components || []).length ? r.components : [{}];
      var d = dueStatus(r, today, cfg), sh = shelfStatus(r, today, cfg);
      var lots = (r.lots || []).map(function (l) {
        return [l.stock, l.made_date && '입고/제조 ' + l.made_date, l.doe && 'DOE ' + l.doe, l.basis, l.disposed_date && '폐기 ' + l.disposed_date, l.note].filter(Boolean).join(' ');
      }).join(' | ');
      lines.push([r.code, r.process, r.purpose, r.product, r.category, r.model, r.manufacturer, r.rev_date, r.rev_note,
        comps.map(function (c) { return c.name || ''; }).join('; '), comps.map(function (c) { return c.cas || ''; }).join('; '), comps.map(function (c) { return c.content || ''; }).join('; '),
        r.unit, r.qty, r.freq]
        .concat(LEGAL.map(function (x) { return (r.legal || {})[x[0]] ? '●' : ''; }), PPE.map(function (x) { return (r.ppe_flags || {})[x[0]] ? '●' : ''; }),
          [r.waste, r.last_check, d.due + ' ' + STATUS_LABEL[d.status], SHELF_LABEL[sh.status], sh.active || '', lots, r.note])
        .map(csvCell).join(','));
    });
    return '﻿' + lines.join('\r\n');
  }

  function parseBackup(text) {
    var data = JSON.parse(text);
    var list = Array.isArray(data) ? data : data && data.records;
    if (!Array.isArray(list)) throw new Error('MSDS 백업 파일이 아닙니다.');
    return list.map(function (r, i) {
      if (!r || typeof r !== 'object') throw new Error((i + 1) + '번째 항목이 올바르지 않습니다.');
      r = migrate(r);
      if (!String(r.product || '').trim()) throw new Error((i + 1) + '번째 항목에 제품명이 없습니다.');
      return r;
    });
  }

  var api = {
    LEGAL: LEGAL, PPE: PPE, STATUS_LABEL: STATUS_LABEL, SHELF_LABEL: SHELF_LABEL,
    norm: norm, compact: compact, validCas: validCas, validUn: validUn, unNumber: unNumber, casList: casList, search: search,
    parseDate: parseDate, addDays: addDays, daysBetween: daysBetween, toIsoDate: toIsoDate,
    dueStatus: dueStatus, lotStatus: lotStatus, shelfStatus: shelfStatus, msdsMissing: msdsMissing, summarize: summarize,
    flagsFromKosha: flagsFromKosha, migrate: migrate, nextCode: nextCode,
    validateRecord: validateRecord, toCsv: toCsv, parseBackup: parseBackup
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MSDSCore = api;
})(this);
