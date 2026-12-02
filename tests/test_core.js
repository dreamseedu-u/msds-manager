// 실행: node msds_manager/tests/test_core.js
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const C = require('../msds-core.js');
const R = require('../chemi-report.js');
const I = require('../register-import.js');

const ctx = {};
vm.runInNewContext(fs.readFileSync(__dirname + '/../sample-data.js', 'utf8') + ';this.D=MSDS_SAMPLE_DATA', ctx);
const DATA = JSON.parse(JSON.stringify(ctx.D)).map(C.migrate);
const cfg = { reviewCycleDays: 365, warnDays: 30 };
let n = 0;
function t(name, fn) { fn(); n++; console.log('통과', name); }

t('샘플 데이터 입력 검증 통과', () => DATA.forEach(r => assert.deepStrictEqual(C.validateRecord(r), [], r.code)));
t('CAS 체크숫자 검증', () => { assert(C.validCas('67-64-1')); assert(!C.validCas('67-64-2')); assert(!C.validCas('6764-1')); });
t('CAS 검색은 성분 CAS 정확 일치', () => {
  assert.deepStrictEqual(C.search(DATA, '67-63-0').map(r => r.code), ['SMP-002']);
  assert.throws(() => C.search(DATA, '67-64-2', 'cas_no'));
});
t('제품명·품목·모델·성분명 부분 검색', () => {
  assert.strictEqual(C.search(DATA, 'ipa')[0].code, 'SMP-002');
  assert.strictEqual(C.search(DATA, '아세톤')[0].code, 'SMP-001');
  assert.strictEqual(C.search(DATA, 'HD 77')[0].code, 'SMP-003');
  assert.strictEqual(C.search(DATA, 'SMP-003', 'code')[0].code, 'SMP-003');
});
t('MSDS 최신본 확인 기한', () => {
  assert.strictEqual(C.dueStatus({ last_check: '2025-12-01' }, '2026-12-02', cfg).status, 'overdue');
  assert.strictEqual(C.dueStatus({ last_check: '2025-12-20' }, '2026-12-02', cfg).status, 'soon');
  assert.strictEqual(C.dueStatus({}, '2026-12-02', cfg).status, 'unchecked');
});
t('입고분 유효기간 상태와 제품 대표 상태', () => {
  const T = '2026-12-02';
  assert.strictEqual(C.lotStatus({ doe: '2026-11-30' }, T, cfg).status, 'expired');
  assert.strictEqual(C.lotStatus({ doe: '2026-12-20' }, T, cfg).status, 'soon');
  assert.strictEqual(C.lotStatus({ doe: '2027-12-20' }, T, cfg).status, 'valid');
  assert.strictEqual(C.lotStatus({ doe: '2026-11-30', disposed_date: '2026-11-30' }, T, cfg).status, 'disposed');
  assert.strictEqual(C.lotStatus({}, T, cfg).status, 'nodate');
  assert.strictEqual(C.shelfStatus({ lots: [{ doe: '2027-12-20' }, { doe: '2026-12-10' }] }, T, cfg).status, 'soon');
  assert.strictEqual(C.shelfStatus({ lots: [{ disposed: true }] }, T, cfg).status, 'disposed');
  assert.strictEqual(C.shelfStatus({ lots: [] }, T, cfg).status, 'none');
});
t('MSDS 미확보 판정', () => {
  assert(C.msdsMissing({ product: 'x', components: [] }));
  assert(!C.msdsMissing({ product: 'x', components: [{ name: '아세톤' }] }));
});
t('공단 규제현황·보호구 → ● 자동 표시', () => {
  const f = C.flagsFromKosha({ reg_osh: '작업환경측정대상물질, 관리대상유해물질, 특수건강진단대상물질', ppe: '방독마스크, 보안경, 내화학장갑, 보호복' });
  assert.deepStrictEqual(Object.keys(f.legal).sort(), ['exam', 'measure', 'mgmt']);
  assert.deepStrictEqual(Object.keys(f.ppe_flags).sort(), ['body', 'eye', 'glove', 'resp']);
});
t('관리대장 기본 정보 → 공단 양식 칸', () => {
  const x = R.fromRegister({ product: 'Acetone', components: [{ name: '아세톤', cas: '67-64-1' }], legal: { mgmt: true }, ppe_flags: { eye: true } });
  assert.strictEqual(x.name_kr, 'Acetone'); assert.strictEqual(x.cas_no, '67-64-1');
  assert.strictEqual(x.reg_osh, '관리대상유해물질'); assert.strictEqual(x.ppe, '보안경');
  const html = R.buildChemi({ product: 'Acetone', components: [{ cas: '67-64-1' }], legal: { measure: true }, code: 'ICSC-004' }, 'admin', {});
  assert(html.includes('67-64-1') && html.includes('작업환경측정대상물질') && html.includes('ICSC-004'));
  assert(R.missingFields({ product: 'x' }, 'worker').length > 0);
  assert.strictEqual(R.missingFields(DATA.find(r => r.code === 'SMP-002'), 'admin').length, 0);
});
t('1차 버전 저장 데이터 이전', () => {
  const m = C.migrate({ name_kr: '톨루엔', cas_no: '108-88-3', location: '도장 부스', revision_date: '2025-01-20', supplier: '가상상사' });
  assert.strictEqual(m.product, '톨루엔'); assert.strictEqual(m.process, '도장 부스'); assert.strictEqual(m.rev_date, '2025-01-20');
  assert.deepStrictEqual(m.components, [{ name: '톨루엔', cas: '108-88-3', content: '' }]); assert(m.note.includes('가상상사'));
});
t('출력물 사내 제품 정보 한 줄 (제품명·제조사·ERP 번호·사용처)', () => {
  const html = R.buildChemi({ product: '가상 IPA', manufacturer: '가상화학', code: 'ERP-12345', process: '부설연구소', purpose: '세정', components: [{ cas: '67-63-0' }] }, 'worker', {});
  assert(/class="prodline"/.test(html));
  ['가상 IPA', '가상화학', 'ERP-12345', '부설연구소(세정)'].forEach(x => assert(html.includes(x), x));
});
t('새 제품은 ERP 번호를 자동으로 만들지 않음', () => {
  const { records } = I.importRegisters([], [{ name: 's', rows: [['No.', '제품명', '모델명(품번)', 'DOE'], [1, '가상품', 'ZZ-1', '2027-01-01']] }]);
  assert.strictEqual(records[0].code, '');
});
t('CSV: BOM, 회사 대장 열, 수식 차단', () => {
  const csv = C.toCsv([{ product: 'A, "B"', note: '=SUM(1)', legal: { mgmt: true } }], '2026-12-02', cfg);
  assert(csv.startsWith('﻿')); assert(csv.includes('관리대상')); assert(csv.includes('"A, ""B"""')); assert(csv.includes("'=SUM(1)"));
});

// 가상 엑셀 대장 (회사 양식 머리글 구조만 같은 가상 데이터)
const msdsRows = [
  [], ['', 'MSDS 관리대장'],
  ['', '관리번호', '', '사용처\n(공정)', '사용용도', '제품명', '제조사', '제.개정\n일자', '제.개정\n주요내용 ', '구성성분의 명칭 및 함유량', '', '', '월평균 사용량 ', '', '', '물질종류', '', '', '', '', '', '', '보호구'],
  ['', 'NO', 'Code', '', '', '', '', '', '', '화학물질명', 'CAS번호', '함유량', '단위', '수량', '사용빈도', '관리대상', '측정대상', '검진대상', '특별관리', '허가대상', '허용기준', '금지유해', '호흡기보호', '보안경', '보호의', '보호장갑'],
  ['', 1, 'TST-001', '시험실', '세정', 'TEST SOLVENT(TSV)', '가상화학', '2025.10.18', '최초작성', '가상용제', '67-64-1', 0.995, 'EA', '-', '-', '●', '', '●', '', '', '', '', '●', '●', '', '●', '비고 예시'],
  ['', 2, 'TST-002', '시험실', '접착', '가상 접착제 900 PartA', '가상사', '2026.01.08', '최초작성', '에폭시', '', '혼합물', 'EA']
];
const shelfRows = [
  ['', '', '시유효성 자재 관리대장'], [],
  ['No.', '제품명', '모델명\n(품번)', '폐기물 분류', '제조사', '단위\n(수 or 양)', '구입/제조일자', 'DOE', '상태', '비고'],
  [1, 'TSV', 'TSV', 'O', '다른제조사', '1', '', '2027-04-08', '유효', '개봉일로부터 24개월 | 미연결 | 폐기누계 0 | 폐기일  | 최근 부분폐기 '],
  [2, 'TSV', 'TSV', 'O', '다른제조사', '1', '', '', '폐기', '유효기간 표기 유 | 미연결 | 폐기누계 0 | 폐기일 2025-01-12 | 최근 부분폐기 '],
  [3, '세척제', 'BC 300', 'O', '가상켐', '2', '', '2027-05-07', '유효', '개봉일로부터 24개월 | IN-2026-00001 / Lot X / 재고 2 | 폐기누계 0 | 폐기일  | 최근 부분폐기 '],
  [4, '세척제', 'BC-300', 'O', '가상켐', '1', '2026-10-12', '2029-04-30', '유효', ' | 미연결 | 폐기누계 0 | 폐기일  | 최근 부분폐기 ']
];
t('엑셀 대장 2종 불러오기·합치기', () => {
  assert.strictEqual(I.detect(msdsRows), 'msds'); assert.strictEqual(I.detect(shelfRows), 'shelf');
  const { records, report } = I.importRegisters([], [{ name: 'm', rows: msdsRows }, { name: 's', rows: shelfRows }]);
  assert.strictEqual(report.msdsAdded, 2);
  const ts = records.find(r => r.code === 'TST-001');
  assert.deepStrictEqual(ts.components, [{ name: '가상용제', cas: '67-64-1', content: '99.5%' }]);
  assert.strictEqual(ts.rev_date, '2025-10-18'); assert.strictEqual(ts.note, '비고 예시'); assert.strictEqual(ts.unit, 'EA'); assert.strictEqual(ts.qty, '');
  assert.deepStrictEqual(Object.keys(ts.legal).sort(), ['exam', 'mgmt']); assert.deepStrictEqual(Object.keys(ts.ppe_flags).sort(), ['eye', 'glove', 'resp']);
  assert.strictEqual(ts.lots.length, 2, 'TSV 입고분 2건 연결');
  assert(ts.lots.some(l => l.disposed && l.disposed_date === '2025-01-12'));
  const bc = records.find(r => r.model === 'BC 300');
  assert(bc && C.msdsMissing(bc), 'MSDS 대장에 없는 시효성 자재는 미확보 제품으로 등록');
  assert.strictEqual(bc.lots.length, 2, '모델명 표기 차이(BC 300 / BC-300)는 같은 자재');
  assert.strictEqual(bc.lots[0].note, 'IN-2026-00001 / Lot X / 재고 2');
  assert.strictEqual(report.created.length, 1);
  const again = I.importRegisters(records, [{ name: 's', rows: shelfRows }]);
  assert.strictEqual(again.report.lotsAdded, 0, '같은 엑셀을 다시 불러와도 입고분 중복 없음');
});
console.log(`\n전체 ${n}개 통과`);
