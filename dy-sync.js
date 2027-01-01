(() => {
  const GH_TOKEN_KEY = 'sk2_gh_token_v1';
  const GH_REPO_DEFAULT = 'youngdooAnne/SK2';

  const toBase64Utf8 = str => {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin);
  };

  const syncPitDataToGitHub = async () => {
    const token = ($('ghTokenInput').value || '').trim();
    if (!token) return alert('GitHub 토큰(github_pat_...)을 먼저 입력해 주세요.');
    localStorage.setItem(GH_TOKEN_KEY, token);

    if (typeof curEditFloor !== 'undefined' && curEditFloor) {
      if (!PIT_MAP[curEditFloor]) PIT_MAP[curEditFloor] = {};
      document.querySelectorAll('#pitEditForm .pit-edit-in').forEach(inp => {
        const dong = inp.dataset.dong;
        const arr = inp.value.split(',').map(s => s.trim()).filter(Boolean);
        if (arr.length) PIT_MAP[curEditFloor][dong] = arr;
        else delete PIT_MAP[curEditFloor][dong];
      });
      savePitMapStorage();
    }

    const btn = $('ghPushBtn');
    btn.disabled = true;
    btn.textContent = '⏳ GitHub 저장 중...';

    try {
      const host = ['https://api', 'github', 'com'].join('.');
      const apiUrl = host + '/repos/' + GH_REPO_DEFAULT + '/contents/pit-data.js';
      const headers = {
        Authorization: 'Bearer ' + token,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json'
      };

      const getRes = await fetch(apiUrl, { headers });
      if (!getRes.ok) throw new Error('파일 조회 실패 (' + getRes.status + ') - 토큰 권한을 확인하세요.');
      const currentFile = await getRes.json();

      const content = 'window.DEFAULT_PIT_MAP = ' + JSON.stringify(PIT_MAP, null, 2) + ';\n';
      const putRes = await fetch(apiUrl, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          message: '현장 모바일 수정 (' + new Date().toLocaleString('ko-KR') + ')',
          content: toBase64Utf8(content),
          sha: currentFile.sha
        })
      });

      if (!putRes.ok) throw new Error('GitHub 업로드 실패 (' + putRes.status + ')');

      alert('✅ GitHub(pit-data.js)에 영구 저장 완료!\n이제 창을 닫거나 다른 폰에서 열어도 그대로 유지됩니다.');
      log('☁️ GitHub pit-data.js 영구 저장 완료');
    } finally {
      btn.disabled = false;
      btn.textContent = '☁️ GitHub에 영구 저장';
    }
  };

  const initGhBox = () => {
    const saveBar = document.querySelector('.pit-save-bar');
    if (!saveBar || $('ghTokenInput')) return;

    const wrap = document.createElement('div');
    wrap.style.cssText = 'margin-top:10px;padding:10px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:9px;';
    wrap.innerHTML =
      '<div style="font-size:.8rem;font-weight:700;color:#0f172a;margin-bottom:5px;">☁️ GitHub 영구 동기화 (youngdooAnne/SK2)</div>' +
      '<div style="display:flex;gap:5px;align-items:center;">' +
        '<input type="password" id="ghTokenInput" placeholder="토큰(github_pat_...) 붙여넣기" style="flex:1;padding:8px;font-size:.85rem;border:1px solid #94a3b8;border-radius:7px;">' +
        '<button type="button" id="ghPushBtn" style="padding:9px 11px;background:#0f172a;color:#fff;border:none;border-radius:7px;font-weight:700;font-size:.82rem;white-space:nowrap;cursor:pointer;">☁️ GitHub에 영구 저장</button>' +
      '</div>';
    saveBar.parentNode.insertBefore(wrap, saveBar.nextSibling);

    const savedToken = localStorage.getItem(GH_TOKEN_KEY);
    if (savedToken) $('ghTokenInput').value = savedToken;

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
