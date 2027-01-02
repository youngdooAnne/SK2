let pitSubLoc = '';
let lastFocusedInput = null;
let savedSelStart = null;
let savedSelEnd = null;

const rememberCursor = el => {
  if (!el || (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA')) return;
  if (el.type === 'file' || el.type === 'password') return;
  lastFocusedInput = el;
  if (typeof el.selectionStart === 'number') {
    savedSelStart = el.selectionStart;
    savedSelEnd = typeof el.selectionEnd === 'number' ? el.selectionEnd : el.selectionStart;
  }
};

document.addEventListener('focusin', e => rememberCursor(e.target));
document.addEventListener('keyup', e => rememberCursor(e.target));
document.addEventListener('mouseup', e => rememberCursor(e.target));
document.addEventListener('touchend', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
    setTimeout(() => rememberCursor(e.target), 10);
  }
});

const speakNow = txt => {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  setTimeout(() => { let u = new SpeechSynthesisUtterance(txt); u.lang = 'ko-KR'; u.rate = 0.92; window.speechSynthesis.speak(u); }, 60);
};

const speakAsync = txt => new Promise(res => {
  if (!('speechSynthesis' in window)) return res();
  window.speechSynthesis.cancel();
  const minWait = Math.min(6500, Math.max(1400, txt.length * 115));
  const startAt = Date.now();
  setTimeout(() => {
    let u = new SpeechSynthesisUtterance(txt); u.lang = 'ko-KR'; u.rate = 0.92;
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      const remain = Math.max(0, minWait - (Date.now() - startAt));
      setTimeout(res, remain + 250);
    };
    u.onend = done; u.onerror = done;
    window.speechSynthesis.speak(u);
    setTimeout(done, minWait + 1500);
  }, 60);
});

const stopActiveRec = () => {
  if (activeRec) { try { activeRec.abort(); } catch (e) {} activeRec = null; }
};
const listenOnce = (sec = 5) => new Promise(res => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return res('');
  stopActiveRec();
  let rec = new SR(), done = false, got = '';
  activeRec = rec;
  rec.lang = 'ko-KR'; rec.interimResults = false; rec.maxAlternatives = 1;
  const finish = val => {
    if (!done) {
      done = true;
      if (activeRec === rec) activeRec = null;
      try { rec.stop(); } catch (e) {}
      res(val);
    }
  };
  const timer = setTimeout(() => finish(got), sec * 1000);
  rec.onresult = e => {
    const firstRes = e.results && e.results.item(0);
    const firstAlt = firstRes && firstRes.item(0);
    got = ((firstAlt && firstAlt.transcript) || '').trim();
    clearTimeout(timer);
    finish(got);
  };
  rec.onerror = () => { clearTimeout(timer); finish(got); };
  rec.onend = () => { clearTimeout(timer); finish(got); };
  try { rec.start(); } catch (e) { clearTimeout(timer); activeRec = null; res(''); }
});

const selBtn = (grpId, val) => {
  document.querySelectorAll('#' + grpId + ' .obtn').forEach(b => {
    const rawName = b.dataset.dong || b.textContent;
    b.classList.toggle('act', rawName === val);
  });
};

const normalizePitToken = s => String(s || '').trim().split(/[\s(]/).at(0).replace(/^0+(?=\d)/, '');

const extractPitSubLoc = s => {
  const str = String(s || '').trim();
  const m = str.match(/\(([^)]+)\)/);
  if (m) return m.at(1).trim();
  const sp = str.indexOf(' ');
  return sp > -1 ? str.slice(sp + 1).trim() : '';
};

const isDongAllDone = (floorName, dongName) => {
  if (!floorName || !dongName || !PIT_MAP[floorName] || !Array.isArray(PIT_MAP[floorName][dongName])) return false;
  const items = PIT_MAP[floorName][dongName].flatMap(v => String(v || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean));
  if (!items.length) return false;
  const doneSet = new Set((Array.isArray(pitHist[floorName]) ? pitHist[floorName] : []).map(x => normalizePitToken(x)));
  return items.every(it => doneSet.has(normalizePitToken(it)));
};

const updateDongButtonsState = () => {
  document.querySelectorAll('#dGrp .obtn').forEach(b => {
    const dongName = b.dataset.dong || b.textContent.replace(/^✔\s*/, '');
    b.dataset.dong = dongName;
    const allDone = isDongAllDone(flr, dongName);
    b.classList.toggle('done-dong', allDone);
    b.textContent = allDone ? ('✔ ' + dongName) : dongName;
  });
};
const unlockDongPits = dongName => {
  if (!flr || !dongName || !PIT_MAP[flr] || !Array.isArray(PIT_MAP[flr][dongName])) return;
  const items = PIT_MAP[flr][dongName].flatMap(v => String(v || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean));
  const dongNums = new Set(items.map(it => normalizePitToken(it)));
  if (Array.isArray(pitHist[flr])) {
    pitHist[flr] = pitHist[flr].filter(x => !dongNums.has(normalizePitToken(x)));
  }
  renderPitLog();
  updateDongButtonsState();
  updateDongPitBubble();
  sv();
  log('🔓 ' + flr + ' · ' + dongName + ' 완료 잠금 해제됨 (재촬영 가능)');
  speakNow(dongName + ' 잠금이 해제되었습니다.');
};

const selectPitFromBubble = (dongName, itemText) => {
  const num = normalizePitToken(itemText);
  if (!num) return;
  const doneSet = new Set((Array.isArray(pitHist[flr]) ? pitHist[flr] : []).map(x => normalizePitToken(x)));
  if (doneSet.has(num)) {
    if (!confirm(num + '번 피트는 이미 촬영 완료된 상태입니다.\n완료 표시를 풀고 다시 촬영하시겠습니까?')) return;
    pitHist[flr] = pitHist[flr].filter(x => normalizePitToken(x) !== num);
    renderPitLog();
    updateDongButtonsState();
    log('🔓 ' + num + '번 피트 완료 해제됨 (재촬영)');
  }
  dng = dongName;
  pitSubLoc = extractPitSubLoc(itemText);
  $('pit').value = num;
  selBtn('dGrp', dng);
  updateDongPitBubble();
  unsv(); rnd(); sv();
  speakNow(num + '번');
  log('✅ 피트 선택: ' + dongName + ' ' + itemText);
};

const updateDongPitBubble = () => {
  const dGrpEl = $('dGrp');
  if (!dGrpEl) return;
  let bubble = $('dongPitBubble');
  if (!bubble) {
    bubble = document.createElement('div');
    bubble.id = 'dongPitBubble';
    bubble.style.cssText = 'position:relative;margin-top:11px;padding:11px 13px;background:linear-gradient(180deg,#f8fbff 0%,#eff6ff 100%);border:1px solid #3b82f6;border-radius:11px;font-size:.85rem;color:#1e3a8a;line-height:1.55;box-shadow:0 3px 10px rgba(59,130,246,.12);display:none;';
    dGrpEl.parentNode.insertBefore(bubble, dGrpEl.nextSibling);
  }
  if (!flr || !dng) {
    bubble.style.display = 'none';
    return;
  }
  const floorData = PIT_MAP.hasOwnProperty(flr) ? PIT_MAP[flr] : null;
  const rawList = (floorData && Array.isArray(floorData[dng])) ? floorData[dng] : [];
  const items = rawList.flatMap(v => String(v || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean));
  if (!items.length) {
    bubble.innerHTML =
      `<div style="position:absolute;top:-7px;left:24px;width:12px;height:12px;background:#f8fbff;border-left:1px solid #3b82f6;border-top:1px solid #3b82f6;transform:rotate(45deg);"></div>` +
      `<div style="font-weight:700;color:#1d4ed8;">📍 ${flr} · ${dng}에는 등록된 피트 번호가 없습니다.</div>`;
    bubble.style.display = 'block';
    return;
  }

  const curPitNum = normalizePitToken($('pit').value);
  const doneSet = new Set((Array.isArray(pitHist[flr]) ? pitHist[flr] : []).map(x => normalizePitToken(x)));
  const doneCnt = items.filter(it => doneSet.has(normalizePitToken(it))).length;
  const allDone = doneCnt === items.length;

  bubble.innerHTML =
    `<div style="position:absolute;top:-7px;left:24px;width:12px;height:12px;background:#f8fbff;border-left:1px solid #3b82f6;border-top:1px solid #3b82f6;transform:rotate(45deg);"></div>` +
    `<div style="font-weight:700;font-size:.86rem;color:#1d4ed8;margin-bottom:6px;padding-bottom:4px;border-bottom:1px solid rgba(59,130,246,.25);display:flex;justify-content:space-between;align-items:center;gap:6px;">` +
      `<span>📍 ${flr} · ${dng} 피트 ${allDone ? '(전체 완료)' : ''}</span>` +
      `<span style="font-size:.76rem;background:${allDone ? '#dcfce7' : '#dbeafe'};color:${allDone ? '#166534' : '#1e40af'};padding:2px 8px;border-radius:99px;white-space:nowrap;flex-shrink:0;">완료 ${doneCnt}/${items.length}</span>` +
    `</div>` +
    `<div id="bubblePitList" style="display:flex;flex-direction:column;gap:3px;"></div>`;

  const listBox = $('bubblePitList');
  items.forEach(item => {
    const tok = normalizePitToken(item);
    const isCur = curPitNum && tok === curPitNum;
    const isDone = doneSet.has(tok);
    const rowBtn = document.createElement('button');
    rowBtn.type = 'button';
    if (isCur) {
      rowBtn.style.cssText = 'text-align:left;padding:6px 10px;background:#2563eb;color:#fff;font-weight:700;border:none;border-radius:7px;font-size:.86rem;cursor:pointer;';
      rowBtn.textContent = '▶ ' + item + (isDone ? ' (완료 · 터치 시 풀기)' : '');
    } else if (isDone) {
      rowBtn.style.cssText = 'text-align:left;padding:5px 8px;background:#ecfdf5;color:#059669;font-weight:600;border:1px solid #a7f3d0;border-radius:7px;font-size:.85rem;cursor:pointer;';
      rowBtn.textContent = '✔ ' + item + ' (완료 · 터치 시 풀기)';
    } else {
      rowBtn.style.cssText = 'text-align:left;padding:5px 8px;background:rgba(255,255,255,.85);color:#1e40af;font-weight:700;border:1px solid rgba(59,130,246,.28);border-radius:7px;font-size:.85rem;cursor:pointer;';
      rowBtn.textContent = '• ' + item;
    }
    rowBtn.onclick = () => selectPitFromBubble(dng, item);
    listBox.appendChild(rowBtn);
  });

  bubble.style.display = 'block';
};
const autoSelectDongByPit = (rawPit, mode = 'type') => {
  clearTimeout(pitSpeakTimer);
  pitSubLoc = '';
  const clean = (rawPit || '').trim();
  const num = normalizePitToken(clean);
  if (!num) {
    updateDongPitBubble();
    unsv(); rnd(); sv();
    return;
  }

  if (!flr) {
    log('⚠️ 층수를 먼저 선택해야 동이 자동 지정됩니다.');
    if (mode === 'voice') speakNow('층수를 먼저 선택해 주세요.');
    return;
  }

  const floorData = PIT_MAP.hasOwnProperty(flr) ? PIT_MAP[flr] : null;
  if (!floorData) return;

  for (const entry of Object.entries(floorData)) {
    const dongName = entry.at(0);
    const pits = entry.at(1);
    if (Array.isArray(pits)) {
      const flatPits = pits.flatMap(v => String(v || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean));
      const matchedItem = flatPits.find(x => normalizePitToken(x) === num);
      if (matchedItem !== undefined) {
        dng = dongName;
        pitSubLoc = extractPitSubLoc(matchedItem);
        selBtn('dGrp', dng);
        updateDongPitBubble();
        unsv(); rnd(); sv();

        const locDesc = pitSubLoc ? (dongName + ' ' + pitSubLoc) : dongName;
        const msg = clean + '번 피트는 ' + locDesc + '입니다.';
        log('✅ ' + msg);
        if (mode === 'voice') speakNow(msg);
        else if (mode === 'type') pitSpeakTimer = setTimeout(() => speakNow(msg), 650);
        return;
      }
    }
  }

  updateDongPitBubble();
  unsv(); rnd(); sv();
  const warnMsg = clean + '번 피트는 등록되지 않은 번호입니다. 환경설정에서 피트 번호를 확인하세요.';
  log('⚠️ ' + warnMsg);
  if (mode === 'voice') speakNow(warnMsg);
  else if (mode === 'type') pitSpeakTimer = setTimeout(() => speakNow(warnMsg), 650);
};
const sv = () => {
  try {
    localStorage.setItem(K, JSON.stringify({
      site: $('site').value,
      ymBase: getYmPrefix(),
      createdYmList,
      dng, flr, pmp, emp,
      pit: $('pit').value,
      pitSubLoc,
      cnt: $('cnt').value,
      lst, pitHist
    }));
  } catch (e) {}
};
const unsv = () => { stopActiveRec(); svd = false; $('sBtn').classList.remove('done'); $('sBtn').textContent = '💾 저장'; };
const uh = () => {
  if ($('lTxt')) $('lTxt').textContent = lst.txt;
  $('pit').placeholder = lst.pit ? ('직전 완료: ' + lst.pit + ' (새 번호)') : '번호 입력';
};

const syncCntKeyword = (word, active) => {
  const cur = ($('cnt').value || '').trim();
  let tokens = cur ? cur.split(/\s+/).filter(Boolean) : [];
  tokens = tokens.filter(t => t !== word);
  if (active) tokens.unshift(word);
  $('cnt').value = tokens.join(' ');
};

const mk = (a, el, cb, isDong = false) => a.forEach(v => {
  let b = document.createElement('button');
  b.type = 'button';
  b.className = 'obtn';
  b.textContent = v;
  if (isDong) b.dataset.dong = v;
  b.onclick = () => {
    if (isDong && isDongAllDone(flr, v)) {
      if (!confirm(v + '은 모든 피트 촬영이 완료되어 비활성화되었습니다.\n잠금을 풀고 다시 촬영하시겠습니까?')) {
        dng = v;
        el.querySelectorAll('.obtn').forEach(x => x.classList.remove('act'));
        b.classList.add('act');
        updateDongPitBubble();
        return;
      }
      unlockDongPits(v);
    }
    el.querySelectorAll('.obtn').forEach(x => x.classList.remove('act'));
    b.classList.add('act');
    cb(v);
    unsv(); rnd(); sv();
  };
  el.appendChild(b);
});

mk(DONG_LIST, $('dGrp'), v => {
  dng = v;
  if (!flr) {
    log('⚠️ 층수를 먼저 선택하면 ' + v + ' 피트 목록이 표시됩니다.');
    speakNow('층수를 먼저 선택해 주세요.');
    return;
  }
  const curPitNum = normalizePitToken($('pit').value);
  const floorData = PIT_MAP.hasOwnProperty(flr) ? PIT_MAP[flr] : null;
  const rawList = (floorData && Array.isArray(floorData[v])) ? floorData[v] : [];
  const items = rawList.flatMap(x => String(x || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean));
  const matched = curPitNum ? items.find(x => normalizePitToken(x) === curPitNum) : undefined;
  if (!matched) {
    $('pit').value = '';
    pitSubLoc = '';
  } else {
    pitSubLoc = extractPitSubLoc(matched);
  }
  updateDongPitBubble();
  speakNow(v + ' 피트 목록입니다. 번호를 선택하세요.');
  log('📍 ' + flr + ' · ' + v + ' 피트 목록 열림');
}, true);

mk(FLOOR_LIST, $('fGrp'), v => {
  flr = v;
  updPath();
  renderPitLog();
  updateDongButtonsState();
  speakNow(v);
  log(v);
  if ($('pit').value.trim()) autoSelectDongByPit($('pit').value, 'silent');
  else updateDongPitBubble();
}, false);
$('pump').onclick = () => {
  pmp = !pmp;
  $('pump').classList.toggle('act', pmp);
  syncCntKeyword('배수펌프', pmp);
  unsv(); rnd(); sv();
  speakNow('배수펌프');
  log('배수펌프: ' + (pmp ? '켜짐 (내용란에 입력됨)' : '꺼짐'));
};
$('emptyRm').onclick = () => {
  emp = !emp;
  $('emptyRm').classList.toggle('act', emp);
  syncCntKeyword('공실', emp);
  unsv(); rnd(); sv();
  speakNow('공실');
  log('공실: ' + (emp ? '켜짐 (내용란에 입력됨)' : '꺼짐'));
};

$('site').oninput = () => { unsv(); rnd(); sv(); };
$('cnt').oninput = () => {
  const tokens = ($('cnt').value || '').trim().split(/\s+/);
  pmp = tokens.includes('배수펌프');
  emp = tokens.includes('공실');
  $('pump').classList.toggle('act', pmp);
  $('emptyRm').classList.toggle('act', emp);
  unsv(); rnd(); sv();
};
$('pit').oninput = () => { unsv(); rnd(); sv(); autoSelectDongByPit($('pit').value, 'type'); };

const koNumToDigit = s => {
  const map = { '공': '0', '영': '0', '일': '1', '이': '2', '삼': '3', '사': '4', '오': '5', '육': '6', '칠': '7', '팔': '8', '구': '9' };
  return s.replace(/십([1-9])/g, (_, d) => '1' + d).replace(/십/g, '10').replace(/[공영일이삼사오육칠팔구]/g, m => map[m] || m);
};

const fixCoreTerms = s => {
  const clean = String(s || '').normalize('NFC').replace(/[\u200B-\u200D\uFEFF]/g, '');
  return clean
    .replace(/뉴[\s]*코어|유[\s]*코어|류[\s]*코어/gi, '1코어')
    .replace(/(?:잃고\s*어|일고\s*어|읽어|읽고|잃고\s*와|일코\s*와|리코어|일코어|일코아|뉴코와|뉴코어|엘고어|일코어엘코어|엘코와|엘크와|엘크어|일고어|한코어|1코아|릴코와|릴코어|릴코아|밀크와|밀크호|클크오|1고어|1고아|1쿼어|일콰|일화|잃고|일고)/gi, '1코어')
    .replace(/(?:일|한|1)\s*(?:코어|코아|고어|고아|쿼어)/gi, '1코어')
    .replace(/(?:이|두|2)\s*(?:코어|코아|고어|고아|쿼어)/gi, '2코어')
    .replace(/(?:삼|세|3)\s*(?:코어|코아|고어|고아|쿼어)/gi, '3코어')
    .replace(/(?:사|네|4)\s*(?:코어|코아|고어|고아|쿼어)/gi, '4코어')
    .replace(/(\d+)\s*(?:코아|고어|고아|쿼어)/gi, '$1코어')
    .replace(/(?:코아|고어|쿼어)/gi, '코어');
};

$('pitMic').onclick = async () => {
  $('pitMic').classList.add('on'); $('pitMic').textContent = '🔴';
  log('피트 번호만 말씀하세요 (예: 43 또는 43번)');
  let t = await listenOnce(5);
  $('pitMic').classList.remove('on'); $('pitMic').textContent = '🎤';
  if (!t) { log('피트 번호 음성 없음'); return; }
  let num = koNumToDigit(t).replace(/^(?:피트|PIT|pit)\s*(?:번호)?\s*/i, '').replace(/번$/, '').replace(/\s+/g, '');
  $('pit').value = num;
  unsv(); rnd(); sv();
  autoSelectDongByPit(num, 'voice');
};

$('cntMic').onclick = async () => {
  $('cntMic').classList.add('on'); $('cntMic').textContent = '🔴';
  log('작업 내용만 바로 말씀하세요');
  let t = await listenOnce(7);
  $('cntMic').classList.remove('on'); $('cntMic').textContent = '🎤';
  if (!t) { log('내용 음성 없음'); return; }
  let clean = fixCoreTerms(t.replace(/^내용\s*/, '').trim());
  const cur = ($('cnt').value || '').trim();
  $('cnt').value = cur ? (cur + ' ' + clean) : clean;
  unsv(); rnd(); sv(); speakNow('내용 입력 완료'); log('내용 입력: ' + $('cnt').value);
};
let wasDragged = false;
$('micBtn').addEventListener('mousedown', e => e.preventDefault());
$('micBtn').addEventListener('pointerdown', () => {
  const act = document.activeElement;
  if (act && (act.tagName === 'INPUT' || act.tagName === 'TEXTAREA') && act.type !== 'file' && act.type !== 'password') {
    rememberCursor(act);
  }
});

const insertAtCursor = (el, text, forcedStart = null, forcedEnd = null) => {
  const val = el.value || '';
  const start = typeof forcedStart === 'number'
    ? Math.max(0, Math.min(val.length, forcedStart))
    : (typeof el.selectionStart === 'number' ? el.selectionStart : val.length);
  const end = typeof forcedEnd === 'number'
    ? Math.max(start, Math.min(val.length, forcedEnd))
    : (typeof el.selectionEnd === 'number' ? el.selectionEnd : start);
  el.value = val.slice(0, start) + text + val.slice(end);
  const nextPos = start + text.length;
  el.focus();
  try { el.setSelectionRange(nextPos, nextPos); } catch (e) {}
  savedSelStart = nextPos;
  savedSelEnd = nextPos;
  lastFocusedInput = el;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  if (el.tagName === 'TEXTAREA') {
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }
};

const askConfirmVoiceDetail = initialText => new Promise(resolve => {
  const old = $('voiceConfirmModal');
  if (old) old.remove();

  const bg = document.createElement('div');
  bg.id = 'voiceConfirmModal';
  bg.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.82);z-index:3000;display:flex;align-items:center;justify-content:center;padding:16px;';
  bg.innerHTML =
    '<div style="background:#fff;width:100%;max-width:420px;border-radius:14px;padding:16px;box-shadow:0 10px 28px rgba(0,0,0,.35);">' +
      '<div style="font-weight:700;font-size:1rem;color:#0f172a;margin-bottom:8px;">🎤 상세 위치 확인</div>' +
      '<input type="text" id="vcEditIn" style="width:100%;padding:10px;font-size:1rem;font-weight:700;border:2px solid #2563eb;border-radius:8px;margin-bottom:12px;">' +
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">' +
        '<button type="button" id="vcOkBtn" style="padding:11px 4px;background:#16a34a;color:#fff;border:none;border-radius:8px;font-weight:700;font-size:.9rem;cursor:pointer;">✔ 맞음</button>' +
        '<button type="button" id="vcRetryBtn" style="padding:11px 4px;background:#7c3aed;color:#fff;border:none;border-radius:8px;font-weight:700;font-size:.9rem;cursor:pointer;">🔄 틀림</button>' +
        '<button type="button" id="vcCancelBtn" style="padding:11px 4px;background:#e2e8f0;color:#1e293b;border:none;border-radius:8px;font-weight:700;font-size:.9rem;cursor:pointer;">✖ 취소</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(bg);

  const editIn = $('vcEditIn');
  editIn.value = initialText;

  let finished = false;
  const done = resObj => {
    if (finished) return;
    finished = true;
    stopActiveRec();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    bg.remove();
    resolve(resObj);
  };

  $('vcOkBtn').onclick = () => done({ action: 'ok', text: editIn.value.trim() });
  $('vcRetryBtn').onclick = () => done({ action: 'retry' });
  $('vcCancelBtn').onclick = () => done({ action: 'cancel' });

  (async () => {
    await speakAsync(initialText + ', 맞습니까?');
    if (finished) return;
    log('🔴 대답하세요 ("맞음" / "틀림" / "취소")');
    const ans = await listenOnce(4);
    if (finished || !ans) return;
    if (ans.includes('틀') || ans.includes('다시') || ans.includes('아니')) {
      done({ action: 'retry' });
    } else if (ans.includes('취소')) {
      done({ action: 'cancel' });
    } else if (ans.includes('맞') || ans.includes('예') || ans.includes('네') || ans.includes('응') || ans.includes('어')) {
      done({ action: 'ok', text: editIn.value.trim() });
    }
  })();
});
$('micBtn').onclick = async () => {
  if (wasDragged) { wasDragged = false; return; }

  const activeEl = document.activeElement;
  const targetInput = (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA') && activeEl.type !== 'file' && activeEl.type !== 'password')
    ? activeEl
    : lastFocusedInput;

  if (!targetInput || !document.body.contains(targetInput)) {
    log('⚠️ 먼저 내용을 입력할 위치를 터치해 주세요.');
    speakNow('먼저 입력할 위치를 터치해 주세요.');
    return;
  }

  const fixedStart = (activeEl === targetInput && typeof targetInput.selectionStart === 'number')
    ? targetInput.selectionStart
    : savedSelStart;
  const fixedEnd = (activeEl === targetInput && typeof targetInput.selectionEnd === 'number')
    ? targetInput.selectionEnd
    : savedSelEnd;

  if (targetInput.classList.contains('pit-edit-in')) {
    while (true) {
      $('micBtn').classList.add('on'); $('micBtn').textContent = '🔴듣기';
      log('상세 위치를 말씀하세요...');
      const t = await listenOnce(8);
      $('micBtn').classList.remove('on'); $('micBtn').textContent = '🎤음성';
      if (!t) {
        log('음성이 인식되지 않았습니다');
        speakNow('음성이 인식되지 않았습니다.');
        return;
      }

      const cleanText = fixCoreTerms(t.trim()).replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
      log('인식됨: ' + cleanText);

      const res = await askConfirmVoiceDetail(cleanText);
      if (res.action === 'retry') {
        log('🔄 다시 말씀하세요...');
        continue;
      }
      if (res.action === 'cancel' || !res.text) {
        log('상세 위치 음성 입력 취소됨');
        speakNow('취소되었습니다.');
        return;
      }
      const wrappedText = '(' + res.text.replace(/,/g, ' ').replace(/\s+/g, ' ').trim() + ')';
      insertAtCursor(targetInput, wrappedText, fixedStart, fixedEnd);
      log('✅ 상세 위치 입력 완료: ' + wrappedText);
      speakNow('입력 완료');
      return;
    }
  }

  $('micBtn').classList.add('on'); $('micBtn').textContent = '🔴듣기';
  log('커서 위치에 입력할 내용을 말씀하세요...');
  let t = await listenOnce(8);
  $('micBtn').classList.remove('on'); $('micBtn').textContent = '🎤음성';
  if (!t) { log('음성이 인식되지 않았습니다'); return; }

  const cleanText = fixCoreTerms(t.trim());
  log('인식됨: ' + cleanText);

  if (targetInput.id === 'pit') {
    let num = koNumToDigit(cleanText).replace(/^(?:피트|PIT|pit)\s*(?:번호)?\s*/i, '').replace(/번$/, '').replace(/\s+/g, '');
    insertAtCursor(targetInput, num, fixedStart, fixedEnd);
    autoSelectDongByPit(targetInput.value, 'voice');
  } else {
    insertAtCursor(targetInput, cleanText, fixedStart, fixedEnd);
    speakNow('입력 완료');
  }
};
const ensureWritePermBeforeCam = async () => {
  if (!('showDirectoryPicker' in window)) return;
  try {
    if (!dirH) {
      const saved = await loadDirHandle();
      if (saved) dirH = saved;
    }
    if (!dirH) {
      await openSK2Dir(false);
    } else if (dirH.requestPermission && (await dirH.queryPermission({ mode: 'readwrite' })) !== 'granted') {
      await dirH.requestPermission({ mode: 'readwrite' });
    }
  } catch (e) {}
};

const camLbl = document.querySelector('label[for="cam"]');
if (camLbl) {
  camLbl.addEventListener('click', () => { ensureWritePermBeforeCam(); });
}

const saveOriginalToSubDir = async file => {
  if (!('showDirectoryPicker' in window) || !file || file._origSaved) return false;
  try {
    if (!dirH) {
      const saved = await loadDirHandle();
      if (saved) dirH = saved;
    }
    if (!dirH) return false;
    if (dirH.queryPermission && (await dirH.queryPermission({ mode: 'readwrite' })) !== 'granted') return false;

    const pName = decodeName(dirH.name);
    const sub = cleanDir();
    let td;
    if (isFloorSubDir(pName)) {
      td = dirH;
    } else {
      const sk2Dir = pName.toLowerCase() === 'sk2' ? dirH : await getOrCreateDir(dirH, 'SK2');
      if (sub) {
        td = await getOrCreateDir(sk2Dir, sub);
        subHandles[sub] = td;
      } else {
        td = sk2Dir;
      }
    }
    const origDir = await getOrCreateDir(td, '원본백업');
    const now = new Date();
    const yy = String(now.getFullYear()).slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const h24 = now.getHours();
    const ampm = h24 < 12 ? '오전' : '오후';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const min = String(now.getMinutes()).padStart(2, '0');
    const sec = now.getSeconds();
    const cs = String(Math.floor(now.getMilliseconds() / 10)).padStart(2, '0');
    const ext = (file.name && file.name.includes('.')) ? file.name.slice(file.name.lastIndexOf('.')) : '.jpg';
    const origName = `${yy}.${mm}.${dd} ${ampm} ${h12}시 ${min}분 ${sec}초.${cs}${ext}`;

    const fh = await origDir.getFileHandle(origName, { create: true });
    const w = await fh.createWritable();
    await w.write(file);
    await w.close();
    file._origSaved = true;
    log('✅ 원본백업 저장 완료: ' + origName);
    return true;
  } catch (e) {
    log('⚠️ 원본백업 보류 (저장 버튼 누를 때 함께 백업됨)');
    return false;
  }
};
const add = (fl, fromCam = false) => Array.from(fl).forEach(f => {
  saveOriginalToSubDir(f);
  let objUrl = URL.createObjectURL(f);
  let im = new Image();
  im.onload = () => {
    let baseCanvas = resizeToBoardBase(im);
    URL.revokeObjectURL(objUrl);
    groups.push({ id: nextGid++, imgs: new Array(baseCanvas), sel: false, rawFiles: new Array(f) });
    sortGroups();
    unsv(); rnd();
    let total = groups.reduce((acc, g) => acc + g.imgs.length, 0);
    log('사진 추가됨 (총 ' + total + '장 / 파일 ' + groups.length + '개)');
    if (fromCam) {
      speakNow('촬영 완료. 하단 촬영 버튼을 누르면 계속 찍을 수 있습니다.');
    }
  };
  im.onerror = () => URL.revokeObjectURL(objUrl);
  im.src = objUrl;
});
$('alb').onchange = e => { add(e.target.files, false); e.target.value = ''; };
$('cam').onchange = e => { add(e.target.files, true); e.target.value = ''; };

$('mergeBtn').onclick = () => {
  let selGroups = groups.filter(g => g.sel);
  let mergedImgs = new Array();
  let mergedRaw = new Array();
  selGroups.forEach(g => {
    mergedImgs.push(...g.imgs);
    if (Array.isArray(g.rawFiles)) mergedRaw.push(...g.rawFiles);
  });
  if (mergedImgs.length < 2 || mergedImgs.length > 4) return;
  let cnt = mergedImgs.length;
  groups = groups.filter(g => !g.sel);
  groups.push({ id: nextGid++, imgs: mergedImgs, sel: false, rawFiles: mergedRaw });
  sortGroups(); unsv(); rnd();
  speakNow(cnt + '장 합치기 완료'); log(cnt + '장 합치기 완료');
};

$('swapBtn').onclick = () => {
  let idxs = new Array();
  groups.forEach((g, i) => { if (g.sel) idxs.push(i); });
  if (idxs.length !== 2) return;
  let i1 = idxs.at(0), i2 = idxs.at(1);
  let temp = groups.at(i1);
  groups.splice(i1, 1, groups.at(i2));
  groups.splice(i2, 1, temp);
  groups.at(i1).sel = false; groups.at(i2).sel = false;
  unsv(); rnd();
  speakNow((i1 + 1) + '번과 ' + (i2 + 1) + '번 위치 변경 완료'); log('#' + (i1 + 1) + '번과 #' + (i2 + 1) + '번 위치 변경 완료');
};

$('clearSelBtn').onclick = () => { groups.forEach(g => g.sel = false); rnd(); };

//^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^


$('savePitMapBtn').onclick = async () => {
  if (!PIT_MAP.hasOwnProperty(curEditFloor)) PIT_MAP[curEditFloor] = {};
  document.querySelectorAll('#pitEditForm .pit-edit-in').forEach(inp => {
    const dong = inp.dataset.dong;
    const arr = inp.value.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
    if (arr.length) PIT_MAP[curEditFloor][dong] = arr;
    else delete PIT_MAP[curEditFloor][dong];
  });
  savePitMapStorage();
  updateDongButtonsState();
  if (flr === curEditFloor && $('pit').value.trim()) autoSelectDongByPit($('pit').value, 'silent');
  else updateDongPitBubble();
  let cloudOk = false;
  if (typeof window.pushMetaToGitHub === 'function') {
    cloudOk = await window.pushMetaToGitHub(true);
  }
  alert(curEditFloor + ' 피트 번호 매핑이 저장되었습니다.' + (cloudOk ? '\n(☁️ 서버 전용 데이터 sk2-data.json에도 자동 보관 완료)' : ''));
  log(curEditFloor + ' 피트 번호 매핑 저장 완료' + (cloudOk ? ' (서버 자동 동기화됨)' : ''));
};

$('resetPitMapBtn').onclick = () => {
  if (!confirm('모든 층의 피트 번호 매핑을 기본값(pit-data.js)으로 되돌릴까요?')) return;
  localStorage.removeItem(PIT_MAP_KEY);
  PIT_MAP = cloneDefaultPitMap();
  renderPitEditForm(curEditFloor);
  updateDongButtonsState();
  updateDongPitBubble();
  log('피트 번호 매핑이 기본값으로 복원되었습니다.');
};

$('cfgBtn').onclick = async () => { await renderCfgList(); renderPitEditForm(flr || '지하 1층'); $('cfgModal').style.display = 'flex'; };
$('closeCfgBtn').onclick = () => { $('cfgModal').style.display = 'none'; };
$('resetPitHistBtn').onclick = () => {
  if (!confirm('모든 층의 촬영 완료 피트 번호 누적 기록을 초기화할까요?')) return;
  pitHist = {}; renderPitLog(); updateDongButtonsState(); updateDongPitBubble(); sv();
  log('층별 촬영 완료 피트 기록이 초기화되었습니다');
};

const decodeName = raw => { try { return decodeURIComponent(raw || '').trim(); } catch (e) { return (raw || '').trim(); } };
const isFloorSubDir = rawName => /B[1-4]F/.test(decodeName(rawName).toUpperCase());

const triggerDummyDownload = async (fileName, text) => {
  const blob = new Blob(new Array(text), { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  await new Promise(r => setTimeout(r, 450));
  URL.revokeObjectURL(url);
};

//******************************************************

let ymScanDoneThisSession = false;

const scanExistingSk2Folders = async (rootHandle, askPerm = false) => {
  if (!rootHandle) return false;
  try {
    if (rootHandle.queryPermission) {
      let perm = await rootHandle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted' && askPerm && rootHandle.requestPermission) {
        perm = await rootHandle.requestPermission({ mode: 'readwrite' });
      }
      if (perm !== 'granted') return false;
    }
    let pName = decodeName(rootHandle.name);
    let sk2Dir = pName.toLowerCase() === 'sk2' ? rootHandle : await rootHandle.getDirectoryHandle('SK2', { create: false });
    let added = false;
    for await (const entry of sk2Dir.values()) {
      if (entry.kind === 'directory') {
        const dName = decodeName(entry.name);
        const m = dName.match(/^(\d{2})\s*년\s*(\d{1,2})\s*월/i);
        if (m) {
          const normYm = m.at(1) + '년' + m.at(2).padStart(2, '0') + '월';
          if (!createdYmList.includes(normYm)) {
            createdYmList.push(normYm);
            added = true;
          }
        }
      }
    }
    ymScanDoneThisSession = true;
    if (added) {
      createdYmList.sort();
      updateYmButtonsLabel();
      updPath();
      if (openYmType && typeof renderYmPop === 'function') {
        const curType = openYmType;
        openYmType = '';
        renderYmPop(curType);
      }
      sv();
      if (typeof window.pushMetaToGitHub === 'function') await window.pushMetaToGitHub();
      log('📂 기존 폴더 자동 인식 및 서버 저장 완료: ' + createdYmList.join(', '));
    }
    return true;
  } catch (e) {
    return false;
  }
};

const triggerScanOnYmClick = async () => {
  if (ymScanDoneThisSession || !('showDirectoryPicker' in window)) return;
  if (!dirH) {
    const saved = await loadDirHandle();
    if (saved) dirH = saved;
  }
  if (!dirH) {
    try {
      dirH = await window.showDirectoryPicker({ mode: 'readwrite', startIn: 'downloads' });
      if (dirH.requestPermission && (await dirH.queryPermission({ mode: 'readwrite' })) !== 'granted') {
        await dirH.requestPermission({ mode: 'readwrite' });
      }
      await saveDirHandle(dirH);
      log('새로 연결된 폴더 = ' + decodeName(dirH.name));
    } catch (e) {
      return;
    }
  }
  await scanExistingSk2Folders(dirH, true);
};

(() => {
  const ymSec = $('ymYearBtn') ? $('ymYearBtn').closest('.sec') : null;
  if (ymSec) {
    ymSec.addEventListener('click', e => {
      if (e.target && e.target.closest('#mkDirsBtn')) return;
      triggerScanOnYmClick();
    }, true);
  }
})();



const openSK2Dir = async (forceNew = false) => {
  if (!forceNew && !dirH) { const saved = await loadDirHandle(); if (saved) dirH = saved; }
  if (!forceNew && dirH) {
    try {
      if (dirH.requestPermission && (await dirH.queryPermission({ mode: 'readwrite' })) !== 'granted') {
        if ((await dirH.requestPermission({ mode: 'readwrite' })) !== 'granted') dirH = null;
      }
      if (dirH) {
        log('연결된 폴더 = ' + decodeName(dirH.name));
        await scanExistingSk2Folders(dirH);
        return dirH;
      }
    } catch (e) { dirH = null; }
  }
  dirH = await window.showDirectoryPicker({ mode: 'readwrite', startIn: 'downloads' });
  if (dirH.requestPermission && (await dirH.queryPermission({ mode: 'readwrite' })) !== 'granted') {
    await dirH.requestPermission({ mode: 'readwrite' });
  }
  await saveDirHandle(dirH);
  log('새로 연결된 폴더 = ' + decodeName(dirH.name));
  await scanExistingSk2Folders(dirH);
  return dirH;
};

const getOrCreateDir = async (parentHandle, name) => {
  let h;
  try { h = await parentHandle.getDirectoryHandle(name, { create: false }); }
  catch (e) { h = await parentHandle.getDirectoryHandle(name, { create: true }); }
  if (h && h.requestPermission) {
    try { if ((await h.queryPermission({ mode: 'readwrite' })) !== 'granted') await h.requestPermission({ mode: 'readwrite' }); } catch (e) {}
  }
  return h;
};
$('mkDirsBtn').onclick = async () => {
  if (!('showDirectoryPicker' in window)) return alert('크롬 브라우저에서만 지원됩니다.');
  try {
    let picked = await openSK2Dir(true);
    let pName = decodeName(picked.name);
    if (isFloorSubDir(pName)) {
      dirH = null;
      alert('현재 선택된 폴더가 하위 폴더(' + pName + ')입니다.\n상위 SK2 폴더로 이동해서 이 폴더 사용을 눌러주세요.');
      return;
    }
    let sk2Dir = pName.toLowerCase() === 'sk2' ? picked : await getOrCreateDir(picked, 'SK2');
    let ym = getYmPrefix();
    subHandles = {};
    let doneList = new Array();
    for (let f of new Array('B1F', 'B2F', 'B3F', 'B4F')) {
      let folderName = ym + '_' + f;
      log('순차 생성 중: Download/SK2/' + folderName + ' (+ 원본백업)');
      let sh = await getOrCreateDir(sk2Dir, folderName);
      subHandles[folderName] = sh;
      await getOrCreateDir(sh, '원본백업');
      let dummyFileName = folderName + '_폴더생성확인.txt';
      let dummyText = 'Download/SK2/' + folderName + ' 및 원본백업 폴더 생성 완료';
      let fh = await sh.getFileHandle(dummyFileName, { create: true });
      let w = await fh.createWritable();
      await w.write(dummyText); await w.close();
      await triggerDummyDownload(dummyFileName, dummyText);
      doneList.push('Download/SK2/' + folderName + ' (+ 원본백업)');
    }
    if (!createdYmList.includes(ym)) createdYmList.push(ym);
    createdYmList.sort();
    populateYmSelects(ym);
    updPath();
    sv();
    if (typeof window.pushMetaToGitHub === 'function') window.pushMetaToGitHub();
    alert('Download/SK2 아래에 다음 4개 층 폴더 및 원본백업 폴더 생성이 완료되었습니다:\n\n' + doneList.join('\n'));
    log('✅ ' + ym + ' 4개 층 + 원본백업 폴더 생성 완료');
  } catch (e) {
    dirH = null; subHandles = {};
    if (e.name !== 'AbortError') alert('폴더 생성 오류: ' + e.message);
  }
};

const recordPitDone = (floorName, pitNum) => {
  if (!floorName || !pitNum) return;
  if (!Array.isArray(pitHist[floorName])) pitHist[floorName] = new Array();
  pitHist[floorName] = pitHist[floorName].filter(x => x !== pitNum);
  pitHist[floorName].push(pitNum);
  renderPitLog();
  updateDongButtonsState();
  updateDongPitBubble();
};

const doNext = (silent = false) => {
  stopActiveRec();
  let prevPit = $('pit').value.trim();
  let prevLoc = new Array(dng, flr, prevPit ? ('피트 ' + prevPit + '번') : '').filter(Boolean).join(' ');
  groups = new Array();
  $('pit').value = '';
  pitSubLoc = '';
  $('cnt').value = '';
  pmp = false; $('pump').classList.remove('act');
  emp = false; $('emptyRm').classList.remove('act');

  if (dng) selBtn('dGrp', dng);
  updateDongButtonsState();
  updateDongPitBubble();

  unsv(); uh(); rnd(); sv();
  if (!silent) {
    let allDoneDong = isDongAllDone(flr, dng);
    let msg = prevLoc
      ? (prevLoc + ' 완료.' + (allDoneDong ? (' ' + dng + ' 피트 촬영이 모두 완료되었습니다.') : (' ' + dng + ' 남은 피트 번호를 선택하세요.')))
      : '다음 촬영할 위치를 확인하세요.';
    speakNow(msg); log(msg);
  }
};

const fin = async (savedNames, folderLabel) => {
  let n = Array.isArray(savedNames) ? savedNames.length : Number(savedNames || 0);
  let namesStr = Array.isArray(savedNames) ? savedNames.join(', ') : '';
  let d = new Date(), t = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), { p, pr, l, c } = inf();
  svd = true;
  if (flr && pr) recordPitDone(flr, pr);
  $('sBtn').disabled = false; $('sBtn').classList.add('done'); $('sBtn').textContent = '✅ 저장 완료 (' + t + ' / ' + n + '파일)';
  lst = { txt: folderLabel + ' · ' + (namesStr || new Array(l, p, c).filter(Boolean).join(' ')) + ' (' + t + ')', pit: pr || p, flr: flr };
  uh(); rnd(); sv();
  log('✔ 직전 완료 | ' + folderLabel + '/' + (namesStr || (new Array(l, p, c).filter(Boolean).join('_') + '.jpg')) + ' (' + t + ')', true);
  await speakAsync('저장 완료. 다음으로 넘어가시겠습니까?');
  if (!svd) return;
  log('🔴 지금 말씀하세요! ("다음" 또는 "예")');
  let ans = await listenOnce(5);
  if ((ans.includes('다음') || ans.includes('예') || ans.includes('네') || ans.includes('응')) && svd) doNext(false);
  else if (svd) log('저장 완료 대기 중 · 다음 버튼을 누르세요');
};
$('sBtn').onclick = async () => {
  if (!groups.length) { log('사진 없음'); return alert('사진을 먼저 추가하세요.'); }
  stopActiveRec();

  if (!flr) {
    log('⚠️ 층수가 선택되지 않았습니다!');
    speakNow('층수가 선택되지 않았습니다. 층수를 먼저 선택해 주세요.');
    alert('층수가 선택되지 않았습니다.\n층수를 먼저 선택해 주세요.');
    return;
  }

  if (lst.flr && lst.flr !== flr) {
    $('sBtn').disabled = true;
    $('sBtn').textContent = '🔊 층수 변경 확인 중...';
    const warnMsg = '직전에는 ' + lst.flr + '이었는데, 지금은 ' + flr + '입니다. ' + flr + '이 맞습니까?';
    log('⚠️ ' + warnMsg);
    await speakAsync(warnMsg);

    $('sBtn').textContent = '🔴 "' + flr + ' 맞아" 또는 "아니오"';
    const flrAns = await listenOnce(4.5);

    const isNo = flrAns.includes('아니') || flrAns.includes('취소') || flrAns.includes('미통과') || flrAns.includes('틀려');
    const isYes = !isNo && (flrAns.includes('예') || flrAns.includes('네') || flrAns.includes('맞') || flrAns.includes('응') || flrAns.includes('어') || flrAns.includes('통과'));

    let flrConfirmed = false;
    if (isYes) flrConfirmed = true;
    else if (!isNo) flrConfirmed = confirm('층수 변경 확인\n\n직전 작업 층: ' + lst.flr + '\n현재 선택 층: ' + flr + '\n\n' + flr + '이 맞습니까?');

    if (!flrConfirmed) {
      $('sBtn').disabled = false; $('sBtn').textContent = '💾 저장';
      speakNow('저장 취소. 층수를 다시 확인하세요.');
      log('❌ 미통과: 층수 확인 취소됨 (직전: ' + lst.flr + ')');
      return;
    }
    log('✅ 통과: ' + flr + ' 확인 완료');
  }

  let picked = null;
  if ('showDirectoryPicker' in window) {
    try { picked = await openSK2Dir(false); }
    catch (e) {
      dirH = null; subHandles = {};
      $('sBtn').disabled = false; $('sBtn').textContent = '💾 저장';
      if (e.name !== 'AbortError') alert('폴더 선택 오류: ' + e.message);
      return;
    }
  }
  let { p, l, c } = inf(), desc = new Array(l, p, c).filter(Boolean).join(', ') || '설정 없음';
  $('sBtn').disabled = true; $('sBtn').textContent = '🔊 설정 안내 중...';
  log('🔊 안내 멘트가 끝난 뒤 말씀하세요...');
  await speakAsync('현재 설정은 ' + desc + ' 입니다. 저장할까요?');
  $('sBtn').textContent = '🔴 지금 "예"라고 말씀하세요!';
  log('🔴 지금 말씀하세요! ("예" / "네" / "저장")');
  let voiceYes = false;
  let ans = await listenOnce(4.5);
  if (ans.includes('예') || ans.includes('네') || ans.includes('저장') || ans.includes('응') || ans.includes('어')) voiceYes = true;
  if (!voiceYes) {
    if (!confirm('저장 확인\n• 위치/피트: ' + (new Array(l, p).filter(Boolean).join(' ') || '미지정') + '\n• 내용: ' + (c || '미입력') + '\n• 저장 파일 수: ' + groups.length + '개\n\n저장할까요?')) {
      $('sBtn').disabled = false; $('sBtn').textContent = '💾 저장'; log('저장 취소됨'); return;
    }
  }
  $('sBtn').textContent = '⏳ 파일 생성 및 저장 중...';
  let bs = new Array();
  for (let i = 0; i < groups.length; i++) {
    let fn = makeFileName(i);
    let cv = drwGroup(groups.at(i), fn);
    let blob = await new Promise(r => cv.toBlob(b => r(b), 'image/jpeg', .92));
    bs.push({ n: fn, b: blob });
  }
  let sub = cleanDir(), folderLabel = sub ? ('Download/SK2/' + sub) : 'Download/SK2';
  let savedNames = bs.map(x => x.n);
  if (picked) {
    try {
      let pName = decodeName(picked.name);
      let td;
      if (isFloorSubDir(pName)) td = picked;
      else {
        let sk2Dir = pName.toLowerCase() === 'sk2' ? picked : await getOrCreateDir(picked, 'SK2');
        if (sub) { td = subHandles[sub] || await getOrCreateDir(sk2Dir, sub); subHandles[sub] = td; }
        else td = sk2Dir;
      }
      for (let g of groups) {
        if (Array.isArray(g.rawFiles)) {
          for (let rf of g.rawFiles) { await saveOriginalToSubDir(rf); }
        }
      }
      for (let it of bs) {
        let f = await td.getFileHandle(it.n, { create: true });
        let w = await f.createWritable();
        await w.write(it.b); await w.close();
      }
      svd = true;
      await fin(savedNames, folderLabel);
      return;
    } catch (e) {
      dirH = null;
      alert('폴더 저장 오류: ' + e.message);
      $('sBtn').disabled = false; $('sBtn').textContent = '💾 저장';
      return;
    }
  }
  for (let it of bs) {
    let url = URL.createObjectURL(it.b);
    let a = document.createElement('a');
    a.href = url; a.download = it.n;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    await new Promise(r => setTimeout(r, 350));
    URL.revokeObjectURL(url);
  }
  svd = true;
  await fin(savedNames, 'Download');
};
$('rBtn').onclick = () => {
  if (groups.length > 0 && !svd && !confirm('저장하지 않은 사진이 있습니다. 다음으로 넘어가시겠습니까?')) return;
  doNext(false);
};

(() => {
  const btn = $('micBtn'); let sx = 0, sy = 0, bx = 0, by = 0;
  const savedPos = localStorage.getItem('sk2_fab_pos_v2');
  if (savedPos) { try { let p = JSON.parse(savedPos); btn.style.left = p.x + 'px'; btn.style.top = p.y + 'px'; btn.style.right = 'auto'; btn.style.bottom = 'auto'; } catch (e) {} }
  btn.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; const r = btn.getBoundingClientRect(); bx = r.left; by = r.top; wasDragged = false; btn.setPointerCapture(e.pointerId); });
  btn.addEventListener('pointermove', e => {
    if (!btn.hasPointerCapture(e.pointerId)) return;
    let dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 12 || Math.abs(dy) > 12) wasDragged = true;
    if (wasDragged) {
      btn.style.left = Math.max(0, Math.min(window.innerWidth - btn.offsetWidth, bx + dx)) + 'px';
      btn.style.top = Math.max(0, Math.min(window.innerHeight - btn.offsetHeight, by + dy)) + 'px';
      btn.style.right = 'auto'; btn.style.bottom = 'auto';
    }
  });
  btn.addEventListener('pointerup', e => {
    if (btn.hasPointerCapture(e.pointerId)) btn.releasePointerCapture(e.pointerId);
    if (wasDragged) localStorage.setItem('sk2_fab_pos_v2', JSON.stringify({ x: parseInt(btn.style.left), y: parseInt(btn.style.top) }));
  });
})();

window.onload = async () => {
  loadPitMap();
  let savedYm = defaultYm();
  let r = localStorage.getItem(K);
  if (r) {
    try {
      let o = JSON.parse(r);
      if (o.site) $('site').value = o.site;
      if (o.ymBase) savedYm = o.ymBase;
      if (Array.isArray(o.createdYmList)) createdYmList = o.createdYmList;
      if (o.dng) { dng = o.dng; selBtn('dGrp', dng); }
      if (o.flr) { flr = o.flr; selBtn('fGrp', flr); }
      if (o.pmp) { pmp = true; $('pump').classList.add('act'); }
      if (o.emp) { emp = true; $('emptyRm').classList.add('act'); }
      if (o.pit) $('pit').value = o.pit;
      if (o.pitSubLoc) pitSubLoc = o.pitSubLoc;
      if (o.cnt) $('cnt').value = o.cnt;
      if (o.lst) { lst = o.lst; uh(); }
      if (o.pitHist && typeof o.pitHist === 'object') pitHist = o.pitHist;
    } catch (e) {}
  }
  populateYmSelects(savedYm);
  const savedH = await loadDirHandle();
  if (savedH) {
    dirH = savedH;
    await scanExistingSk2Folders(dirH);
  }
  updPath();
  renderPitLog();
  updateDongButtonsState();
  updateDongPitBubble();
  const curVerTag = 'v0102-1931 (전체 반영 완료)';
  const lastVer = localStorage.getItem('sk2_last_ver_tag');
  if (lastVer !== curVerTag) {
    localStorage.setItem('sk2_last_ver_tag', curVerTag);
    log('🚀 업데이트 적용: ' + curVerTag, true);
  } else {
    renderDiagBox();
  }
  log(dirH ? ('이전 폴더(' + decodeName(dirH.name) + ') 기억됨 · 준비 완료') : '정상 작동 준비 완료');
};




