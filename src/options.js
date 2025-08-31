;(() => {
  // Options: Audio (Lautstärke/Mute), (einfaches) Input-Remap, Highscore-Reset
  // Abhängigkeiten: window.Storage (Modul 6), optional window.Audio, window.Input, window.Highscore, window.Router

  const K_VOL   = 'audio:volume';   // 0..1
  const K_MUTE  = 'audio:mute';     // 'true'/'false'
  const K_IMAP  = 'input:map';      // { action: { keys:[], pads:[] } }

  // ---- Helpers: Audio Bridge (tolerant gegenüber deinem Audio-API) ----
  function applyAudioVolume(vol) {
    // versuche gängige Varianten; ignoriere Fehler still
    try { if (Audio.setMasterVolume) return Audio.setMasterVolume(vol); } catch {}
    try { if (Audio.setVolume)       return Audio.setVolume(vol); } catch {}
    try { if (Audio.setMusicVolume)  return Audio.setMusicVolume(vol); } catch {}
  }
  function applyAudioMute(m) {
    try { if (Audio.setMuted) return Audio.setMuted(m); } catch {}
    try { if (Audio.mute)     return Audio.mute(m); } catch {}
    // Wenn es keine Mute-Funktion gibt, simuliere über Volume
    if (m) applyAudioVolume(0); else {
      const v = Storage.getNumber(K_VOL, 0.8);
      applyAudioVolume(v);
    }
  }

  // ---- Helpers: Input Remap live anwenden (wenn möglich) ----
  function getDefaultActionMap() {
    if (!window.Input || !Input.ACTIONS) return {};
    // tiefe Kopie
    const m = {};
    for (const [k, v] of Object.entries(Input.ACTIONS)) {
      m[k] = { keys: (v.keys ? [...v.keys] : []), pads: (v.pads ? [...v.pads] : []) };
    }
    return m;
  }

  function loadActionMap() {
    const def = getDefaultActionMap();
    const saved = Storage.getJSON(K_IMAP, null);
    if (!saved) return def;
    // mergen: nur bekannte Actions überschreiben
    for (const k of Object.keys(def)) {
      if (saved[k]) {
        if (Array.isArray(saved[k].keys)) def[k].keys = saved[k].keys.slice(0, 4);
        if (Array.isArray(saved[k].pads)) def[k].pads = saved[k].pads.slice(0, 4);
      }
    }
    return def;
  }

  function applyActionMap(map) {
    if (!window.Input || !Input.ACTIONS) return;
    for (const [k, v] of Object.entries(map)) {
      if (!Input.ACTIONS[k]) continue;
      Input.ACTIONS[k].keys = Array.isArray(v.keys) ? v.keys.slice(0, 4) : [];
      Input.ACTIONS[k].pads = Array.isArray(v.pads) ? v.pads.slice(0, 4) : [];
    }
  }

  function saveActionMap(map) {
    Storage.setJSON(K_IMAP, map);
  }

  // ---- UI State ----
  let node, unsub = [];
  let currentMap = null;
  let listening = null; // { action, kind: 'keys'|'pads', onFinish }
  let rafListen = null;

  const Options = {
    async show() {
      node = document.createElement('div');
      node.id = 'state-options';
      node.className = 'state';
      node.style.cssText = 'padding:24px; position:relative;';
      document.getElementById('app').appendChild(node);

      // Load settings
      const vol  = clamp01(Storage.getNumber(K_VOL, 0.8));
      const mute = Storage.getBool(K_MUTE, false);
      currentMap = loadActionMap();
      applyActionMap(currentMap);
      // Init audio
      try { applyAudioVolume(mute ? 0 : vol); } catch {}

      node.innerHTML = render(vol, mute, currentMap);

      // Bind events
      bindAudioUI();
      bindRemapUI();
      bindResetUI();

      // Back (ESC/Backspace)
      if (window.Input) {
        Input.enableKeyboard();
        unsub.push(Input.bind('back', { down: () => Router.goto('menu') }));
      } else {
        const onKeyBack = (e) => {
          if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); Router.goto('menu'); }
        };
        window.addEventListener('keydown', onKeyBack);
        unsub.push(() => window.removeEventListener('keydown', onKeyBack));
      }

      // Fokus
      const back = node.querySelector('#opt_back');
      if (back) back.focus();
    },

    async hide() {
      // stop listening
      stopListening();
      // cleanup
      unsub.splice(0).forEach(fn => { try { fn(); } catch {} });
      try { Input.disableKeyboard(); } catch {}
      if (node && node.parentNode) node.parentNode.removeChild(node);
      node = null;
    }
  };

  // ---- Bindings ----
  function bindAudioUI() {
    const range = node.querySelector('#opt_vol');
    const label = node.querySelector('#opt_vol_label');
    const mute  = node.querySelector('#opt_mute');

    const onVol = (v) => {
      const val = clamp01(Number(v) / 100);
      label.textContent = `${Math.round(val * 100)}%`;
      Storage.setNumber(K_VOL, val);
      if (!Storage.getBool(K_MUTE, false)) {
        applyAudioVolume(val);
      }
    };

    range.addEventListener('input', (e) => onVol(e.target.value));
    mute.addEventListener('change', (e) => {
      const m = !!e.target.checked;
      Storage.setBool(K_MUTE, m);
      applyAudioMute(m);
    });
  }

  function bindRemapUI() {
    // Buttons pro Action: fire/back (leichtgewichtig)
    ['fire', 'back'].forEach((action) => {
      const kbBtn = node.querySelector(`#bind_${action}_kb`);
      const gpBtn = node.querySelector(`#bind_${action}_gp`);

      if (kbBtn) kbBtn.addEventListener('click', () => startListening(action, 'keys'));
      if (gpBtn) gpBtn.addEventListener('click', () => startListening(action, 'pads'));
    });

    // Restore Defaults
    const restore = node.querySelector('#bind_restore');
    if (restore) {
      restore.addEventListener('click', () => {
        currentMap = getDefaultActionMap();
        saveActionMap(currentMap);
        applyActionMap(currentMap);
        rerenderBindings();
      });
    }
  }

  function bindResetUI() {
    const btn = node.querySelector('#hs_reset_all');
    if (!btn) return;
    let hold = null;
    btn.addEventListener('pointerdown', () => {
      btn.textContent = 'Hold…';
      hold = setTimeout(() => {
        try { Highscore.reset(); } catch {}
        btn.textContent = 'Reset Done';
        setTimeout(() => btn.textContent = 'Reset Highscores (Hold)', 900);
      }, 900);
    });
    ['pointerup','pointerleave'].forEach(ev =>
      btn.addEventListener(ev, () => { if (hold) { clearTimeout(hold); hold = null; btn.textContent = 'Reset Highscores (Hold)'; }})
    );
  }

  // ---- Listening / Capture ----
  function startListening(action, kind) {
    if (!currentMap[action]) currentMap[action] = { keys: [], pads: [] };
    listening = { action, kind };
    // UI feedback
    const tag = node.querySelector(`#bind_${action}_${kind === 'keys' ? 'kb' : 'gp'}`);
    if (tag) {
      tag.disabled = true;
      tag.textContent = 'Listening… (press a key / button)';
    }

    // keyboard
    const onKey = (e) => {
      if (!listening || listening.kind !== 'keys') return;
      e.preventDefault();
      captureKey(listening.action, e.code);
    };
    window.addEventListener('keydown', onKey, { once: true });
    unsub.push(() => window.removeEventListener('keydown', onKey, { once: true }));

    // gamepad via RAF polling: first edge
    if (kind === 'pads') {
      const seen = new Set();
      const step = () => {
        if (!listening || listening.kind !== 'pads') return;
        const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
        if (pads.length) {
          const gp = pads[0];
          gp.buttons.forEach((b, i) => { if (b && b.pressed && !seen.has(i)) { seen.add(i); capturePad(listening.action, i); } });
          gp.axes.forEach((v, i) => {
            if (Math.abs(v) >= 0.6) {
              const id = v < 0 ? 100 + i*2 : 101 + i*2;
              if (!seen.has(id)) { seen.add(id); capturePad(listening.action, id); }
            }
          });
        }
        rafListen = requestAnimationFrame(step);
      };
      rafListen = requestAnimationFrame(step);
    }
  }

  function stopListening() {
    if (rafListen) cancelAnimationFrame(rafListen);
    rafListen = null;

    if (listening) {
      const tag = node && node.querySelector(`#bind_${listening.action}_${listening.kind === 'keys' ? 'kb' : 'gp'}`);
      if (tag) tag.disabled = false;
      listening = null;
      rerenderBindings();
    }
  }

  function captureKey(action, code) {
    const arr = currentMap[action].keys;
    // Ersetze Primärbelegung (Index 0)
    arr[0] = code;
    saveActionMap(currentMap);
    applyActionMap(currentMap);
    stopListening();
  }

  function capturePad(action, pid) {
    const arr = currentMap[action].pads;
    arr[0] = pid;
    saveActionMap(currentMap);
    applyActionMap(currentMap);
    stopListening();
  }

  // ---- Rendering ----
  function rerenderBindings() {
    if (!node) return;
    const fireKb = node.querySelector('#cur_fire_kb');
    const fireGp = node.querySelector('#cur_fire_gp');
    const backKb = node.querySelector('#cur_back_kb');
    const backGp = node.querySelector('#cur_back_gp');
    if (!currentMap) return;

    if (fireKb) fireKb.textContent = fmtKeys(currentMap.fire?.keys);
    if (fireGp) fireGp.textContent = fmtPads(currentMap.fire?.pads);
    if (backKb) backKb.textContent = fmtKeys(currentMap.back?.keys);
    if (backGp) backGp.textContent = fmtPads(currentMap.back?.pads);

    // Buttons resetten
    ['fire','back'].forEach(action => {
      const kbBtn = node.querySelector(`#bind_${action}_kb`);
      const gpBtn = node.querySelector(`#bind_${action}_gp`);
      if (kbBtn) { kbBtn.disabled = false; kbBtn.textContent = 'Rebind Key'; }
      if (gpBtn) { gpBtn.disabled = false; gpBtn.textContent = 'Rebind Button'; }
    });
  }

  function fmtKeys(arr) {
    if (!arr || !arr.length) return '—';
    return arr.slice(0,1).join(', ');
  }

  function fmtPads(arr) {
    if (!arr || !arr.length) return '—';
    return arr.slice(0,1).map(v => (v >= 100 ? axisName(v) : `Button ${v}`)).join(', ');
  }

  function axisName(id) {
    const n = id - 100;
    const i = Math.floor(n / 2), pos = (n % 2) === 1;
    const axis = ['LX','LY','RX','RY'][i] || `AX${i}`;
    const dir = (i % 2 === 1) ? (pos ? 'Down' : 'Up') : (pos ? 'Right' : 'Left');
    return `${axis} ${dir}`;
  }

  function render(vol, mute, map) {
    return `
      <div style="max-width:720px; margin:0 auto;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:18px;">
          <a id="opt_back" href="javascript:void(0)" onclick="Router.goto('menu')" style="text-decoration:none; color:#8eb4ff; outline:none;">← Back</a>
          <h1 style="margin:0; font-size:24px; letter-spacing:.8px;">Options</h1>
          <span></span>
        </div>

        <section style="border:1px solid #283245; border-radius:12px; padding:16px; background:#0c1118; margin-bottom:16px;">
          <h2 style="margin:0 0 12px 0; font-size:16px;">Audio</h2>
          <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
            <label style="width:140px;">Master Volume</label>
            <input id="opt_vol" type="range" min="0" max="100" value="${Math.round(vol*100)}" />
            <span id="opt_vol_label">${Math.round(vol*100)}%</span>
          </div>
          <div style="margin-top:10px;">
            <label><input id="opt_mute" type="checkbox" ${mute ? 'checked' : ''}/> Mute</label>
          </div>
        </section>

        <section style="border:1px solid #283245; border-radius:12px; padding:16px; background:#0c1118; margin-bottom:16px;">
          <h2 style="margin:0 0 12px 0; font-size:16px;">Input (Remap)</h2>

          <div style="display:grid; grid-template-columns: 140px 1fr 1fr; gap:10px; align-items:center;">
            <div style="opacity:.8;">Fire</div>
            <div>Key: <b id="cur_fire_kb">${fmtKeys(map.fire?.keys)}</b></div>
            <div>Pad: <b id="cur_fire_gp">${fmtPads(map.fire?.pads)}</b></div>

            <div></div>
            <div><button id="bind_fire_kb">Rebind Key</button></div>
            <div><button id="bind_fire_gp">Rebind Button</button></div>

            <div style="opacity:.8; margin-top:8px;">Back</div>
            <div style="margin-top:8px;">Key: <b id="cur_back_kb">${fmtKeys(map.back?.keys)}</b></div>
            <div style="margin-top:8px;">Pad: <b id="cur_back_gp">${fmtPads(map.back?.pads)}</b></div>

            <div></div>
            <div><button id="bind_back_kb">Rebind Key</button></div>
            <div><button id="bind_back_gp">Rebind Button</button></div>
          </div>

          <div style="margin-top:12px;">
            <button id="bind_restore">Restore Defaults</button>
          </div>
        </section>

        <section style="border:1px solid #283245; border-radius:12px; padding:16px; background:#0c1118;">
          <h2 style="margin:0 0 12px 0; font-size:16px;">Highscores</h2>
          <button id="hs_reset_all" title="Hold to reset">Reset Highscores (Hold)</button>
        </section>
      </div>
    `;
  }

  function clamp01(x){ x=Number(x)||0; return x<0?0:x>1?1:x; }

  // Router-State registrieren
  if (window.Router && typeof Router.register === 'function') {
    Router.register('options', Options);
  }
})();

