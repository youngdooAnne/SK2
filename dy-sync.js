(() => {
  const GH_TOKEN_KEY = 'sk2_gh_token_v1';
  const GH_REPO_DEFAULT = 'youngdooAnne/SK2';
  const TOKEN_FILE_NAME = 'sk2_token.txt';

  const getApiUrl = () => {
    const host = new Array('https://api', 'github', 'com').join('.');
    return host + '/repos/' + GH_REPO_DEFAULT + '/contents/pit-data.js';
  };

  const toBase64Utf8 = str => {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin);
  };

  const fromBase64Utf8 = b64 => {
    const clean = String(b64 || '').replace(/\s+/g, '');
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  };

  const getSk2FolderHandle = async () => {
    if (typeof loadDirHandle !== 'function') return null;
    const h = await loadDirHandle();
    if (!h) return null;
    try {
      if (h.requestPermission && (await h.queryPermission({ mode: 'readwrite' })) !== 'granted') {
        if ((await h.requestPermission({ mode: 'readwrite' })) !== 'granted') return null;
      }
      const name = (h.name || '').toLowerCase();
      if (name === 'sk2') return h;
      if (/b[1-4]f/i.test(name)) return null;
      return await h.getDirectoryHandle('SK2', { create: true });
    } catch (e) {
      return null;
    }
  };

  const saveTokenToPhoneFile = async token => {
    try { localStorage.setItem(GH_TOKEN_KEY, token); } catch (e) {}
    const sk2Dir = await getSk2FolderHandle();
    if (!sk2Dir) return false;
    try {
      try {
        const oldFh = await sk2Dir.getFileHandle(TOKEN_FILE_NAME, { create: false });
        const oldTxt = ((await (await oldFh.getFile()).text()) || '').trim();
        if (oldTxt === token) return false;
      } catch (_) {}
      const fh = await sk2Dir.getFileHandle(TOKEN_FILE_NAME, { create: true });
      const w = await fh.createWritable();
      await w.write(token);
      await w.close();
      return true;
    } catch (e) {
      return false;
    }
  };

  const loadTokenFromPhoneFile = async () => {
    try {
      const sk2Dir = await getSk2FolderHandle();
      if (sk2Dir) {
        const fh = await sk2Dir.getFileHandle(TOKEN_FILE_NAME, { create: false });
        const file = await fh.getFile();
        const txt = (await file.text() || '').trim();
        if (txt) {
          try { localStorage.setItem(GH_TOKEN_KEY, txt); } catch (e) {}
          return txt;
        }
      }
    } catch (e) {}
    try { return (localStorage.getItem(GH_TOKEN_KEY) || '').trim(); } catch (e) { return ''; }
  };

  const buildPayloadContent = () => {
    const payload = JSON.parse(JSON.stringify(PIT_MAP || {}));
    payload._FOLDER_META = {
      activeYm: typeof getYmPrefix === 'function' ? getYmPrefix() : '',
      createdYmList: Array.isArray(createdYmList) ? createdYmList : []
    };
    return 'window.DEFAULT_PIT_MAP = ' + JSON.stringify(payload, null, 2) + ';\n';
  };

  const applyMetaFromParsed = parsed => {
    if (!parsed || typeof parsed !== 'object') return;
    const meta = parsed._FOLDER_META;
    delete parsed._FOLDER_META;
    if (meta && typeof meta === 'object') {
      if (Array.isArray(meta.createdYmList)) {
        const merged = new Set([...(Array.isArray(createdYmList) ? createdYmList : []), ...meta.createdYmList]);
        createdYmList = Array.from(merged).filter(Boolean).sort();
      }
      const targetYm = meta.activeYm || (typeof getYmPrefix === 'function' ? getYmPrefix() : '');
      if (typeof populateYmSelects === 'function') populateYmSelects(targetYm);
      if (typeof updPath === 'function') updPath();
      if (typeof sv === 'function') sv();
    }
  };
  const parsePitData = code => {
    const s = code.indexOf('{');
    const e = code.lastIndexOf('}');
    if (s === -1 || e <= s) return null;
    const objStr = code.slice(s, e + 1);
    try {
      return JSON.parse(objStr);
    } catch (_) {
      return (new Function('return (' + objStr + ')'))();
    }
  };

  const pullPitDataFromGitHub = async () => {
    const token = await loadTokenFromPhoneFile();
    if (!token) return;
    if ($('ghTokenInput') && !$('ghTokenInput').value) $('ghTokenInput').value = token;
    try {
      const res = await fetch(getApiUrl() + '?t=' + Date.now(), {
        cache: 'no-store',
        headers: {
          Authorization: 'Bearer ' + token,
          Accept: 'application/vnd.github+json'
        }
      });
      if (!res.ok) return;
      const data = await res.json();
      const parsed = parsePitData(fromBase64Utf8(data.content));
      if (parsed && typeof parsed === 'object') {
        applyMetaFromParsed(parsed);
        PIT_MAP = parsed;
        savePitMapStorage();
        if (typeof curEditFloor !== 'undefined' && curEditFloor && $('cfgModal') && $('cfgModal').style.display === 'flex') {
          renderPitEditForm(curEditFloor);
        }
        if (typeof flr !== 'undefined' && flr && $('pit') && $('pit').value.trim()) {
          autoSelectDongByPit($('pit').value, 'silent');
        } else if (typeof updateDongPitBubble === 'function') {
          updateDongPitBubble();
        }
        log('☁️ GitHub 최신 pit-data.js 및 폴더 이력 자동 동기화 완료');
      }
    } catch (e) {}
  };

  const collectCurrentFormToPitMap = () => {
    const targetFloor = (typeof curEditFloor !== 'undefined' && curEditFloor) ? curEditFloor : '지하 1층';
    if (!PIT_MAP.hasOwnProperty(targetFloor)) PIT_MAP[targetFloor] = {};
    const fields = document.querySelectorAll('#pitEditForm .pit-edit-in');
    fields.forEach(inp => {
      const dong = inp.dataset.dong;
      if (!dong) return;
      const raw = String(inp.value || '').normalize('NFC');
      const arr = raw.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
      if (arr.length) PIT_MAP[targetFloor][dong] = arr;
      else delete PIT_MAP[targetFloor][dong];
    });
    savePitMapStorage();
  };

  window.pushMetaToGitHub = async () => {
    const token = await loadTokenFromPhoneFile();
    if (!token) return;
    try {
      const apiUrl = getApiUrl();
      const headers = {
        Authorization: 'Bearer ' + token,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json'
      };
      const getRes = await fetch(apiUrl + '?t=' + Date.now(), { cache: 'no-store', headers });
      if (!getRes.ok) return;
      const currentFile = await getRes.json();
      await fetch(apiUrl, {
        method: 'PUT',
        cache: 'no-store',
        headers,
        body: JSON.stringify({
          message: '저장폴더 기준 연월 자동 갱신 (' + (typeof getYmPrefix === 'function' ? getYmPrefix() : '') + ')',
          content: toBase64Utf8(buildPayloadContent()),
          sha: currentFile.sha
        })
      });
    } catch (e) {}
  };

  const syncPitDataToGitHub = async () => {
    const token = ($('ghTokenInput').value || '').trim();
    if (!token) return alert('GitHub 토큰(github_pat_...)을 먼저 입력하거나 토큰파일을 불러오세요.');
    const savedToFile = await saveTokenToPhoneFile(token);

    collectCurrentFormToPitMap();

    if (typeof flr !== 'undefined' && flr && $('pit') && $('pit').value.trim()) {
      autoSelectDongByPit($('pit').value, 'silent');
    }

    const btn = $('ghPushBtn');
    btn.disabled = true;
    btn.textContent = '⏳ GitHub 저장 중...';

    try {
      const apiUrl = getApiUrl();
      const headers = {
        Authorization: 'Bearer ' + token,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json'
      };

      const getRes = await fetch(apiUrl + '?t=' + Date.now(), { cache: 'no-store', headers });
      if (!getRes.ok) throw new Error('파일 조회 실패 (' + getRes.status + ') - 토큰 권한을 확인하세요.');
      const currentFile = await getRes.json();

      const putRes = await fetch(apiUrl, {
        method: 'PUT',
        cache: 'no-store',
        headers,
        body: JSON.stringify({
          message: '현장 모바일 수정 (' + new Date().toLocaleString('ko-KR') + ')',
          content: toBase64Utf8(buildPayloadContent()),
          sha: currentFile.sha
        })
      });

      if (!putRes.ok) {
        const errData = await putRes.json().catch(() => ({}));
        throw new Error('GitHub 업로드 실패 (' + putRes.status + '): ' + (errData.message || '쓰기 권한 확인 필요'));
      }

      savePitMapStorage();
      const fileMsg = savedToFile ? '\n(내 폰 SK2/' + TOKEN_FILE_NAME + ' 에도 새 토큰 저장됨)' : '';
      alert('✅ GitHub(pit-data.js)에 괄호 상세위치 및 폴더 이력까지 영구 저장 완료!' + fileMsg);
      log('☁️ GitHub pit-data.js 영구 저장 완료 (' + new Date().toLocaleTimeString('ko-KR') + ')');
    } finally {
      btn.disabled = false;
      btn.textContent = '☁️ GitHub에 영구 저장';
    }
  };

  const initGhBox = async () => {
    const saveBar = document.querySelector('.pit-save-bar');
    if (!saveBar || $('ghTokenInput')) return;

    const wrap = document.createElement('div');
    wrap.style.cssText = 'margin-top:10px;padding:10px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:9px;';
    wrap.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">' +
        '<span style="font-size:.8rem;font-weight:700;color:#0f172a;">☁️ GitHub 영구 동기화</span>' +
        '<label style="padding:4px 8px;background:#e2e8f0;color:#0f172a;border-radius:6px;font-size:.75rem;font-weight:700;cursor:pointer;">📂 토큰파일 불러오기<input type="file" id="ghTokenFileIn" accept=".txt" style="display:none;"></label>' +
      '</div>' +
      '<div style="display:flex;gap:5px;align-items:center;">' +
        '<input type="password" id="ghTokenInput" placeholder="토큰 입력 또는 위 버튼으로 파일 선택" style="flex:1;padding:8px;font-size:.85rem;border:1px solid #94a3b8;border-radius:7px;">' +
        '<button type="button" id="ghPushBtn" style="padding:9px 11px;background:#0f172a;color:#fff;border:none;border-radius:7px;font-weight:700;font-size:.82rem;white-space:nowrap;cursor:pointer;">☁️ GitHub에 영구 저장</button>' +
      '</div>';
    saveBar.parentNode.insertBefore(wrap, saveBar.nextSibling);

    $('ghTokenFileIn').onchange = async e => {
      const f = e.target.files && e.target.files.item(0);
      if (!f) return;
      const txt = (await f.text() || '').trim();
      if (txt) {
        $('ghTokenInput').value = txt;
        try { localStorage.setItem(GH_TOKEN_KEY, txt); } catch (err) {}
        await pullPitDataFromGitHub();
        alert('✅ 토큰 파일(' + f.name + ')을 정상적으로 불러왔습니다!');
        log('✅ 토큰 파일(' + f.name + ') 불러오기 완료');
      }
      e.target.value = '';
    };

    const savedToken = await loadTokenFromPhoneFile();
    if (savedToken) {
      $('ghTokenInput').value = savedToken;
      await pullPitDataFromGitHub();
    }

    $('ghPushBtn').onclick = async () => {
      try {
        await syncPitDataToGitHub();
      } catch (e) {
        alert('오류: ' + e.message);
        log('❌ GitHub 동기화 오류: ' + e.message);
      }
    };
  };

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initGhBox);
  } else {
    initGhBox();
  }
})();


