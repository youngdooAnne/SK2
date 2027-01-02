const K = 'sk2_voice_v11', PIT_MAP_KEY = 'sk2_pit_map_v1', $ = id => document.getElementById(id);
const VER_LOG_KEY = 'sk2_ver_logs_v1';
let diagLines = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem(VER_LOG_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch (e) { return []; }
})();

const renderDiagBox = () => {
  const el = $('diag');
  if (!el) return;
  el.style.maxHeight = '96px';
  el.style.overflowY = 'auto';
  el.style.textAlign = 'left';
  el.style.padding = '7px 10px';
  el.innerHTML = diagLines.map((line, i) => {
    const isSavedLine = line.includes('직전 완료');
    const style = i === 0
      ? 'color:#0f172a;font-weight:700;'
      : (isSavedLine ? 'color:#1d4ed8;font-weight:700;border-top:1px dashed #cbd5e1;' : 'color:#64748b;font-weight:400;border-top:1px dashed #cbd5e1;');
    return `<div style="padding:2px 0;${style}">${line}</div>`;
  }).join('');
  el.scrollTop = 0;
};

const log = (m, persistVer = false) => {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const entry = `${hh}:${mm}:${ss} | ${m}`;
  diagLines.unshift(entry);
  if (diagLines.length > 50) diagLines.length = 50;
  if (persistVer) {
    try {
      const prev = JSON.parse(localStorage.getItem(VER_LOG_KEY) || '[]');
      const next = [entry, ...(Array.isArray(prev) ? prev : [])].slice(0, 35);
      localStorage.setItem(VER_LOG_KEY, JSON.stringify(next));
    } catch (e) {}
  }
  renderDiagBox();
};

const DONG_LIST = ['101동','102동','103동','104동','105동','106동','107동','108동','109동','후문쪽좌측','후문쪽우측'];
const FLOOR_LIST = ['지하 1층','지하 2층','지하 3층','지하 4층'];

let dng = '', flr = '', pmp = false, emp = false, groups = [], svd = false, dirH = null, subHandles = {};
let lst = { txt: '아직 저장 내역 없음', pit: '', flr: '' }, pitHist = {};
let activeRec = null, nextGid = 1, pitSpeakTimer = null;
let createdYmList = [], curSelYear = '', curSelMonth = '', openYmType = '';
const cloneDefaultPitMap = () => JSON.parse(JSON.stringify(window.DEFAULT_PIT_MAP || {}));
let PIT_MAP = cloneDefaultPitMap();

const loadPitMap = () => {
  try {
    const saved = localStorage.getItem(PIT_MAP_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') PIT_MAP = parsed;
    }
  } catch (e) {}
};
const savePitMapStorage = () => {
  try { localStorage.setItem(PIT_MAP_KEY, JSON.stringify(PIT_MAP)); } catch (e) {}
};

const idb = (mode, fn) => new Promise((res, rej) => {
  const req = indexedDB.open('sk2_dir_db', 1);
  req.onupgradeneeded = e => {
    const db = e.target.result;
    if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
  };
  req.onsuccess = e => {
    const db = e.target.result;
    const tx = db.transaction('kv', mode);
    fn(tx.objectStore('kv'), res, rej);
  };
  req.onerror = () => rej(req.error);
});

const saveDirHandle = h => idb('readwrite', (st, res, rej) => { const r = st.put(h, 'sk2_handle'); r.onsuccess = () => res(); r.onerror = () => rej(r.error); }).catch(() => {});
const loadDirHandle = () => idb('readonly', (st, res, rej) => { const r = st.get('sk2_handle'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }).catch(() => null);
const saveFloorMap = (fc, blob) => idb('readwrite', (st, res, rej) => { const r = st.put(blob, 'map_' + fc); r.onsuccess = () => res(); r.onerror = () => rej(r.error); });
const loadFloorMap = fc => idb('readonly', (st, res, rej) => { const r = st.get('map_' + fc); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }).catch(() => null);
const delFloorMap = fc => idb('readwrite', (st, res, rej) => { const r = st.delete('map_' + fc); r.onsuccess = () => res(); r.onerror = () => rej(r.error); }).catch(() => {});

const flrCode = f => ({ '지하 1층': 'B1F', '지하 2층': 'B2F', '지하 3층': 'B3F', '지하 4층': 'B4F' }[f] || '');

const getYmPrefix = () => {
  if (curSelYear && curSelMonth) return (curSelYear + curSelMonth).replace(/[\\/:*?"<>|]/g, '');
  const d = new Date();
  return String(d.getFullYear()).slice(-2) + '년' + String(d.getMonth() + 1).padStart(2, '0') + '월';
};

const cleanDir = () => {
  const ym = getYmPrefix();
  const fc = flrCode(flr);
  return fc ? `${ym}_${fc}` : '';
};

const updPath = () => {
  const ym = getYmPrefix();
  const sub = cleanDir();
  const exists = createdYmList.includes(ym);
  $('pathView').textContent = sub
    ? `Download/SK2/${sub}${exists ? '' : ' (미생성)'}`
    : `Download/SK2/${ym}_(층 선택)`;
  const mkBtn = $('mkDirsBtn');
  if (mkBtn) mkBtn.style.display = exists ? 'none' : 'inline-block';
};

const updateYmButtonsLabel = () => {
  const yBtn = $('ymYearBtn');
  const mBtn = $('ymMonthBtn');
  const ym = getYmPrefix();
  const exists = createdYmList.includes(ym);
  if (yBtn) {
    yBtn.innerHTML = `<span>${curSelYear}</span><span class="dd-arr">${openYmType === 'year' ? '▲' : '▼'}</span>`;
    yBtn.classList.toggle('open', openYmType === 'year');
  }
  if (mBtn) {
    const tag = exists ? ' ✔기존' : ' (신규)';
    mBtn.innerHTML = `<span>${curSelMonth}${tag}</span><span class="dd-arr">${openYmType === 'month' ? '▲' : '▼'}</span>`;
    mBtn.classList.toggle('open', openYmType === 'month');
  }
};

const closeYmPop = () => {
  openYmType = '';
  const pop = $('ymPopCard');
  if (pop) pop.style.display = 'none';
  updateYmButtonsLabel();
};

const renderYmPop = type => {
  const pop = $('ymPopCard');
  if (!pop) return;
  if (openYmType === type) {
    closeYmPop();
    return;
  }
  openYmType = type;
  updateYmButtonsLabel();

  const now = new Date();
  const curY = Number(String(now.getFullYear()).slice(-2));
  pop.innerHTML = '';

  const hdr = document.createElement('div');
  hdr.className = 'ym-pop-hdr';
  hdr.innerHTML = `<span>${type === 'year' ? '📅 저장 연도 선택' : `📅 ${curSelYear} 저장 월 선택 (파란색=기존폴더)`}</span>`;
  const clsB = document.createElement('button');
  clsB.type = 'button';
  clsB.className = 'ym-pop-close';
  clsB.textContent = '닫기 ✕';
  clsB.onclick = closeYmPop;
  hdr.appendChild(clsB);
  pop.appendChild(hdr);

  const grid = document.createElement('div');
  grid.className = type === 'year' ? 'ym-grid-y' : 'ym-grid-m';

  if (type === 'year') {
    const yearSet = new Set();
    for (let y = curY - 1; y <= curY + 2; y++) yearSet.add(String(y).padStart(2, '0') + '년');
    if (curSelYear) yearSet.add(curSelYear);
    createdYmList.forEach(ym => {
      const m = String(ym || '').match(/^(\d{2}년)/);
      if (m) yearSet.add(m.at(1));
    });
    Array.from(yearSet).sort().forEach(yv => {
      const hasAny = createdYmList.some(x => x.startsWith(yv));
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'ym-chip' + (hasAny ? ' has' : '') + (yv === curSelYear ? ' act' : '');
      chip.innerHTML = `${yv}<span class="ym-dot">${hasAny ? '● 폴더있음' : '신규'}</span>`;
      chip.onclick = () => {
        curSelYear = yv;
        updPath();
        if (typeof sv === 'function') sv();
        if (typeof window.pushMetaToGitHub === 'function') window.pushMetaToGitHub();
        renderYmPop('month');
      };
      grid.appendChild(chip);
    });
  } else {
    for (let i = 1; i <= 12; i++) {
      const mv = String(i).padStart(2, '0') + '월';
      const fullYm = curSelYear + mv;
      const isCreated = createdYmList.includes(fullYm);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'ym-chip' + (isCreated ? ' has' : '') + (mv === curSelMonth ? ' act' : '');
      chip.innerHTML = `${mv}<span class="ym-dot">${isCreated ? '✔ 기존폴더' : '미생성'}</span>`;
      chip.onclick = () => {
        curSelMonth = mv;
        closeYmPop();
        updPath();
        if (typeof sv === 'function') sv();
        if (typeof window.pushMetaToGitHub === 'function') window.pushMetaToGitHub();
      };
      grid.appendChild(chip);
    }
  }

  pop.appendChild(grid);
  pop.style.display = 'block';
};

const populateYmSelects = (preferYm = '') => {
  const now = new Date();
  const defY = String(now.getFullYear()).slice(-2) + '년';
  const defM = String(now.getMonth() + 1).padStart(2, '0') + '월';
  const match = String(preferYm || '').match(/^(\d{2}년)(\d{2}월)$/);
  if (match) {
    curSelYear = match.at(1);
    curSelMonth = match.at(2);
  } else {
    if (!curSelYear) curSelYear = defY;
    if (!curSelMonth) curSelMonth = defM;
  }
  updateYmButtonsLabel();
  updPath();
};

if ($('ymYearBtn')) $('ymYearBtn').onclick = () => renderYmPop('year');
if ($('ymMonthBtn')) $('ymMonthBtn').onclick = () => renderYmPop('month');
const renderPitLog = () => {
  const box = $('pitLog');
  if (!flr) {
    box.textContent = '📋 층수를 선택하면 촬영 완료된 피트 번호가 표시됩니다.';
    return;
  }
  const arr = Array.isArray(pitHist[flr]) ? pitHist[flr] : [];
  box.textContent = arr.length ? `${flr} : ${arr.join(', ')}` : `${flr} : 아직 저장된 피트 번호 없음`;
};

const FLOOR_MAPS = [
  { fc: 'B1F', label: '지하 1층' },
  { fc: 'B2F', label: '지하 2층' },
  { fc: 'B3F', label: '지하 3층' },
  { fc: 'B4F', label: '지하 4층' }
];
let curMapUrl = null, curEditFloor = '지하 1층', cfgMapExpanded = false;

const renderCfgList = async () => {
  const box = $('cfgList');
  box.innerHTML = '';

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.style.cssText = 'width:100%;padding:9px 11px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:9px;font-weight:700;font-size:.86rem;color:#0f172a;text-align:left;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;';
  toggleBtn.innerHTML = `<span>📐 층별 배치도 등록/교체</span><span>${cfgMapExpanded ? '▲' : '▼'}</span>`;
  toggleBtn.onclick = async () => {
    cfgMapExpanded = !cfgMapExpanded;
    await renderCfgList();
  };
  box.appendChild(toggleBtn);

  if (!cfgMapExpanded) return;

  for (const item of FLOOR_MAPS) {
    const savedBlob = await loadFloorMap(item.fc);
    const row = document.createElement('div');
    row.className = 'cfg-row';
    const info = document.createElement('div');
    info.innerHTML = `<div class="cfg-info">${item.label} (${item.fc})</div><div class="cfg-st ok">${savedBlob ? '✅ 기기 맞춤 배치도 등록됨' : `📌 GitHub 기본 배치도 (${item.fc}.jpg)`}</div>`;
    row.appendChild(info);

    const btns = document.createElement('div');
    btns.className = 'cfg-btns';
    const upLbl = document.createElement('label');
    upLbl.className = 'cbtn-up';
    upLbl.textContent = savedBlob ? '🔄 교체' : '📁 덮어쓰기';
    const upIn = document.createElement('input');
    upIn.type = 'file'; upIn.accept = 'image/*';
    upIn.onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        await saveFloorMap(item.fc, f);
        await renderCfgList();
        log(`${item.label} 맞춤 배치도 저장 완료`);
      } catch (err) {
        alert('배치도 저장 오류: ' + err.message);
      }
      e.target.value = '';
    };
    upLbl.appendChild(upIn);
    btns.appendChild(upLbl);

    if (savedBlob) {
      const delB = document.createElement('button');
      delB.type = 'button'; delB.className = 'cbtn-del'; delB.textContent = '기본복원';
      delB.onclick = async () => {
        await delFloorMap(item.fc);
        await renderCfgList();
        log(`${item.label} GitHub 기본 배치도로 복원됨`);
      };
      btns.appendChild(delB);
    }
    row.appendChild(btns);
    box.appendChild(row);
  }
};

const renderPitEditForm = floorName => {
  curEditFloor = floorName;
  document.querySelectorAll('#pitEditTabs .petab').forEach(b => b.classList.toggle('act', b.dataset.flr === floorName));
  const form = $('pitEditForm');
  form.innerHTML = '';
  const floorData = PIT_MAP.hasOwnProperty(floorName) ? PIT_MAP[floorName] : {};
  DONG_LIST.forEach(dong => {
    const row = document.createElement('div');
    row.className = 'pit-edit-row';
    row.style.alignItems = 'flex-start';
    const lbl = document.createElement('span');
    lbl.className = 'pit-edit-lbl';
    lbl.style.paddingTop = '7px';
    lbl.textContent = dong;
    const inp = document.createElement('textarea');
    inp.rows = 1;
    inp.className = 'pit-edit-in';
    inp.dataset.dong = dong;
    inp.placeholder = '한 줄에 1개씩 입력\n예: 1(1코어 출입문우측)';
    inp.style.cssText = 'flex:1;padding:6px 8px;font-size:.88rem;border:1px solid #ccc;border-radius:8px;resize:none;overflow:hidden;line-height:1.45;font-family:sans-serif;white-space:pre;';
    const vals = floorData.hasOwnProperty(dong) ? floorData[dong] : null;
    const onePerLine = Array.isArray(vals)
      ? vals.join('\n').split(/[\n,]+/).map(s => s.trim()).filter(Boolean).join('\n')
      : '';
    inp.value = onePerLine;
    const autoResize = () => { inp.style.height = 'auto'; inp.style.height = inp.scrollHeight + 'px'; };
    inp.oninput = autoResize;
    row.appendChild(lbl);
    row.appendChild(inp);
    form.appendChild(row);
    setTimeout(autoResize, 0);
  });
};

(() => {
  const tabs = $('pitEditTabs');
  FLOOR_LIST.forEach(f => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'petab'; b.dataset.flr = f;
    b.textContent = f.replace('지하 ', 'B') + 'F';
    b.onclick = () => renderPitEditForm(f);
    tabs.appendChild(b);
  });
})();

let mScale = 1, mTx = 0, mTy = 0, mImg = null;
const applyMapTransform = () => { if (mImg) mImg.style.transform = `translate(${mTx}px, ${mTy}px) scale(${mScale})`; };
const resetMapTransform = () => { mScale = 1; mTx = 0; mTy = 0; applyMapTransform(); };

const showFloorMapInModal = async fc => {
  document.querySelectorAll('#mapTabs .mtab').forEach(b => b.classList.toggle('act', b.dataset.fc === fc));
  const stage = $('mapStage');
  stage.innerHTML = '';
  if (curMapUrl) { URL.revokeObjectURL(curMapUrl); curMapUrl = null; }
  mImg = null;

  const blob = await loadFloorMap(fc);
  const img = document.createElement('img');
  if (blob) {
    curMapUrl = URL.createObjectURL(blob);
    img.src = curMapUrl;
  } else {
    const up = fc.toUpperCase(), lo = fc.toLowerCase();
    const candidates = [`${up}.jpg`, `${up}.JPG`, `${up}.jpeg`, `${up}.png`, `${lo}.jpg`, `${lo}.png`];
    let idx = 0;
    img.onerror = () => {
      idx++;
      if (idx < candidates.length) img.src = candidates[idx];
      else {
        const name = (FLOOR_MAPS.find(x => x.fc === fc) || {}).label || fc;
        stage.innerHTML = `<div class="map-empty"><b>${name} (${fc})</b> 기본 배치도(${up}.jpg)를 불러올 수 없습니다.</div>`;
      }
    };
    img.src = candidates[0];
  }
  stage.appendChild(img);
  mImg = img;
  resetMapTransform();
};

(() => {
  const tabs = $('mapTabs');
  FLOOR_MAPS.forEach(item => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'mtab'; b.dataset.fc = item.fc; b.textContent = item.fc;
    b.onclick = () => showFloorMapInModal(item.fc);
    tabs.appendChild(b);
  });

  const stage = $('mapStage');
  let pDist = 0, pScale = 1, dragX = 0, dragY = 0, baseTx = 0, baseTy = 0, isPan = false, lastTap = 0;
  const getDist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

  stage.addEventListener('touchstart', e => {
    if (!mImg) return;
    if (e.touches.length === 2) {
      isPan = false; pDist = getDist(e.touches); pScale = mScale;
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTap < 280) {
        if (mScale > 1.1) resetMapTransform();
        else { mScale = 2.5; applyMapTransform(); }
        lastTap = 0; return;
      }
      lastTap = now; isPan = true;
      dragX = e.touches[0].clientX; dragY = e.touches[0].clientY;
      baseTx = mTx; baseTy = mTy;
    }
  }, { passive: false });

  stage.addEventListener('touchmove', e => {
    if (!mImg) return;
    e.preventDefault();
    if (e.touches.length === 2 && pDist > 0) {
      mScale = Math.min(6, Math.max(1, pScale * (getDist(e.touches) / pDist)));
      if (mScale === 1) { mTx = 0; mTy = 0; }
      applyMapTransform();
    } else if (e.touches.length === 1 && isPan && mScale > 1) {
      mTx = baseTx + (e.touches[0].clientX - dragX);
      mTy = baseTy + (e.touches[0].clientY - dragY);
      applyMapTransform();
    }
  }, { passive: false });

  stage.addEventListener('touchend', e => {
    if (e.touches.length < 2) pDist = 0;
    if (e.touches.length === 0) isPan = false;
  });
})();

$('resetZoomBtn').onclick = resetMapTransform;
$('openMapBtn').onclick = async () => {
  const targetFc = flrCode(flr) || 'B1F';
  $('mapModal').style.display = 'flex';
  await showFloorMapInModal(targetFc);
};
$('closeMapBtn').onclick = () => {
  $('mapModal').style.display = 'none';
  if (curMapUrl) { URL.revokeObjectURL(curMapUrl); curMapUrl = null; }
  mImg = null;
};



