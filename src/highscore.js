;(() => {
  // Highscore Modul – Top10 Anzeige + Persistenz + Eintrags-Flow
  // Abhängigkeiten: window.Storage (Modul 6), optional window.Input, window.Router

  const KEY = 'highscore:list';
  const MAX = 10;
  const MENU_BG = 'assets/graphics/menu.png';

  // ---------- Persistenz ----------
  function loadList() {
    const list = Storage.getJSON(KEY, []);
    if (!Array.isArray(list)) return [];
    return list
      .filter(e => e && Number.isFinite(e.score))
      .slice(0, 200);
  }

  function saveList(list) { try { Storage.setJSON(KEY, list); } catch {} }

  function sortDesc(list) {
    list.sort((a, b) => (b.score !== a.score) ? (b.score - a.score) : (a.ts - b.ts));
    return list;
  }

  function topN(n = MAX) { return sortDesc(loadList()).slice(0, n); }

  function sanitizeName(raw) {
    const s = String(raw ?? '').replace(/\s+/g, ' ').trim();
    if (!s) return 'PLAYER';
    // Max 10 Zeichen wie gefordert
    const clean = s.replace(/[^\w äöüÄÖÜß\-\.]/g, '').slice(0, 10);
    return clean || 'PLAYER';
  }

  function addEntry(name, score) {
    const entry = { name: sanitizeName(name), score: Math.max(0, Math.floor(Number(score) || 0)), ts: Date.now() };
    const list = loadList();
    list.push(entry);
    sortDesc(list);
    list.length = Math.min(list.length, MAX);
    saveList(list);
    return entry;
  }

  // ---- Reset: Liste garantiert leeren ----
  function resetAll() {
    try { Storage.setJSON(KEY, []); } catch {}
  }

  // ---------- Name-Dialog ----------
  function promptName(score, { onSave, onCancel } = {}) {
    const overlay = document.createElement('div');
    overlay.style.cssText = `
      position:fixed; inset:0; background:rgba(0,0,0,.6); z-index:9999;
      display:flex; align-items:center; justify-content:center; backdrop-filter: blur(2px);
    `;
    const box = document.createElement('div');
    box.style.cssText = `
      min-width:320px; max-width:90vw; padding:18px 16px; border-radius:10px;
      background:#101318; color:#e7ecf2; box-shadow:0 10px 40px rgba(0,0,0,.45);
      font:14px/1.4 ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto;
    `;
    box.innerHTML = `
      <div style="font-size:18px; font-weight:700; margin-bottom:10px;">New High Score!</div>
      <div style="opacity:.85; margin-bottom:12px;">Your score: <b>${Math.floor(score)}</b></div>
      <label style="display:block; margin:8px 0 4px;">Name</label>
      <input id="hs_name" type="text" maxlength="10" placeholder="PLAYER"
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

  // ---------- Highscore-UI (Router-State) ----------
  let node, unsub = [];
  let rafId = 0;
  let idleMs = 10000; // 10s
  let idleLeft = idleMs;
  let lastTs = 0;
  let idleLabel = null;

  const HighscoreState = {
    async show() {
      node = document.createElement('div');
      node.id = 'state-highscore';
      node.className = 'state';
      node.style.cssText = `
        position:absolute; inset:0; display:grid; place-items:center; background:#000; color:#e8eefc;
        font-family:"Press Start 2P","PressStart2P-Regular",monospace;
        image-rendering:pixelated;
      `;

      ensureArcadeFont();

      // 1024×768 Bühne (wie Menü)
      const frame = document.createElement('div');
      frame.style.cssText = `
        position:relative; width:1024px; height:768px; overflow:hidden;
        background:#05070c; border-radius:6px;
        box-shadow: 0 0 0 1px rgba(255,255,255,.06) inset, 0 30px 80px rgba(0,0,0,.65);
      `;
      node.appendChild(frame);

      // Dezenter Hintergrund
      const bg = document.createElement('div');
      bg.style.cssText = `
        position:absolute; inset:0; background:url('${MENU_BG}') center/cover no-repeat;
        opacity:.12; filter:contrast(.95) brightness(.95); pointer-events:none;
      `;
      frame.appendChild(bg);

      // Panel
      const panel = document.createElement('div');
      panel.style.cssText = `
        position:relative; width:100%; height:100%;
        padding:36px 40px; display:flex; flex-direction:column; align-items:center;
      `;
      frame.appendChild(panel);

      // Topbar (ohne Titel)
      const topbar = document.createElement('div');
      topbar.style.cssText = `
        width:min(760px,92%); display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:0;
      `;
      const back = document.createElement('a');
      back.id = 'hs_back';
      back.href = 'javascript:void(0)';
      back.textContent = '← MENU';
      back.style.cssText = `text-decoration:none; color:#8eb4ff; outline:none; text-shadow:0 1px 0 rgba(0,0,0,.5)`;
      back.onclick = () => Router.goto('menu');

      const spacer = document.createElement('span');
      spacer.textContent = ' ';

      const reset = document.createElement('button');
      reset.id = 'hs_reset';
      reset.title = 'Hold to reset';
      reset.textContent = 'Reset Highscores (Hold)';
      reset.style.cssText = `
        padding:6px 10px; border-radius:8px; border:1px solid #2a3547; background:#121925; color:#c7d2e1; cursor:pointer;
        font-family:inherit;
      `;

      topbar.appendChild(back);
      topbar.appendChild(spacer);
      topbar.appendChild(reset);
      panel.appendChild(topbar);

      // Titel 50px unter Topbar, zentriert; 20px Abstand zur Tabelle
      const title = document.createElement('h1');
      title.textContent = 'HIGH SCORES';
      title.style.cssText = `
        margin:50px 0 20px; font-size:22px; letter-spacing:.8px; text-align:center; color:#fff;
        text-shadow:
          0 1px 0 rgba(0,0,0,.55),
          0 0 10px rgba(53,194,255,.85),
          0 0 20px rgba(53,194,255,.65),
          0 0 34px rgba(53,194,255,.45);
      `;
      panel.appendChild(title);

      // Tabelle (ohne jeden Rahmen/Panel-Hintergrund)
      const header = document.createElement('div');
      header.style.cssText = `
        width:min(640px,92%); display:grid; grid-template-columns:56px auto 96px;
        gap:8px; padding:8px 14px; font-weight:700; background:none; border:none;
      `;
      header.innerHTML = `
        <div>Rank</div><div>Name</div><div style="text-align:right;">Score</div>
      `;
      panel.appendChild(header);

      const rowsWrap = document.createElement('div');
      rowsWrap.id = 'hs_rows';
      rowsWrap.style.cssText = `width:min(640px,92%);`;
      panel.appendChild(rowsWrap);

      // Hint + Idle
      const hint = document.createElement('div');
      hint.style.cssText = `
        margin-top:10px; color:#c8d2e6; font-size:12px; opacity:.9; text-align:center;
        text-shadow:0 1px 0 rgba(0,0,0,.45);
      `;
      hint.innerHTML = `ESC/BACK = MENU &nbsp; • &nbsp; Auto return in <span id="hs_idle">10</span>s`;
      panel.appendChild(hint);
      idleLabel = hint.querySelector('#hs_idle');

      // CRT Overlays
      const scan = document.createElement('div');
      scan.style.cssText = `
        position:absolute; inset:0; pointer-events:none;
        background:linear-gradient(rgba(0,0,0,0) 95%, rgba(0,0,0,.22) 100%);
        background-size:100% 3px; mix-blend-mode:multiply; opacity:.38;
      `;
      frame.appendChild(scan);

      const vig = document.createElement('div');
      vig.style.cssText = `
        position:absolute; inset:0; pointer-events:none;
        background:radial-gradient(120% 90% at 50% 50%, #0000 0%, #0000 60%, rgba(0,0,0,.55) 100%);
        mix-blend-mode:multiply;
      `;
      frame.appendChild(vig);

      // Footer klein
      const foot = document.createElement('div');
      foot.style.cssText = `
        position:absolute; left:0; right:0; bottom:18px; text-align:center;
        color:#a9b4c7; font-size:11px; opacity:.8; text-shadow:0 1px 0 rgba(0,0,0,.45);
      `;
      foot.textContent = '© TOBYTRONIC – Rebound Shell';
      frame.appendChild(foot);

      // DOM anhängen
      document.getElementById('app').appendChild(node);

      // Rows rendern
      renderRows();

      // ESC/BACK
      const onKeyBack = (e) => {
        if (e.key === 'Escape' || e.key === 'Backspace') {
          e.preventDefault();
          Router.goto('menu');
        }
      };
      window.addEventListener('keydown', onKeyBack);
      unsub.push(() => window.removeEventListener('keydown', onKeyBack));

      if (window.Input) {
        Input.enableKeyboard();
        unsub.push(Input.bind('back', { down: () => Router.goto('menu') }));
      }

      // Reset-Button (Hold) – robust für pointer/mouse/touch
      bindResetButton(reset);

      // Idle-Loop starten
      lastTs = performance.now();
      idleLeft = idleMs;
      rafId = requestAnimationFrame(idleLoop);

      // Idle-Reset auf Aktivität
      ['mousemove','pointerdown','keydown','wheel','touchstart'].forEach(ev => {
        window.addEventListener(ev, resetIdle, { passive:true });
        unsub.push(() => window.removeEventListener(ev, resetIdle, { passive:true }));
      });
    },

    async hide() {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;

      unsub.splice(0).forEach(fn => { try { fn(); } catch {} });
      try { Input.disableKeyboard(); } catch {}
      if (node && node.parentNode) node.parentNode.removeChild(node);
      node = null;
      idleLabel = null;
    }
  };

  function renderRows() {
    const el = node.querySelector('#hs_rows');
    if (!el) return;
    const list = topN(MAX);
    el.innerHTML = list.map((e, i) => rowHTML(e, i)).join('') || emptyState();
  }

  function rowHTML(e, i) {
    const rank = String(i + 1).padStart(2, ' ');
    const name = (e.name || 'PLAYER').toUpperCase();
    const score = String(e.score);
    const glow =
      i === 0 ? 'color:#fff; text-shadow:0 1px 0 rgba(0,0,0,.6), 0 0 10px rgba(53,194,255,.85), 0 0 20px rgba(53,194,255,.65);' :
      i === 1 ? 'color:#e9f6ff; text-shadow:0 1px 0 rgba(0,0,0,.5), 0 0 8px rgba(53,194,255,.55);' :
      i === 2 ? 'color:#d8e8ff; text-shadow:0 1px 0 rgba(0,0,0,.45), 0 0 6px rgba(53,194,255,.4);' :
                'color:#dbe7ff;';

    // Zeilen ohne Panel, nur Divider
    return `
      <div class="row" style="display:grid; grid-template-columns:56px auto 96px; gap:8px; padding:10px 14px; border-bottom:1px solid rgba(255,255,255,.06);">
        <div style="opacity:.8;">#${rank}</div>
        <div style="letter-spacing:.4px; white-space:nowrap; ${glow}">${escapeHtml(name)}</div>
        <div style="text-align:right; font-variant-numeric:tabular-nums; ${glow}">${escapeHtml(score)}</div>
      </div>
    `;
  }

  function emptyState() {
    return `<div style="padding:16px; opacity:.75;">No entries yet. Play a round and save your score!</div>`;
  }

  // ---- Reset-Button: pointer/mouse/touch robust ----
  function bindResetButton(btn) {
    if (!btn) return;
    let hold = null;

    const start = () => {
      btn.textContent = 'Hold…';
      hold = setTimeout(() => {
        resetAll(); renderRows();
        btn.textContent = 'Reset Done';
        setTimeout(() => btn.textContent = 'Reset Highscores (Hold)', 900);
      }, 900);
    };
    const stop = () => {
      if (hold) { clearTimeout(hold); hold = null; btn.textContent = 'Reset Highscores (Hold)'; }
    };

    // Pointer
    btn.addEventListener('pointerdown', start);
    ['pointerup','pointerleave','pointercancel'].forEach(ev => btn.addEventListener(ev, stop));

    // Mouse / Touch Fallbacks (für Browser ohne saubere Pointer-Events)
    btn.addEventListener('mousedown', start);
    btn.addEventListener('mouseup', stop);
    btn.addEventListener('mouseleave', stop);
    btn.addEventListener('touchstart', start, { passive: true });
    btn.addEventListener('touchend', stop);
    btn.addEventListener('touchcancel', stop);
  }

  // ---------- Idle zurück zum Menü ----------
  function idleLoop(ts) {
    const dt = ts - lastTs; lastTs = ts;
    idleLeft -= dt;
    if (idleLabel) idleLabel.textContent = Math.max(0, Math.ceil(idleLeft/1000));
    if (idleLeft <= 0) { Router.goto('menu'); return; }
    rafId = requestAnimationFrame(idleLoop);
  }
  function resetIdle() { idleLeft = idleMs; }

  // ---------- Utils ----------
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  function ensureArcadeFont() {
    const id = 'press-start-2p-link';
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap';
    document.head.appendChild(link);
  }

  // ---------- Öffentliche API ----------
  const HighscoreAPI = {
    add(score, cb) { promptName(score, { onSave: cb }); },
    addSilent(name, score) { return addEntry(name, score); },
    top: () => topN(MAX),
    reset: resetAll
  };

  if (window.Router && typeof Router.register === 'function') {
    Router.register('highscore', HighscoreState);
  }

  window.Highscore = HighscoreAPI;
})();

