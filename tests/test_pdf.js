// 공단 CHEM-i PDF 읽기 검사 (원본 PDF는 저장소에 넣지 않으므로 경로를 직접 지정)
// 실행: node msds_manager/tests/test_pdf.js <근로자용.pdf> <관리자용.pdf>
// 필요: npm i pdfjs-dist@3.11.174 (임시 폴더에 설치 후 NODE_PATH 지정)
const assert = require('assert');
const fs = require('fs');
const pdfjs = require('pdfjs-dist/legacy/build/pdf.js');
const { parseChemiPdf } = require('../chemi-pdf.js');
const [worker, admin] = process.argv.slice(2);
if (!worker || !admin) { console.log('PDF 경로가 없어 건너뜀'); process.exit(0); }
(async () => {
  const w = await parseChemiPdf(new Uint8Array(fs.readFileSync(worker)), { pdfjs });
  const a = await parseChemiPdf(new Uint8Array(fs.readFileSync(admin)), { pdfjs });
  assert.strictEqual(w.mode, 'worker'); assert.strictEqual(a.mode, 'admin');
  for (const r of [w.record, a.record]) {
    assert.strictEqual(r.cas_no, '67-63-0');
    assert.strictEqual(r.name_en, 'Isopropyl alcohol');
    assert.deepStrictEqual([r.bp, r.fp, r.vp, r.sg], ['83ºC', '11.7ºC', '4.4kPa', '0.79']);
    assert.strictEqual(r.health.length, 4);
    assert.strictEqual(r.hazard_classes.length, 4);
    assert.strictEqual(r.spill.length, 8);
    assert.strictEqual(r.exposure.length, 4);
    assert.strictEqual(r.ppe, '방독마스크, 보안경, 내화학장갑, 보호복');
    assert.strictEqual(r.aid_eye, '물로 조심해서 씻고 콘택트렌즈를 제거하세요.');
    assert.strictEqual(r.aid_skin, '화상이 발생한 경우, 찬물로 식힌 후 피부에 들러붙은 옷은 제거하지 마세요.');
  }
  assert.deepStrictEqual(w.record.handling_short, ['마개 개봉 시 주의', '음식물 섭취 또는 흡연 금지', '취급 부위를 철저히 세척']);
  assert.strictEqual(a.record.handling.length, 6); assert.strictEqual(a.record.storage.length, 4); assert.strictEqual(a.record.fire.length, 3);
  assert.strictEqual(a.record.reg_osh, '작업환경측정대상물질,관리대상유해물질,특수건강진단대상물질');
  assert.strictEqual(a.record.reg_chem, '해당없음'); assert.strictEqual(a.record.reg_dang, '해당없음');
  console.log('통과 근로자용·관리자용 PDF 항목 전체 일치');
})().catch(e => { console.error(e); process.exit(1); });
