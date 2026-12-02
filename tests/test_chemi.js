// 실행: node msds_manager/tests/test_chemi.js
// CHEM-i 1장 출력물에 입력된 안전정보가 하나도 빠지지 않는지 검사
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const { buildChemi } = require('../chemi-report.js');
const ctx = {};
vm.runInNewContext(fs.readFileSync(__dirname + '/../sample-data.js', 'utf8') + ';this.D=MSDS_SAMPLE_DATA', ctx);
const ipa = JSON.parse(JSON.stringify(ctx.D.find(r => r.id === 'sample-2')));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const has = (html, text, why) => assert(html.includes(esc(text)), `${why} 누락: ${text}`);

const common = ['summary', 'state', 'bp', 'fp', 'vp', 'sg', 'ppe', 'aid_eye', 'aid_skin', 'aid_inhale', 'aid_ingest', 'cas_no', 'kosha_revision', 'source'];
for (const mode of ['worker', 'admin']) {
  const html = buildChemi(ipa, mode, { printed: '2026-12-02' });
  common.forEach(k => has(html, ipa[k], `${mode} ${k}`));
  ['hazard_classes', 'exposure', 'spill'].forEach(k => ipa[k].forEach(x => has(html, x, `${mode} ${k}`)));
  ipa.health.forEach(h => { has(html, h.k, mode + ' 건강영향'); has(html, h.d, mode + ' 건강영향'); });
  ipa.ghs.forEach(c => assert(html.includes('aria-label'), 'GHS'));
  assert((html.match(/class="ghs"/g) || []).length === ipa.ghs.length, mode + ' GHS 그림문자 수');
  ['C', 'H', 'E', 'M'].forEach(l => assert(html.includes('cs-' + l), mode + ' 영역 ' + l));
  assert(html.includes('정보보안팀') && html.includes('INCERASOLUTION'), '회사 표기');
  assert(!/1644-8595|고용노동부/.test(html), '공단 홍보문구 제거');
  if (mode === 'worker') {
    ipa.handling_short.concat(ipa.storage_short).forEach(x => has(html, x, '근로자 취급·저장'));
  } else {
    ipa.handling.concat(ipa.storage, ipa.fire).forEach(x => has(html, x, '관리자 취급·저장·화재'));
    ipa.reg_osh.split(/\s*,\s*/).forEach(x => has(html, x, '관리자 규제현황(산업안전보건법)'));
    ['reg_chem', 'reg_dang'].forEach(k => has(html, ipa[k], '관리자 규제현황'));
  }
  console.log('통과', mode, '모든 안전정보 포함');
}
// 짧은 목록이 비어 있으면 상세 목록으로 대체 (정보 누락 방지)
const noShort = Object.assign({}, ipa, { handling_short: [], storage_short: [] });
const w = buildChemi(noShort, 'worker', {});
ipa.handling.forEach(x => has(w, x, '대체 취급'));
// 특수문자 이스케이프
assert(!buildChemi({ name_kr: '<script>x</script>' }, 'worker', {}).includes('<script>x'), 'HTML 이스케이프');
console.log('통과 대체·이스케이프\n전체 통과');
