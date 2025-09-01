;(() => {
  // Highscore Modul – Top10 Anzeige + Persistenz + Eintrags-Flow
  // Abhängigkeiten: window.Storage (Modul 6), optional window.Input, window.Router, window.Audio

  const KEY = 'highscore:list'; // Storage-Schlüssel
  const MAX = 10;

  // ---------- Persistenz ----------
  function loadList() {
    const list = Storage.getJSON(KEY, []);
    // sanity
    if (!Array.isArray(list)) return [];
    return list
      .filter(e => e && Number.isFinite(e.score))
      .slice(0, 200); // soft cap
  }

  function saveList(list) {
    try { Storage.setJSON(KEY, list); } catch {}
  }

  function sortDesc(list) {
    list.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      // bei gleichen Punkten: älterer Eintrag zuerst
      return a.ts - b.ts;
    });
    return list;
  }

  function topN(n = MAX) {
    return sortDesc(loadList()).slice(0, n);
  }

  function sanitizeName(raw) {
    const s = String(raw ?? '').replace(/\s+/g, ' ').trim();
    if (!s) return 'PLAYER';
    // nur druckbare ASCII + Umlaute / Bindestrich / Unterstrich
    const clean = s.replace(/[^\w äöüÄÖÜß\-\.]/g, '').slice(0, 12);
    return clean || 'PLAYER';
  }

  function addEntry(name, score) {
    const entry = {
      name: sanitizeName(name),
      score: Math.max(0, Math.floor(Number(score) || 0)),
      ts: Date.now()
    };
    const list = loadList();
    list.push(entry);
    sortDesc(list);
    // auf Top10 einkürzen
    list.length = Math.min(list.length, MAX);
    saveList(list);
    return entry;
  }

  function resetAll() {
    Storage.reset(KEY.replace(/:.+$/, '')); // nur eigener Namespace? Fallback:
    try { localStorage.removeItem(Storage.key(KEY)); } catch {}
  }

  // ---------- Name-Dialog (inline, modal) ----------
  function promptName(score, { onSave, onCancel } = {}) {
    // Overlay
    const overlay = document.createElement('div');
    overlay.style.cssText = `
      position:fixed; inset:0; background:rgba(0,0,0,.6); z-index:9999;
      display:flex; align-items:center; justify-content:center; backdrop-filter: blur(2px);
    `;
    const box = document.createElement('div');
    box.style.cssText = `
      min-width: 320px; max-width: 90vw; padding:18px 16px; border-radius:10px;
      background:#101318; color:#e7ecf2; box-shadow:0 10px 40px rgba(0,0,0,.45);
      font: 14px/1.4 ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto;
    `;
    box.innerHTML = `
      <div style="font-size:18px; font-weight:700; margin-bottom:10px;">New High Score!</div>
      <div style="opacity:.85; margin-bottom:12px;">Your score: <b>${Math.floor(score)}</b></div>
      <label style="display:block; margin:8px 0 4px;">Name</label>
      <input id="hs_name" type="text" maxlength="12" placeholder="PLAYER"
             style="width:100%; padding:8px 10px; border-radius:8px; border:1px solid #263041; background:#0b0f14; color:#e7ecf2;">
      <div style="display:flex; gap:8px; margin-top:14px; justify-content:flex-end;">
        <button id="hs_cancel" style="padding:8px 12px; border-radius:8px; border:0; background:#263041; color:#d0d6dd; cursor:pointer;">Cancel</button>
        <button id="hs_ok"     style="padding:8px 12px; border-radius:8px; border:0; background:#3d7bfd; color:white; cursor:pointer;">Save</button>
      </div>
    `;
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const input = box.querySelector('#hs_name');
    const btnOk = box.querySelector('#hs_ok');
    const btnCancel = box.querySelector('#hs_cancel');
    input.value = Storage.getItem('playerName', '') || '';
    setTimeout(() => input.focus(), 0);

    function close() {
      try { document.body.removeChild(overlay); } catch {}
      window.removeEventListener('keydown', onKey);
    }

    function doSave() {
      const name = sanitizeName(input.value);
      Storage.setItem('playerName', name);
      const saved = addEntry(name, score);
      if (onSave) try { onSave(saved); } catch {}
      close();
    }

    function onKey(e) {
      if (e.key === 'Enter') { e.preventDefault(); doSave(); }
      else if (e.key === 'Escape') { e.preventDefault(); if (onCancel) onCancel(); close(); }
    }

    btnOk.addEventListener('click', doSave);
    btnCancel.addEventListener('click', () => { if (onCancel) onCancel(); close(); });
    window.addEventListener('keydown', onKey);
  }

  // ---------- Highscore-UI (Router-State 'highscore') ----------
  let node, unsubscribe = [];
  const HighscoreState = {
    async show() {
      node = document.createElement('div');
      node.id = 'state-highscore';
      node.className = 'state';
      node.style.cssText = 'padding:24px; position:relative;';
      node.innerHTML = render();
      document.getElementById('app').appendChild(node);

      // Back-Controls
      if (window.Input) {
        Input.enableKeyboard();
        unsubscribe.push(Input.bind('back', { down: () => Router.goto('menu') }));
      } else {
        window.addEventListener('keydown', onKeyBack);
        unsubscribe.push(() => window.removeEventListener('keydown', onKeyBack));
      }

      // Reset-Button (optional sichtbar)
      const btnReset = node.querySelector('#hs_reset');
      if (btnReset) {
        let hold = null;
        btnReset.addEventListener('pointerdown', () => {
          btnReset.textContent = 'Hold…';
          hold = setTimeout(() => {
            resetAll();
            rerender();
            btnReset.textContent = 'Reset Done';
            setTimeout(() => btnReset.textContent = 'Reset Highscores (Hold)', 1000);
          }, 900);
        });
        btnReset.addEventListener('pointerup',   () => { if (hold) { clearTimeout(hold); hold = null; btnReset.textContent = 'Reset Highscores (Hold)'; }});
        btnReset.addEventListener('pointerleave',() => { if (hold) { clearTimeout(hold); hold = null; btnReset.textContent = 'Reset Highscores (Hold)'; }});
      }

      // Fokus auf Back-Link
      const back = node.querySelector('#hs_back');
      if (back) back.focus();
    },

    async hide() {
      unsubscribe.splice(0).forEach(fn => { try { fn(); } catch {} });
      try { Input.disableKeyboard(); } catch {}
      if (node && node.parentNode) node.parentNode.removeChild(node);
      node = null;
    }
  };

  function onKeyBack(e) {
    if (e.key === 'Escape' || e.key === 'Backspace') {
      e.preventDefault(); Router.goto('menu');
    }
  }

  function rerender() {
    if (!node) return;
    node.innerHTML = render();
  }

  function renderRow(e, i) {
    const rank = String(i + 1).padStart(2, ' ');
    const name = (e.name || 'PLAYER').toUpperCase();
    const score = String(e.score);
    return `
      <div class="row" style="display:grid; grid-template-columns: 48px 1fr 120px; gap:8px; padding:8px 10px; border-bottom:1px solid rgba(255,255,255,.06);">
        <div style="opacity:.7;">#${rank}</div>
        <div style="font-weight:600; letter-spacing:.4px;">${escapeHtml(name)}</div>
        <div style="text-align:right; font-variant-numeric: tabular-nums;">${escapeHtml(score)}</div>
      </div>
    `;
  }

  function render() {
    const list = topN(MAX);
    const rows = list.map(renderRow).join('');
    return `
      <div style="max-width:680px; margin:0 auto;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:16px;">
          <a id="hs_back" href="javascript:void(0)" onclick="Router.goto('menu')" style="text-decoration:none; color:#8eb4ff; outline:none;">← Back</a>
          <h1 style="margin:0; font-size:24px; letter-spacing:.8px;">High Scores</h1>
          <button id="hs_reset" title="Hold to reset" style="padding:6px 10px; border-radius:8px; border:1px solid #2a3547; background:#121925; color:#c7d2e1; cursor:pointer;">Reset Highscores (Hold)</button>
        </div>
        <div style="border:1px solid #283245; border-radius:12px; overflow:hidden; background:linear-gradient(180deg,#0c1016,#0a0e13);">
          <div style="display:grid; grid-template-columns: 48px 1fr 120px; gap:8px; padding:10px; font-weight:700; background:#0f1520; border-bottom:1px solid #283245;">
            <div>Rank</div><div>Name</div><div style="text-align:right;">Score</div>
          </div>
          <div>${rows || emptyState()}</div>
        </div>
      </div>
    `;
  }

  function emptyState() {
    return `
      <div style="padding:16px; opacity:.7;">
        No entries yet. Play a round and save your score!
      </div>
    `;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  // ---------- Öffentliche API ----------
  // - Highscore.add(score): Name-Dialog → Speichern → optional zurückrufen
  // - Highscore.addSilent(name, score): direkt speichern (ohne Dialog)
  // - Highscore.top(): Array der Top-10
  // - Highscore.reset(): alles löschen
  const HighscoreAPI = {
    add(score, cb) { promptName(score, { onSave: cb }); },
    addSilent(name, score) { return addEntry(name, score); },
    top: () => topN(MAX),
    reset: resetAll
  };

  // Router-State registrieren, falls vorhanden
  if (window.Router && typeof Router.register === 'function') {
    Router.register('highscore', HighscoreState);
  }

  window.Highscore = HighscoreAPI;
})();

