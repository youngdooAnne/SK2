const localDateStr = () => {
  const d = new Date();
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const h24 = d.getHours();
  const ampm = h24 < 12 ? '오전' : '오후';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const min = String(d.getMinutes()).padStart(2, '0');
  const sec = String(d.getSeconds()).padStart(2, '0');
  return `${yy}. ${mm}. ${dd}    ${ampm} ${h12}:${min}:${sec}`;
};

const defaultYm = () => {
  let d = new Date();
  return String(d.getFullYear()).slice(-2) + '년' + String(d.getMonth() + 1).padStart(2, '0') + '월';
};

const sortGroups = () => {
  groups.sort((a, b) => (a.imgs.length - b.imgs.length) || (a.id - b.id));
};

const resizeToBoardBase = im => {
  let c = document.createElement('canvas'), W = 1200, H = 900;
  c.width = W; c.height = H;
  let x = c.getContext('2d');
  let tr = W / H, ir = im.width / im.height, sx = 0, sy = 0, sw = im.width, sh = im.height;
  if (ir > tr) { sw = im.height * tr; sx = (im.width - sw) / 2; }
  else { sh = im.width / tr; sy = (im.height - sh) / 2; }
  x.drawImage(im, sx, sy, sw, sh, 0, 0, W, H);
  return c;
};

const inf = () => {
  let s = $('site').value.trim(), pr = $('pit').value.trim();
  let p = pr ? ('PIT-' + pr) : '';
  let sub = (typeof pitSubLoc !== 'undefined' && pitSubLoc) ? ('(' + pitSubLoc + ')') : '';
  let l = new Array(dng, flr).filter(Boolean).join(' ');
  let rawCnt = $('cnt').value.trim();
  let tokens = rawCnt ? rawCnt.split(/\s+/) : [];
  if (pmp && !tokens.includes('배수펌프')) tokens.push('배수펌프');
  if (emp && !tokens.includes('공실')) tokens.push('공실');
  let c = tokens.filter(Boolean).join(' ');
  let d = localDateStr();
  return { s, p, pr, sub, l, c, d };
};

const makeFileName = idx => {
  let { p, sub, c } = inf();
  let fShort = flrCode(flr);
  let dongFull = dng ? (sub ? (dng + sub) : dng) : (sub || '');
  let cUnder = c.replace(/\s+/g, '_');
  return new Array(fShort, p, dongFull, cUnder, idx + 1).filter(Boolean).join('_').replace(/[\\/:*?"<>|]/g, '') + '.jpg';
};

const drawImageCover = (ctx, img, dx, dy, dw, dh) => {
  const ir = img.width / img.height;
  const tr = dw / dh;
  let sx = 0, sy = 0, sw = img.width, sh = img.height;
  if (ir > tr) {
    sw = img.height * tr;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / tr;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
};

const drawBoardOverlay = (x, fileName, boxX, boxBottomY, scale = 1) => {
  let { s, p, sub, l, c: ct, d } = inf();
  let hasSub = Boolean(sub);

  let sFont = (s.length > 20 ? 13.5 : 16) * scale;
  const locPrefix = '위치: ';
  const locVal = new Array(l, p).filter(Boolean).join(' / ') || '-';
  const cntText = '내용: ' + (ct || '-');
  const dateText = '일자: ' + d;
  const fileText = '파일: ' + fileName;

  x.font = 'bold ' + sFont + 'px sans-serif';
  const wSite = x.measureText(s).width;
  x.font = 'bold ' + (16 * scale) + 'px sans-serif';
  const prefixW = x.measureText(locPrefix).width;
  const wLoc = prefixW + x.measureText(locVal).width;
  x.font = 'bold ' + (16 * scale) + 'px sans-serif';
  const wSub = hasSub ? (prefixW + x.measureText(sub).width) : 0;
  x.font = (16 * scale) + 'px sans-serif';
  const wCnt = x.measureText(cntText).width;
  x.font = (15 * scale) + 'px sans-serif';
  const wDate = x.measureText(dateText).width;
  x.font = (12 * scale) + 'px sans-serif';
  const wFile = x.measureText(fileText).width;

  const pad = Math.round(12 * scale);
  const maxLineW = Math.max(wSite, wLoc, wSub, wCnt, wDate, wFile);
  let bw = Math.min(Math.round(680 * scale), Math.max(Math.round(250 * scale), Math.ceil(maxLineW) + pad * 2 + 2));
  let bh = Math.round((hasSub ? 156 : 134) * scale);
  let bx = boxX;
  let by = boxBottomY - bh;

  x.fillStyle = 'rgba(255,255,255,0.6)';
  x.fillRect(bx, by, bw, bh);
  x.strokeStyle = '#1e3a8a';
  x.lineWidth = Math.max(2, Math.round(3 * scale));
  x.strokeRect(bx, by, bw, bh);

  x.fillStyle = '#111';
  x.font = 'bold ' + sFont + 'px sans-serif';
  x.fillText(s, bx + pad, by + Math.round(21 * scale), bw - pad * 2);

  x.fillStyle = '#1d4ed8';
  x.font = 'bold ' + (16 * scale) + 'px sans-serif';
  const valStartX = bx + pad + prefixW;
  const maxValW = bw - pad * 2 - prefixW;
  x.fillText(locPrefix, bx + pad, by + Math.round(45 * scale));
  x.fillText(locVal, valStartX, by + Math.round(45 * scale), maxValW);

  let nextY = by + Math.round(69 * scale);
  if (hasSub) {
    x.font = 'bold ' + (16 * scale) + 'px sans-serif';
    x.fillText(sub, valStartX, by + Math.round(67 * scale), maxValW);
    nextY = by + Math.round(91 * scale);
  }

  x.fillStyle = '#111';
  x.font = (16 * scale) + 'px sans-serif';
  x.fillText(cntText, bx + pad, nextY, bw - pad * 2);
  x.fillStyle = '#333';
  x.font = (15 * scale) + 'px sans-serif';
  x.fillText(dateText, bx + pad, nextY + Math.round(23 * scale), bw - pad * 2);
  x.fillStyle = '#1e293b';
  x.font = (12 * scale) + 'px sans-serif';
  x.fillText(fileText, bx + pad, nextY + Math.round(45 * scale), bw - pad * 2);
};

const drwSingle = (baseCanvas, fileName, withBoard = true) => {
  let c = document.createElement('canvas'), W = 1200, H = 900;
  c.width = W; c.height = H;
  let x = c.getContext('2d');
  x.drawImage(baseCanvas, 0, 0, W, H);
  if (withBoard) drawBoardOverlay(x, fileName, 18, H - 18, 1);
  return c;
};
const drwGroup = (g, fileName) => {
  let list = g.imgs;
  if (list.length === 1) return drwSingle(list.at(0), fileName, true);

  let c = document.createElement('canvas');
  c.width = 2420;
  c.height = 1820;
  let x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, 2420, 1820);

  if (list.length === 2) {
    drawImageCover(x, list.at(0), 0, 0, 1200, 1820);
    drawImageCover(x, list.at(1), 1220, 0, 1200, 1820);
    drawBoardOverlay(x, fileName, 24, 1820 - 24, 1.35);
    return c;
  }

  if (list.length === 3) {
    drawImageCover(x, list.at(0), 0, 0, 1200, 1820);
    drawImageCover(x, list.at(1), 1220, 0, 1200, 900);
    drawImageCover(x, list.at(2), 1220, 920, 1200, 900);
    drawBoardOverlay(x, fileName, 24, 1820 - 24, 1.35);
    return c;
  }

  const pos = new Array(new Array(0, 0), new Array(1220, 0), new Array(0, 920), new Array(1220, 920));
  list.slice(0, 4).forEach((im, idx) => {
    let xy = pos.at(idx);
    x.drawImage(im, xy.at(0), xy.at(1), 1200, 900);
  });
  drawBoardOverlay(x, fileName, 24, 900 - 24, 1.25);
  return c;
};

const updMergeBar = () => {
  let selGroups = groups.filter(g => g.sel);
  if (groups.length < 2 || selGroups.length === 0) {
    $('mBar').style.display = 'none';
    return;
  }
  $('mBar').style.display = 'flex';
  let selImgCnt = selGroups.reduce((a, g) => a + g.imgs.length, 0);
  if (selGroups.length >= 2 && selImgCnt >= 2 && selImgCnt <= 4) {
    $('mergeBtn').disabled = false;
    $('mergeBtn').textContent = '🔗 ' + selImgCnt + '장 합치기';
  } else if (selImgCnt > 4) {
    $('mergeBtn').disabled = true;
    $('mergeBtn').textContent = '⚠️ 최대 4장 초과 (' + selImgCnt + '장)';
  } else {
    $('mergeBtn').disabled = true;
    $('mergeBtn').textContent = '🔗 1개 더 선택 (' + selImgCnt + '장)';
  }

  if (selGroups.length === 2) {
    let i1 = groups.indexOf(selGroups.at(0)) + 1;
    let i2 = groups.indexOf(selGroups.at(1)) + 1;
    $('swapBtn').disabled = false;
    $('swapBtn').textContent = '⇄ #' + i1 + '↔#' + i2 + ' 바꾸기';
  } else {
    $('swapBtn').disabled = true;
    $('swapBtn').textContent = '⇄ 바꾸기';
  }
};

const rnd = () => {
  updMergeBar();
  $('prev').innerHTML = '';
  groups.forEach((g, i) => {
    let fn = makeFileName(i);
    let c = drwGroup(g, fn);
    let d = document.createElement('div');
    d.className = 'pitem' + (g.sel ? ' sel' : '') + (svd ? ' saved' : '');
    let im = document.createElement('img');
    im.src = c.toDataURL('image/jpeg', .85);
    d.appendChild(im);

    let topBar = document.createElement('div');
    topBar.className = 'ptop';

    let chkBtn = document.createElement('button');
    chkBtn.type = 'button';
    chkBtn.className = 'sbtn-chk' + (g.sel ? ' on' : '');
    chkBtn.textContent = g.sel ? ('✔ #' + (i + 1) + ' 선택됨 (' + g.imgs.length + '장)') : ('⬜ #' + (i + 1) + ' 선택 (' + g.imgs.length + '장)');
    chkBtn.onclick = () => { g.sel = !g.sel; rnd(); };
    topBar.appendChild(chkBtn);

    if (g.imgs.length > 1) {
      let unBtn = document.createElement('button');
      unBtn.type = 'button';
      unBtn.className = 'ubtn';
      unBtn.textContent = '🔓 ' + g.imgs.length + '장 풀기';
      unBtn.onclick = () => {
        let split = g.imgs.map(singleIm => ({ id: nextGid++, imgs: new Array(singleIm), sel: false }));
        groups.splice(i, 1, ...split);
        sortGroups();
        unsv(); rnd();
        speakNow('합치기 해제했습니다');
        log('합치기 해제됨');
      };
      topBar.appendChild(unBtn);
    }

    if (svd) {
      let b = document.createElement('span');
      b.className = 'badge';
      b.textContent = '✔ 저장됨 (#' + (i + 1) + ')';
      topBar.appendChild(b);
    }
    d.appendChild(topBar);

    let dl = document.createElement('button');
    dl.type = 'button';
    dl.className = 'dbtn';
    dl.textContent = '삭제';
    dl.onclick = () => {
      groups.splice(i, 1);
      unsv(); rnd();
      log('항목 삭제됨');
    };
    d.appendChild(dl);
    $('prev').appendChild(d);
  });
};
