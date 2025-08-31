;(() => {
  // MENU: zentriertes Logo + hübsche Liste + KB/Gamepad/Touch + Fade beim Start
  let node, listEl, rafId;
  let keyHandler, clickHandlers = [];
  let started = false;

  const INTRO_MUSIC = 'assets/audio/intro.mp3';
  const MENU_LOGO   = 'assets/graphics/logo_rebound.png'; // anpassen falls nötig

  const ITEMS = [
    { id: 'start',    label: 'Start Game' },
    { id: 'highscore',label: 'Highscore' },
    { id: 'options',  label: 'Options' },
    { id: 'quit',     label: 'Quit' }
  ];
  let sel = 0;

  // --- Neu: zentrale Input-Nutzung wenn vorhanden ---
  let usingInput = false;
  let unsubs = [];

  // ---------- Helper ----------
  function btn(gp, i, threshold = 0.5) {
    const b = gp && gp.buttons && gp.buttons[i];
    return !!(b && (b.pressed || b.value > threshold));
  }
  function anyBtn(gp, indices, threshold = 0.5) {
    for (const i of indices) if (btn(gp, i, threshold)) return true;
    return false;
  }

  // --- Neu: Audio-Bridge (Options-Einstellungen anwenden) ---
  function applyAudioVolume(vol) {
    try { if (Audio.setMasterVolume) return Audio.setMasterVolume(vol); } catch {}
    try { if (Audio.setVolume)       return Audio.setVolume(vol); } catch {}
    try { if (Audio.setMusicVolume)  return Audio.setMusicVolume(vol); } catch {}
  }
  function applyAudioMute(m) {
    try { if (Audio.setMuted) return Audio.setMuted(m); } catch {}
    try { if (Audio.mute)     return Audio.mute(m); } catch {}
    if (m) applyAudioVolume(0);
  }

  // ---------- Styles ----------
  const styles = {
    root: `
      position:absolute; inset:0; display:grid; place-items:center;
      background: linear-gradient(180deg, rgba(0,0,0,0.15), rgba(0,0,0,0.35));
      backdrop-filter: blur(0.5px);
    `,
    panel: `
      display:flex; flex-direction:column; align-items:center; gap:22px;
      padding:24px 28px; border-radius:16px;
      background: rgba(0,0,0,0.25);
      box-shadow: 0 10px 30px rgba(0,0,0,0.35), inset 0 0 0 1px rgba(255,255,255,0.06);
      min-width:min(520px, 92vw);
    `,
    logo: `
      width:min(520px, 70vw); max-width:520px; height:auto; display:block;
      filter: drop-shadow(0 6px 18px rgba(0,0,0,0.6));
      user-select:none; -webkit-user-drag:none;
    `,
    list: `
      display:flex; flex-direction:column; width:100%; gap:10px; margin:6px 0 2px;
    `,
    item: (active) => `
      display:flex; align-items:center; justify-content:center;
      height:46px; border-radius:12px; cursor:pointer; user-select:none;
      font: 600 16px/1.1 system-ui, Segoe UI, Roboto, Arial, sans-serif;
      letter-spacing:.4px;
      ${active
        ? `background: linear-gradient(180deg, #1e2b3a, #14202c);
           box-shadow: 0 0 0 2px #35c2ff, 0 10px 22px rgba(0,0,0,0.35);
           color:#eaf6ff; transform: translateY(-1px);`
        : `background: rgba(255,255,255,0.06);
           box-shadow: inset 0 0 0 1px rgba(255,255,255,0.06);
           color:#d9d9d9;`}
      transition: transform .08s ease, box-shadow .12s ease, background .12s ease;
      text-shadow: ${active ? '0 1px 0 rgba(0,0,0,0.5)' : 'none'};
    `,
    hint: `
      color:#aab0b7; font: 13px/1.2 system-ui, Segoe UI, Roboto, Arial;
      opacity:.9; text-align:center; margin-top:2px;
    `
  };

  // ---------- Render ----------
  function render() {
    node = document.createElement('div');
    node.id = 'state-menu';
    node.className = 'state';
    node.style.cssText = styles.root;

    const panel = document.createElement('div');
    panel.style.cssText = styles.panel;

    // Logo
    const logo = document.createElement('img');
    logo.src = MENU_LOGO;
    logo.alt = 'Logo';
    logo.style.cssText = styles.logo;
    logo.onerror = () => { logo.style.display = 'none'; };
    panel.appendChild(logo);

    // Liste
    listEl = document.createElement('div');
    listEl.style.cssText = styles.list;
    panel.appendChild(listEl);

    // Items
    ITEMS.forEach((it, i) => {
      const btnEl = document.createElement('div');
      btnEl.dataset.id = it.id;
      btnEl.textContent = it.label;
      btnEl.style.cssText = styles.item(i === sel);
      listEl.appendChild(btnEl);

      // Touch/Mouse
      const onOver = () => setSel(i);
      const onClick = () => activate(it.id);
      btnEl.addEventListener('pointerenter', onOver);
      btnEl.addEventListener('click', onClick);
      clickHandlers.push([btnEl, 'pointerenter', onOver], [btnEl, 'click', onClick]);
    });

    // Hint (Back ohne Aktion im Menü)
    const hint = document.createElement('div');
    hint.style.cssText = styles.hint;
    hint.innerHTML = '↑/↓ oder W/S &nbsp;•&nbsp; A/Enter/Space = OK &nbsp;•&nbsp; Touch: Tippen';
    panel.appendChild(hint);

    document.getElementById('app').appendChild(node);
    node.appendChild(panel);
    highlight();
  }

  function setSel(i) {
    sel = (i + ITEMS.length) % ITEMS.length;
    highlight();
  }

  function highlight() {
    const children = Array.from(listEl.children);
    children.forEach((el, i) => {
      el.style.cssText = styles.item(i === sel);
    });
  }

  async function activate(id) {
    switch (id) {
      case 'start':
        try { await Audio.fadeOutMusic?.(400); } catch {}
        Router.goto('game');
        break;
      case 'highscore':
        Router.goto('highscore');
        break;
      case 'options':
        Router.goto('options');
        break;
      case 'quit':
        window.location.href = 'https://www.tobytronic.de/';
        break;
    }
  }

  // ---------- Keyboard (Fallback, wenn kein zentrales Input aktiv) ----------
  function onKey(e) {
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        e.preventDefault(); setSel(sel - 1); break;
      case 'ArrowDown':
      case 'KeyS':
        e.preventDefault(); setSel(sel + 1); break;
      case 'Enter':
      case 'Space':
        e.preventDefault(); activate(ITEMS[sel].id); break;
      case 'Escape':
        e.preventDefault(); /* Im Menü: keine Aktion für Back */ break;
    }
  }

  // ---------- Gamepad Poll (Fallback mit Edge-Detection) ----------
  const gpPrev = { ok:false, back:false, up:false, down:false };
  let lastMoveAt = 0;

  function btnEdge(now, prev) { return now && !prev; }

  function pollGamepad(ts) {
    const gp = navigator.getGamepads ? navigator.getGamepads()[0] : null;
    if (gp && gp.connected) {
      const dead = 0.25;
      let yAxis = 0;
      if (gp.axes && gp.axes.length > 1) yAxis = gp.axes[1] || 0;

      // OK: Button 0 ODER 3
      const okNow   = anyBtn(gp, [0, 3]);
      // BACK: 1/2/8/9 → im Menü bewusst NO-OP
      const backNow = anyBtn(gp, [1, 2, 8, 9]);
      // D-Pad
      const upNow   = anyBtn(gp, [12]);
      const downNow = anyBtn(gp, [13]);

      const okEdge   = btnEdge(okNow, gpPrev.ok);
      const backEdge = btnEdge(backNow, gpPrev.back);
      const upEdge   = btnEdge(upNow, gpPrev.up);
      const downEdge = btnEdge(downNow, gpPrev.down);

      const now = ts || performance.now();

      // Navigation: D-Pad mit Edge, Stick mit Debounce
      if (upEdge || (yAxis < -dead && now - lastMoveAt > 140)) {
        setSel(sel - 1);
        lastMoveAt = now;
      } else if (downEdge || (yAxis > dead && now - lastMoveAt > 140)) {
        setSel(sel + 1);
        lastMoveAt = now;
      } else if (okEdge) {
        activate(ITEMS[sel].id);
        lastMoveAt = now;
      } else if (backEdge) {
        // Im Menü: keine Navigation nach „oben“ – bewusst ignorieren
        lastMoveAt = now;
      }

      // Save states
      gpPrev.ok = okNow;
      gpPrev.back = backNow;
      gpPrev.up = upNow;
      gpPrev.down = downNow;
    }
    rafId = requestAnimationFrame(pollGamepad);
  }

  // ---------- Public State ----------
  const Menu = {
    async show() {
      if (started) return;
      started = true;
      render();

      // Musik sicherstellen (Intro-Musik läuft i. d. R. schon)
      try {
        await Audio.init({ musicVolume: 0.8, sfxVolume: 1, pauseOnHidden: true });
        await Audio.playMusic(INTRO_MUSIC, { loop: true });
        // Neu: Options-Settings anwenden (Modul 9 / Storage)
        try {
          const muted = window.Storage ? Storage.getBool('audio:mute', false) : false;
          const vol   = window.Storage ? Storage.getNumber('audio:volume', 0.8) : 0.8;
          applyAudioMute(!!muted);
          if (!muted) applyAudioVolume(vol);
        } catch {}
      } catch (e) {
        log.warn('Menu: Musik nicht sofort gestartet (Gesture nötig?)', e);
      }

      // Neu: zentrales Input bevorzugen
      if (window.Input && Input.bind) {
        usingInput = true;
        try { Input.enableKeyboard(); } catch {}
        unsubs.push(Input.bind('moveUp',   { down: () => setSel(sel - 1) }));
        unsubs.push(Input.bind('moveDown', { down: () => setSel(sel + 1) }));
        unsubs.push(Input.bind('fire',     { down: () => activate(ITEMS[sel].id) }));
        // back im Menü absichtlich NO-OP
      } else {
        // Fallback: lokale Keyboard/Gamepad-Steuerung (Original)
        usingInput = false;
        keyHandler = onKey;
        window.addEventListener('keydown', keyHandler);
        gpPrev.ok = gpPrev.back = gpPrev.up = gpPrev.down = false;
        lastMoveAt = 0;
        rafId = requestAnimationFrame(pollGamepad);
      }

      log.info('Menu.show');
    },

    async hide() {
      // Neu: zentrale Input-Unsubs oder Fallback-Cleanup
      if (usingInput) {
        unsubs.splice(0).forEach(fn => { try { fn(); } catch {} });
        try { Input.disableKeyboard(); } catch {}
      } else {
        window.removeEventListener('keydown', keyHandler);
        keyHandler = null;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
      }

      // Click-Handler lösen
      for (const [el, ev, fn] of clickHandlers) {
        el.removeEventListener(ev, fn);
      }
      clickHandlers = [];

      // DOM abbauen
      if (node && node.parentNode) node.parentNode.removeChild(node);
      node = listEl = null;

      started = false;
      log.info('Menu.hide');
    }
  };

  Router.register('menu', Menu);
})();

