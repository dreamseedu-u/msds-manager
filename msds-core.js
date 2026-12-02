/*
 * MSDS 관리 핵심 로직 (화면과 분리, 브라우저·Node 공용)
 * - 검색 규칙은 GPT 작업본 search.py 를 그대로 옮김
 * - 실제 업무 데이터나 접속 정보는 이 파일에 넣지 않음
 */
(function (root) {
  'use strict';

  var CAS_RE = /^\d{2,7}-\d{2}-\d$/;

  function norm(value) {
    return String(value == null ? '' : value).normalize('NFKC').trim().toLowerCase();
  }

  function compact(value) {
    return norm(value).replace(/\s+/g, '');
  }

  // CAS 번호 형식 + 체크숫자 검증
  function validCas(value) {
    var s = norm(value);
    if (!CAS_RE.test(s)) return false;
    var digits = s.replace(/-/g, '');
    var body = digits.slice(0, -1).split('').reverse();
    var sum = 0;
    for (var i = 0; i < body.length; i++) sum += (i + 1) * Number(body[i]);
    return sum % 10 === Number(digits[digits.length - 1]);
  }

  function unNumber(value) {
    return norm(value).replace(/^un\s*/, '');
  }

  function validUn(value) {
    return /^\d{4}$/.test(unNumber(value));
  }

  // field: all | name | cas_no | un_no | sds_no
  function search(records, query, field) {
    field = field || 'all';
    var q = norm(query);
    if (!q) return records.slice();
    if (field === 'cas_no' && !validCas(q)) throw new Error('CAS 번호 형식이 올바르지 않습니다 (예: 67-64-1)');
    if (field === 'all' && CAS_RE.test(q)) return search(records, q, 'cas_no');
    if (field === 'all' && /^un\s*\d{4}$/.test(q)) return search(records, q, 'un_no');
    if (field === 'un_no' && !validUn(q)) throw new Error('UN 번호는 4자리 숫자입니다 (예: UN1090)');
    if (['all', 'name', 'cas_no', 'un_no', 'sds_no'].indexOf(field) < 0) throw new Error('알 수 없는 검색 항목');

    return records.filter(function (r) {
      if (field === 'un_no') return unNumber(r.un_no) === unNumber(q);
      if (field === 'cas_no' || field === 'sds_no') return norm(r[field]) === q;
      var names = [r.name_kr, r.name_en].concat(r.aliases || []);
      if (names.some(function (n) { return compact(n) && compact(n).indexOf(compact(q)) >= 0; })) return true;
      if (field !== 'all') return false;
      return norm(r.cas_no) === q || norm(r.sds_no) === q || (r.un_no && unNumber(r.un_no) === q) ||
        compact(r.supplier).indexOf(compact(q)) >= 0 || compact(r.location).indexOf(compact(q)) >= 0;
    });
  }

  // ---- 날짜 / 확인 기한 ----
  function parseDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return null;
    var p = s.split('-').map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    return d.getUTCMonth() === p[1] - 1 ? d : null;
  }

  function fmtDate(d) {
    return d ? d.toISOString().slice(0, 10) : '';
  }

  function addDays(s, days) {
    var d = parseDate(s);
    if (!d) return '';
    d.setUTCDate(d.getUTCDate() + Number(days));
    return fmtDate(d);
  }

  function daysBetween(fromStr, toStr) {
    var a = parseDate(fromStr), b = parseDate(toStr);
    if (!a || !b) return null;
    return Math.round((b - a) / 86400000);
  }

  // 상태: unchecked(확인일 없음) | overdue(기한 경과) | soon(임박) | ok
  function dueStatus(record, today, cfg) {
    var cycle = Number(cfg && cfg.reviewCycleDays) || 365;
    var warn = Number(cfg && cfg.warnDays) || 30;
    if (!parseDate(record.last_check)) return { status: 'unchecked', due: '', left: null };
    var due = addDays(record.last_check, cycle);
    var left = daysBetween(today, due);
    var status = left < 0 ? 'overdue' : left <= warn ? 'soon' : 'ok';
    return { status: status, due: due, left: left };
  }

  function summarize(records, today, cfg) {
    var s = { total: records.length, overdue: 0, soon: 0, unchecked: 0, ok: 0 };
    records.forEach(function (r) { s[dueStatus(r, today, cfg).status]++; });
    return s;
  }

  // ---- 입력 검증 ----
  function validateRecord(r) {
    var errors = [];
    if (!String(r.name_kr || '').trim()) errors.push('제품명(국문)은 필수입니다.');
    if (r.cas_no && !validCas(r.cas_no)) errors.push('CAS 번호가 올바르지 않습니다. 형식과 체크숫자를 확인하세요.');
    if (r.un_no && !validUn(r.un_no)) errors.push('UN 번호는 4자리 숫자입니다.');
    ['revision_date', 'last_check'].forEach(function (k) {
      if (r[k] && !parseDate(r[k])) errors.push(k + ' 날짜 형식이 올바르지 않습니다.');
    });
    return errors;
  }

  // ---- CSV (Excel 한글 깨짐 방지 BOM 포함) ----
  var CSV_COLUMNS = [
    ['name_kr', '제품명(국문)'], ['name_en', '제품명(영문)'], ['cas_no', 'CAS 번호'], ['un_no', 'UN 번호'],
    ['sds_no', 'MSDS 번호'], ['supplier', '공급처'], ['manufacturer', '제조사'], ['location', '사용장소'],
    ['hazard', '유해성·경고표지'], ['revision_date', 'MSDS 개정일'], ['last_check', '최신본 확인일'],
    ['_due', '다음 확인 기한'], ['_status', '상태'], ['note', '비고']
  ];
  var STATUS_LABEL = { overdue: '기한 경과', soon: '기한 임박', unchecked: '미확인', ok: '정상' };

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@]/.test(s)) s = "'" + s; // Excel 수식 실행 방지
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCsv(records, today, cfg) {
    var lines = [CSV_COLUMNS.map(function (c) { return c[1]; }).join(',')];
    records.forEach(function (r) {
      var d = dueStatus(r, today, cfg);
      lines.push(CSV_COLUMNS.map(function (c) {
        if (c[0] === '_due') return csvCell(d.due);
        if (c[0] === '_status') return csvCell(STATUS_LABEL[d.status]);
        return csvCell(r[c[0]]);
      }).join(','));
    });
    return '﻿' + lines.join('\r\n');
  }

  // ---- 백업 파일 검사 ----
  function parseBackup(text) {
    var data = JSON.parse(text);
    var list = Array.isArray(data) ? data : data && data.records;
    if (!Array.isArray(list)) throw new Error('MSDS 백업 파일이 아닙니다.');
    list.forEach(function (r, i) {
      if (!r || typeof r !== 'object' || !String(r.name_kr || '').trim()) throw new Error((i + 1) + '번째 항목에 제품명이 없습니다.');
    });
    return list;
  }

  var api = {
    norm: norm, validCas: validCas, validUn: validUn, unNumber: unNumber, search: search,
    parseDate: parseDate, addDays: addDays, daysBetween: daysBetween, dueStatus: dueStatus,
    summarize: summarize, validateRecord: validateRecord, toCsv: toCsv, parseBackup: parseBackup,
    STATUS_LABEL: STATUS_LABEL
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MSDSCore = api;
})(this);
