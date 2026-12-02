/*
 * 공단 CHEM-i PDF(근로자용·관리자용 2장) → MSDS 레코드 항목 추출
 * - 글자: pdf.js 로 좌표와 함께 읽어 C·H·E·M 항목에 배치
 * - GHS 그림문자, 건강영향 키워드: 원본에서 이미지로 잘라 그대로 사용 (글자가 아닌 그림이라서)
 * - 결과는 반드시 등록 화면에서 사람이 확인한 뒤 저장
 */
(function (root) {
  'use strict';

  var CAS_RE = /^\d{2,7}-\d{2}-\d$/;

  // 같은 줄(y)에서 가까운 글자 조각을 이어 붙여 '덩어리(segment)'로 만든다. 간격이 크면 다른 칸.
  function segmentsOf(items) {
    var its = items.filter(function (it) { return it.str && it.str.trim(); }).map(function (it) {
      return { x: it.transform[4], y: it.transform[5], w: it.width || 0, h: it.height || Math.abs(it.transform[3]) || 0, s: it.str };
    }).sort(function (a, b) { return b.y - a.y || a.x - b.x; });
    var rows = [];
    its.forEach(function (it) {
      var row = rows.length && Math.abs(rows[rows.length - 1].y - it.y) <= 2.5 ? rows[rows.length - 1] : null;
      if (!row) { row = { y: it.y, items: [] }; rows.push(row); }
      row.items.push(it);
    });
    var segs = [];
    rows.forEach(function (row) {
      row.items.sort(function (a, b) { return a.x - b.x; });
      var cur = null;
      row.items.forEach(function (it) {
        var gap = cur ? it.x - cur.x2 : 99;
        if (cur && gap <= 15) {
          cur.text += (gap > 2.5 && !/^[,.)]/.test(it.s) && !/\($/.test(cur.text) ? ' ' : '') + it.s;
          cur.x2 = Math.max(cur.x2, it.x + it.w); cur.h = Math.max(cur.h, it.h);
        } else {
          cur = { x: it.x, x2: it.x + it.w, y: row.y, h: it.h, text: it.s };
          segs.push(cur);
        }
      });
    });
    segs.forEach(function (s) {
      s.text = s.text.replace(/\s+/g, ' ').trim();
      var m = s.text.match(/^([■◆▪•])\s*/);
      s.bullet = m ? m[1] : '';
      if (m) s.text = s.text.slice(m[0].length).trim();
    });
    return segs;
  }

  // 글머리표 목록: 줄바꿈된 뒷줄은 앞 항목에 붙이고, 세로 간격이 크면 다른 목록으로 나눔
  function bulletGroups(segs, gapLimit) {
    var groups = [], cur = null, last = null;
    segs.slice().sort(function (a, b) { return b.y - a.y; }).forEach(function (s) {
      if (last && last.y - s.y > (gapLimit || 25)) cur = null;
      if (s.bullet) {
        if (!cur) { cur = []; groups.push(cur); }
        cur.push(s.text);
      } else if (cur && cur.length) {
        cur[cur.length - 1] += ' ' + s.text;
      }
      last = s;
    });
    return groups;
  }

  function byRows(segs, tol) {
    var rows = [];
    segs.slice().sort(function (a, b) { return b.y - a.y || a.x - b.x; }).forEach(function (s) {
      var r = rows.length && rows[rows.length - 1][0].y - s.y <= (tol || 3) ? rows[rows.length - 1] : null;
      if (r) r.push(s); else rows.push([s]);
    });
    rows.forEach(function (r) { r.sort(function (a, b) { return a.x - b.x; }); });
    return rows;
  }

  // 줄이 바뀔 때: 앞줄이 조사·어미로 끝나면 띄어 쓰고, 단어 중간에서 잘린 경우(예: 콘택트렌/즈를)는 붙임
  var WORD_END = /[로을를은는이가고서며에의와과도면게한된후때지해등및나던운인할수요다음됨함,.)]$/;
  function joinLines(segs) {
    var sorted = segs.slice().sort(function (a, b) { return b.y - a.y || a.x - b.x; });
    var out = '', prevY = null;
    sorted.forEach(function (s) {
      if (!out) out = s.text;
      else if (Math.abs(prevY - s.y) <= 2.5) out += ' ' + s.text;
      else out += (/[가-힣]$/.test(out) && /^[가-힣]/.test(s.text) && !WORD_END.test(out) ? '' : ' ') + s.text;
      prevY = s.y;
    });
    return out.replace(/\s+/g, ' ').trim();
  }

  function parsePage1(segs, out, crops) {
    var title = segs.reduce(function (a, b) { return b.h > a.h ? b : a; });
    out.name_kr = title.text;
    var en = segs.filter(function (s) { return s !== title && s.y < title.y && s.y > title.y - 45 && /[A-Za-z]/.test(s.text) && s.h >= 11; })[0];
    if (en) out.name_en = en.text;
    out.summary = joinLines(segs.filter(function (s) { return s.h >= 13 && s !== title && s !== en && s.y < title.y - 20 && s.y > title.y - 130; }));

    var cas = segs.filter(function (s) { return CAS_RE.test(s.text); })[0];
    if (!cas) throw new Error('CAS 번호를 찾지 못했습니다. 공단 CHEM-i 근로자용·관리자용 PDF가 맞는지 확인하세요.');
    out.cas_no = cas.text;

    // C: CAS 아래 같은 열의 글 → 간격으로 [유사명] / [상태] 구분
    var below = segs.filter(function (s) { return Math.abs(s.x - cas.x) < 6 && s.y < cas.y && s.y > cas.y - 100; }).sort(function (a, b) { return b.y - a.y; });
    var groups = [], prev = null;
    below.forEach(function (s) { if (!prev || prev.y - s.y > 14) groups.push([]); groups[groups.length - 1].push(s); prev = s; });
    if (groups[0]) out.aliases = joinLines(groups[0]).split(/\s*,\s*/).filter(Boolean);
    if (groups[1]) out.state = joinLines(groups[1]);
    var lowestC = below.length ? below[below.length - 1].y : cas.y - 60;

    // 유해성·위험성 분류 (◆)
    var dia = segs.filter(function (s) { return s.bullet === '◆'; });
    out.hazard_classes = byRows(dia).reduce(function (a, r) { return a.concat(r.map(function (s) { return s.text; })); }, []);

    // 물리화학적 특성: C 아래, 왼쪽 열에서 칸이 가장 많은 줄
    var physRows = byRows(segs.filter(function (s) { return s.x < 330 && s.y < lowestC - 5 && s.y > lowestC - 100 && !s.bullet; }));
    var phys = physRows.sort(function (a, b) { return b.length - a.length; })[0] || [];
    var physY = phys.length ? phys[0].y : lowestC - 60;
    out.bp = phys[0] ? phys[0].text : ''; out.fp = phys[1] ? phys[1].text : '';
    out.vp = phys[2] ? phys[2].text : ''; out.sg = phys[3] ? phys[3].text : '';

    // H 건강영향: 설명 글 (키워드는 그림이라 잘라서 사용)
    var hs = segs.filter(function (s) { return !s.bullet && s.x > 230 && s.y < physY - 40 && s.y > physY - 200; });
    var slots = [];
    hs.forEach(function (s) {
      var col = s.x < 420 ? 0 : 1;
      var slot = slots.filter(function (t) { return t.col === col && Math.abs(t.lastY - s.y) <= 18; })[0];
      if (!slot) { slot = { col: col, segs: [], lastY: s.y }; slots.push(slot); }
      slot.segs.push(s); slot.lastY = s.y;
    });
    slots.forEach(function (t) {
      var ys = t.segs.map(function (s) { return s.y + s.h / 2; });
      t.cy = (Math.max.apply(null, ys) + Math.min.apply(null, ys)) / 2;
      t.x = Math.min.apply(null, t.segs.map(function (s) { return s.x; }));
    });
    slots.sort(function (a, b) { return Math.abs(a.cy - b.cy) > 25 ? b.cy - a.cy : a.col - b.col; });
    // 오른쪽 열 키워드 그림은 왼쪽 열 설명 글이 끝난 뒤부터 자름
    var leftEnd = Math.max.apply(null, [0].concat(hs.filter(function (s) { return s.x < 420; }).map(function (s) { return s.x2; })));
    out.health = slots.map(function (t) {
      var h = { k: '', d: joinLines(t.segs) };
      if (crops) crops.push({ target: h, page: 1, x1: Math.max(t.x - 140, t.col ? leftEnd + 4 : 0), x2: t.x - 6, y1: t.cy - 27, y2: t.cy + 27 });
      return h;
    });
    var healthBottom = hs.length ? Math.min.apply(null, hs.map(function (s) { return s.y; })) : physY - 200;

    // 취급·저장: ■ 목록(관리자용) 또는 그림 설명 2줄(근로자용)
    var low = segs.filter(function (s) { return s.y < healthBottom - 15; });
    if (low.some(function (s) { return s.bullet === '■'; })) {
      var g = bulletGroups(low.filter(function (s) { return s.bullet === '■' || s.x > 110; }), 30);
      out.handling = g[0] || []; out.storage = g[1] || [];
    } else {
      var rows = byRows(low, 4);
      out.handling_short = rows[0] ? rows[0].map(function (s) { return s.text; }) : [];
      out.storage_short = rows[1] ? rows[1].map(function (s) { return s.text; }) : [];
    }

    // GHS 그림문자 상자: ◆ 목록 바로 위
    if (crops && dia.length) {
      var dx = Math.min.apply(null, dia.map(function (s) { return s.x; }));
      var dy = Math.max.apply(null, dia.map(function (s) { return s.y; }));
      crops.push({ target: out, key: 'ghs_img', page: 1, x1: dx - 6, x2: dx + 210, y1: dy + 31, y2: dy + 92, trim: true });
    }
  }

  function parsePage2(segs, out) {
    var aidHead = segs.filter(function (s) { return /^(눈에 들어|피부에 접촉|흡입했을|먹었을)/.test(s.text); });
    var aidTop = aidHead.length ? Math.max.apply(null, aidHead.map(function (s) { return s.y; })) : 0;
    var mBullets = segs.filter(function (s) { return s.bullet === '■' && s.x < 140 && s.y > aidTop + 10; });
    var mTop = mBullets.length ? Math.max.apply(null, mBullets.map(function (s) { return s.y; })) : 560;

    // E 영역
    var e = segs.filter(function (s) { return s.y > mTop + 40; });
    out.exposure = byRows(e.filter(function (s) { return s.x < 300; })).map(function (r) { return r.map(function (s) { return s.text; }).join(' '); });
    var ppeSeg = e.filter(function (s) { return /개인보호구\s*\(/.test(s.text); })[0] || e.filter(function (s) { return /개인보호구\s*\(/.test(s.text.replace(/\s/g, '')); })[0];
    var ppeText = ppeSeg ? ppeSeg.text : out.exposure.filter(function (t) { return /개인보호구\s*\(/.test(t); })[0];
    if (ppeText) { var m = ppeText.replace(/\s*,\s*/g, ', ').match(/\(([^)]+)\)/); if (m) out.ppe = m[1].trim(); }

    // 규제현황 (관리자용)
    var LAW = { '산업안전보건법': 'reg_osh', '화학물질관리법': 'reg_chem', '위험물안전관리법': 'reg_dang' };
    var cur = null;
    byRows(e.filter(function (s) { return s.x >= 320 && !/개인보호구/.test(s.text); })).forEach(function (row) {
      var text = row.map(function (s) { return s.text; }).join(' ').trim();
      var m = text.match(/^(산업안전보건법|화학물질관리법|위험물안전관리법)\s*:?\s*(.*)$/);
      if (m) { cur = LAW[m[1]]; out[cur] = m[2].trim(); }
      else if (cur && text) out[cur] += text.replace(/^:\s*/, '');
    });

    // M: 누출 / 폭발·화재
    var g = bulletGroups(segs.filter(function (s) { return s.y > aidTop + 10 && s.y <= mTop + 2 && s.x < 560; }), 30);
    out.spill = g[0] || [];
    if (g[1]) out.fire = g[1];

    // 응급조치: 각 제목 아래 같은 열의 글
    var KEY = [['눈에 들어', 'aid_eye'], ['피부에 접촉', 'aid_skin'], ['흡입했을', 'aid_inhale'], ['먹었을', 'aid_ingest']];
    aidHead.forEach(function (h) {
      var key = KEY.filter(function (k) { return h.text.indexOf(k[0]) === 0; })[0][1];
      var next = aidHead.filter(function (o) { return o !== h && Math.abs(o.x - h.x) < 10 && o.y < h.y; }).sort(function (a, b) { return b.y - a.y; })[0];
      var body = segs.filter(function (s) { return aidHead.indexOf(s) < 0 && Math.abs(s.x - h.x) < 12 && s.y < h.y && s.y > (next ? next.y : 60); });
      out[key] = joinLines(body);
    });
  }

  /*
   * data: PDF 파일 바이트(Uint8Array)
   * opts.pdfjs: pdf.js 라이브러리, opts.render: true 면 그림 영역을 잘라 dataURL 로 저장 (브라우저 전용)
   * 결과: { mode: 'worker'|'admin', record: {...} }
   */
  async function parseChemiPdf(data, opts) {
    opts = opts || {};
    var pdfjs = opts.pdfjs || root.pdfjsLib;
    var doc = await pdfjs.getDocument({ data: data, disableFontFace: true, isEvalSupported: false }).promise;
    if (doc.numPages < 2) throw new Error('CHEM-i PDF는 2장이어야 합니다. (현재 ' + doc.numPages + '장)');
    var out = { source: '안전보건공단 화학물질정보(CHEM-i)' };
    var crops = opts.render ? [] : null;
    var p1 = await doc.getPage(1), p2 = await doc.getPage(2);
    parsePage1(segmentsOf((await p1.getTextContent()).items), out, crops);
    parsePage2(segmentsOf((await p2.getTextContent()).items), out);
    var mode = out.reg_osh != null || out.fire ? 'admin' : (out.handling_short ? 'worker' : 'admin');
    if (crops && crops.length) await renderCrops(p1, crops, opts.scale || 3);
    return { mode: mode, record: out };
  }

  async function renderCrops(page, crops, scale) {
    var vp = page.getViewport({ scale: scale });
    var canvas = document.createElement('canvas');
    canvas.width = vp.width; canvas.height = vp.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    var H = page.view[3];
    crops.forEach(function (c) {
      var sx = Math.max(0, c.x1 * scale), sy = Math.max(0, (H - c.y2) * scale);
      var sw = Math.min(canvas.width - sx, (c.x2 - c.x1) * scale), sh = Math.min(canvas.height - sy, (c.y2 - c.y1) * scale);
      if (sw <= 0 || sh <= 0) return;
      if (c.trim) { var t = trimBox(canvas, sx, sy, sw, sh); sx = t[0]; sy = t[1]; sw = t[2]; sh = t[3]; }
      var cv = document.createElement('canvas'); cv.width = sw; cv.height = sh;
      cv.getContext('2d').drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
      var url = cv.toDataURL('image/png');
      if (c.key) c.target[c.key] = url; else c.target.img = url;
    });
  }

  // 그림문자(빨간 마름모·검정 기호) 둘레만 남기고 여백·테두리를 잘라냄
  function trimBox(canvas, sx, sy, sw, sh) {
    var d = canvas.getContext('2d').getImageData(sx, sy, sw, sh).data;
    var minX = sw, minY = sh, maxX = -1, maxY = -1;
    for (var y = 0; y < sh; y++) for (var x = 0; x < sw; x++) {
      var i = (y * sw + x) * 4;
      var r = d[i], g = d[i + 1], b = d[i + 2];
      if (Math.max(r, g, b) < 110 || (r > 150 && g < 110 && b < 110)) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    }
    if (maxX < 0) return [sx, sy, sw, sh];
    var pad = 4;
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    return [sx + minX, sy + minY, Math.min(sw - minX, maxX - minX + 1 + pad * 2), Math.min(sh - minY, maxY - minY + 1 + pad * 2)];
  }

  // 불러온 내용을 기존 레코드에 덮어쓰기 (빈 값은 덮어쓰지 않음)
  function mergeRecord(base, parsed) {
    var r = JSON.parse(JSON.stringify(base || {}));
    Object.keys(parsed).forEach(function (k) {
      var v = parsed[k];
      if (v == null || v === '' || (Array.isArray(v) && !v.length)) return;
      if (k === 'aliases' && Array.isArray(r.aliases)) { r.aliases = r.aliases.concat(v.filter(function (a) { return r.aliases.indexOf(a) < 0; })); return; }
      r[k] = v;
    });
    return r;
  }

  var api = { parseChemiPdf: parseChemiPdf, mergeRecord: mergeRecord, segmentsOf: segmentsOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChemiPdf = api;
})(this);
