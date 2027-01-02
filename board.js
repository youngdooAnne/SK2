const localDateStr = () => {
  let d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};

const defaultYm = () => {
  let d = new Date();
  return String(d.getFullYear()).slice(-2) + '년' + String(d.getMonth() + 1).padStart(2, '0') + '월';
};

const getYmPrefix = () => {
  let v = ($('ymBase').value || '').trim().replace(/[\\/:*?"<>|]/g, '');
  return v || defaultYm();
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
  let c = new Array($('cnt').value.trim(), pmp ? '배수펌프' : '', emp ? '공실' : '').filter(Boolean).join(' ');
  let d = localDateStr();
  return { s, p, pr, sub, l, c, d };
};

const makeFileName = idx => {
  let { p, c } = inf();
  let fShort = flrCode(flr);
  let cUnder = c.replace(/\s+/g, '_');
  return new Array(fShort, p, cUnder, idx + 1).filter(Boolean).join('_').replace(/[\\/:*?"<>|]/g, '') + '.jpg';
};

const drwSingle = (baseCanvas, fileName) => {
  let c = document.createElement('canvas'), W = 1200, H = 900;
  c.width = W; c.height = H;
  let x = c.getContext('2d');
  x.drawImage(baseCanvas, 0, 0, W, H);
  let { s, p, sub, l, c: ct, d } = inf();
  let hasSub = Boolean(sub);
  let bw = 390, bh = hasSub ? 156 : 134, bx = 18, by = H - bh - 18;
  x.fillStyle = 'rgba(255,255,255,0.6)'; x.fillRect(bx, by, bw, bh);
  x.strokeStyle = '#1e3a8a'; x.lineWidth = 3; x.strokeRect(bx, by, bw, bh);
  x.fillStyle = '#111';
  let sFont = s.length > 20 ? 13.5 : 16;
  x.font = 'bold ' + sFont + 'px sans-serif';
  x.fillText(s, bx + 12, by + 21, bw - 24);

  x.fillStyle = '#1d4ed8'; x.font = 'bold 17px sans-serif';
  const locPrefix = '위치: ';
  const prefixW = x.measureText(locPrefix).width;
  const valStartX = bx + 12 + prefixW;
  const maxValW = bw - 24 - prefixW;
  x.fillText(locPrefix, bx + 12, by + 45);
  x.fillText(new Array(l, p).filter(Boolean).join(' / ') || '-', valStartX, by + 45, maxValW);

  let nextY = by + 69;
  if (hasSub) {
    x.font = 'bold 16px sans-serif';
    x.fillText(sub, valStartX, by + 67, maxValW);
    nextY = by + 91;
  }

  x.fillStyle = '#111'; x.font = '16px sans-serif';
  x.fillText('내용: ' + (ct || '-'), bx + 12, nextY, bw - 24);
  x.fillStyle = '#333'; x.font = '15px sans-serif';
  x.fillText('일자: ' + d, bx + 12, nextY + 23, bw - 24);
  x.fillStyle = '#1e293b'; x.font = '12px sans-serif';
  x.fillText('파일: ' + fileName, bx + 12, nextY + 45, bw - 24);
  return c;
};
const drwGroup = (g, fileName) => {
  let list = g.imgs;
  if (list.length === 1) return drwSingle(list.at(0), fileName);
  if (list.length === 2) {
    let s1 = drwSingle(list.at(0), fileName), s2 = drwSingle(list.at(1), fileName);
    let c = document.createElement('canvas'); c.width = 2420; c.height = 900;
    let x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 2420, 900);
    x.drawImage(s1, 0, 0); x.drawImage(s2, 1220, 0);
    return c;
  }
  let c = document.createElement('canvas'); c.width = 2420; c.height = 1820;
  let x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 2420, 1820);
  const pos = new Array(new Array(0, 0), new Array(1220, 0), new Array(0, 920), new Array(1220, 920));
  list.slice(0, 4).forEach((im, idx) => {
    let sub = drwSingle(im, fileName);
    let xy = pos.at(idx);
    x.drawImage(sub, xy.at(0), xy.at(1));
  });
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
