// 실행: node msds_manager/tests/test_core.js
const assert = require('assert');
const C = require('../msds-core.js');
const fs = require('fs');
const vm = require('vm');

const ctx = {};
vm.runInNewContext(fs.readFileSync(__dirname + '/../sample-data.js', 'utf8') + ';this.D=MSDS_SAMPLE_DATA', ctx);
const DATA = JSON.parse(JSON.stringify(ctx.D));
let n = 0;
function t(name, fn) { fn(); n++; console.log('통과', name); }

t('샘플 데이터 CAS·UN 번호가 모두 유효', () => {
  DATA.forEach(r => { assert(C.validCas(r.cas_no), r.cas_no); assert(C.validUn(r.un_no), r.un_no); });
});
t('CAS 체크숫자 검증', () => {
  assert(C.validCas('67-64-1')); assert(!C.validCas('67-64-2')); assert(!C.validCas('6764-1'));
});
t('CAS 번호 검색은 정확히 일치', () => {
  assert.deepStrictEqual(C.search(DATA, '67-63-0').map(r => r.name_kr), ['이소프로필알코올']);
});
t('UN 번호 검색 (UN 접두어·공백 무관)', () => {
  assert.strictEqual(C.search(DATA, 'un 1090')[0].name_kr, '아세톤');
  assert.strictEqual(C.search(DATA, '1170', 'un_no')[0].name_kr, '에탄올');
});
t('제품명·다른 이름 부분 검색 (공백·대소문자 무시)', () => {
  assert.strictEqual(C.search(DATA, 'ipa')[0].name_kr, '이소프로필알코올');
  assert.strictEqual(C.search(DATA, '이소 프로필', 'name').length, 1);
  assert.strictEqual(C.search(DATA, 'acetone')[0].cas_no, '67-64-1');
});
t('잘못된 CAS·UN 검색은 오류 메시지', () => {
  assert.throws(() => C.search(DATA, '67-64-2', 'cas_no'));
  assert.throws(() => C.search(DATA, '12', 'un_no'));
});
t('빈 검색어는 전체 목록', () => { assert.strictEqual(C.search(DATA, '').length, DATA.length); });

const cfg = { reviewCycleDays: 365, warnDays: 30 };
t('확인 기한 상태 계산', () => {
  assert.strictEqual(C.dueStatus({ last_check: '2025-12-01' }, '2026-12-02', cfg).status, 'overdue');
  assert.strictEqual(C.dueStatus({ last_check: '2025-12-20' }, '2026-12-02', cfg).status, 'soon');
  assert.strictEqual(C.dueStatus({ last_check: '2026-06-01' }, '2026-12-02', cfg).status, 'ok');
  assert.strictEqual(C.dueStatus({ last_check: '' }, '2026-12-02', cfg).status, 'unchecked');
  assert.strictEqual(C.dueStatus({ last_check: '2025-12-20' }, '2026-12-02', cfg).due, '2026-12-20');
});
t('요약 건수', () => {
  const s = C.summarize(DATA, '2026-12-02', cfg);
  assert.strictEqual(s.total, 4);
  assert.strictEqual(s.overdue + s.soon + s.ok + s.unchecked, 4);
  assert.strictEqual(s.unchecked, 1);
});
t('입력 검증', () => {
  assert(C.validateRecord({ name_kr: '' }).length > 0);
  assert(C.validateRecord({ name_kr: 'x', cas_no: '1-1-1' }).length > 0);
  assert.strictEqual(C.validateRecord(DATA[0]).length, 0);
});
t('CSV: BOM, 쉼표·따옴표 처리, 수식 차단', () => {
  const csv = C.toCsv([{ name_kr: 'A, "B"', note: '=SUM(1)' }], '2026-12-02', cfg);
  assert(csv.startsWith('﻿'));
  assert(csv.includes('"A, ""B"""'));
  assert(csv.includes("'=SUM(1)"));
});
t('백업 파일 검사', () => {
  assert.strictEqual(C.parseBackup(JSON.stringify({ records: DATA })).length, 4);
  assert.throws(() => C.parseBackup('{"x":1}'));
  assert.throws(() => C.parseBackup('[{"cas_no":"67-64-1"}]'));
});
console.log(`\n전체 ${n}개 통과`);
