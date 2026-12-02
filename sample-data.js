/*
 * 개발·검사용 샘플 데이터 (가상)
 * - 물질명·CAS와 IPA의 공단 PDF 항목은 공단 공개자료, 제품명·제조사·관리번호·Lot 등은 모두 가상 값
 * - 실제 사내 데이터는 이 파일에 넣지 말 것
 */
var MSDS_SAMPLE_DATA = [
  { id: 'sample-1', code: 'SMP-001', product: '아세톤 1L (가상 제품)', category: '세척제', model: 'AC-1000', manufacturer: '가상화학', process: '조립실 A', purpose: '세정',
    components: [{ name: '아세톤', cas: '67-64-1', content: '99.5%' }], rev_date: '2025-03-10', rev_note: '최초작성', last_check: '2025-11-20',
    unit: 'EA', qty: '2', freq: '주 1회', waste: 'O', legal: { mgmt: true, measure: true, exam: true }, ppe_flags: { resp: true, eye: true, glove: true },
    lots: [{ stock: '2 ea', made_date: '2025-06-01', doe: '2026-12-20', basis: '개봉일로부터 12개월', disposed_date: '', note: '가상 Lot A' }], note: '' },
  { id: 'sample-2', code: 'SMP-002', product: 'IPA 세정제 (가상 제품)', category: 'IPA', model: 'IPA-500', manufacturer: '가상화학', process: '광학 클린룸', purpose: '렌즈·미러 세정',
    components: [{ name: '이소프로필 알콜', cas: '67-63-0', content: '99.9%' }], rev_date: '2024-06-01', rev_note: '최초작성', last_check: '2025-12-15',
    unit: 'EA', qty: '4', freq: '매일', waste: 'O', legal: { mgmt: true, measure: true, exam: true }, ppe_flags: { resp: true, eye: true, body: true, glove: true },
    lots: [{ stock: '1 ea', made_date: '2026-01-10', doe: '2028-01-09', basis: '제조일로부터 24개월', disposed_date: '', note: '가상 Lot B' },
      { stock: '1 ea', made_date: '2024-01-05', doe: '2026-01-04', basis: '제조일로부터 24개월', disposed_date: '2026-01-04', disposed: true, note: '가상 Lot A' }],
    note: '', name_kr: '이소프로필 알콜', name_en: 'Isopropyl alcohol', aliases: ['아이소프로판올', '아이소프로필 알코올', '이소프로필 알코올'], cas_no: '67-63-0',
    // ---- CHEM-i 출력 정보 (안전보건공단 CHEM-i 이소프로필 알콜 근로자용·관리자용 공개자료 기준) ----
    source: '안전보건공단 화학물질정보(CHEM-i)', kosha_revision: '2025-08-08',
    summary: '흡입 또는 피부접촉을 통해 신체에 흡수되고 피부점막자극과 중추신경장해, 간독성, 신장독성 및 생식기능의 이상을 유발할 수 있습니다.',
    state: '무색의 매우 약한 냄새 또는 알코올 냄새가 나는 액체', bp: '83℃', fp: '11.7℃', vp: '4.4kPa', sg: '0.79',
    ghs: ['GHS02', 'GHS07', 'GHS08'], hazard_classes: ['인화성 액체', '눈 자극성', '흡인유해성', '마취작용'],
    health: [{ k: '눈', d: '심한 눈 자극 유발' }, { k: '신경', d: '중추신경계 이상 유발' }, { k: '흡입', d: '호흡기계 자극 유발' }, { k: '생식', d: '태아 또는 생식능력에 손상을 일으킬 수 있음' }],
    handling_short: ['마개 개봉 시 주의', '음식물 섭취 또는 흡연 금지', '취급 부위를 철저히 세척'],
    storage_short: ['직사광선 주의', '용기 밀폐', '환기가 잘 되는 곳에 보관'],
    handling: ['용기에 잔류물이 있을 경우 MSDS 및 경고표지의 예방조치를 참고하세요.', '조심스럽게 마개를 개봉하세요.', '취급 중에는 먹거나, 마시거나, 흡연하지 마세요.',
      '취급 후에는 취급 부위를 철저히 씻으세요.', '환기가 잘 되는 곳에서만 사용하세요.', '폭발 위험 장소에서는 방폭형 전기기계기구 사용 및 환기 조치를 하세요.'],
    storage: ['빈 드럼통은 완전히 비우고 잘 막아 드럼 조절기 또는 적절한 위치로 옮기세요.', '음식물과 격리하여 보관하세요.', '열에 노출되지 않도록 하세요(금연).',
      '직사광선을 피하고 서늘하고 환기가 잘 되는 곳에 밀폐하여 보관하세요.'],
    exposure: ['공정격리 및 국소배기장치 설치', '먼지, 흄, 또는 미스트를 발생하는 경우 환기 실시', '세안 설비와 안전 샤워 설치', '개인보호구를 착용하여 신체보호'],
    ppe: '방독마스크, 보안경, 내화학장갑, 보호복',
    reg_osh: '작업환경측정대상물질, 관리대상유해물질, 특수건강진단대상물질', reg_chem: '해당없음', reg_dang: '해당없음',
    spill: ['누출된 것을 즉시 닦고 예방조치를 준수하세요.', '모든 점화원을 제거하세요.', '물질 취급 시 모든 장비를 접지하세요.', '오염지역을 환기하고 격리하세요.',
      '환경보호를 위해 수로, 하수구, 지하실, 밀폐공간으로 유입되지 않도록 하세요.', '액체를 흡수시켜 제거하고 오염지역을 세제와 물로 씻어내세요.',
      '건조된 모래, 흙 등 비가연성 물질로 흡수시킨 후 화학폐기물 용기에 넣으세요.', '다량 누출 시 액체 누출물과 떨어진 곳에 도랑을 설치하세요.'],
    fire: ['소화 시 알코올 거품, 이산화탄소, 물분무를 사용하세요.', '대부분의 증기는 지면을 따라 확산되어 저지대나 밀폐된 공간에 축적될 수 있습니다.',
      '격렬하게 중합반응하여 화재 또는 폭발을 일으킬 수 있습니다.'],
    aid_eye: '물로 조심해서 씻고 콘택트렌즈를 제거하세요.', aid_skin: '화상이 발생한 경우, 찬물로 식힌 후 피부에 들러붙은 옷은 제거하지 마세요.',
    aid_inhale: '호흡이 없는 경우, 인공호흡을 실시하세요.', aid_ingest: '입을 씻어내고 토하게 하지 마세요.' },
  { id: 'sample-3', code: 'SMP-003', product: '경화제 (가상, MSDS 미확보 예시)', category: '경화제', model: 'HD-77', manufacturer: '테스트케미칼',
    components: [], legal: {}, ppe_flags: {}, waste: 'O',
    lots: [{ stock: '1 ea', made_date: '2026-03-01', doe: '2026-12-15', basis: '유효기간 표기 유', disposed_date: '', note: '가상 Lot C' }],
    note: '시유효성 자재만 있고 MSDS 자료가 없는 예시' }
];
