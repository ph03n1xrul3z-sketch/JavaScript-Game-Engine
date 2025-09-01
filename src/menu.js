;(() => {
  // MENU: zentriertes Logo + hübsche Liste + KB/Gamepad/Touch + Fade beim Start
  let node, listEl, rafId;
  let keyHandler, clickHandlers = [];
  let started = false;

  const INTRO_MUSIC = 'assets/audio/intro.mp3';
  const MENU_LOGO   = 'assets/graphics/logo_rebound.png';

  const ITEMS = [
    { id: 'start',    label: 'Start Game' },
    { id: 'highscore',label: 'Highscore' },
    { id: 'options',  label: 'Options' },
    { id: 'quit',     label: 'Quit' }
  ];
  let sel = 0;

  // ---------- Styles ----------
  const styles = {
    root: `
      position:absolute; inset:0; display:grid; place-items:center; background:#000;
    `,
    panel: `
      position:relative; display:flex; flex-direction:column; align-items:center; gap:22px;
      padding:36px 40px; width:100%; height:100%;
      background: transparent;
      margin-top: 150px;
    `,
    logo: `
      width:min(520px, 70vw); max-width:520px; height:auto; display:block;
      filter: drop-shadow(0 6px 18px rgba(0,0,0,0.6));
      user-select:none; -webkit-user-drag:none;
    `,
    list: `
      display:flex; flex-direction:column; width:100%; gap:18px; margin:20px 0 0;
    `,
    item: (active) => `
      display:flex; align-items:center; justify-content:center;
      height:48px; cursor:pointer; user-select:none; position:relative;
      font: 700 16px/1 "PressStart2P-Regular","Press Start 2P",monospace;
      letter-spacing:.8px;
      color:${active ? '#ffffff' : '#a9b4c7'};
      text-shadow:${active ? '0 1px 0 rgba(0,0,0,.55), 0 0 10px rgba(53,194,255,.85), 0 0 20px rgba(53,194,255,.65)' : '0 1px 0 rgba(0,0,0,.45)'};
    `,
    screen: `
      position:relative; width:1024px; height:768px; overflow:hidden;
      background:#05070c; box-shadow: 0 0 0 1px rgba(255,255,255,.08) inset, 0 30px 80px rgba(0,0,0,.6);
      image-rendering:pixelated;
    `,
    bg: `
      position:absolute; inset:0; background:url('assets/graphics/menu.png') center/cover no-repeat; opacity:.12; pointer-events:none;
    `,
    scan: `
      position:absolute; inset:0; pointer-events:none;
      background:linear-gradient(rgba(0,0,0,0) 95%, rgba(0,0,0,.22) 100%);
      background-size:100% 3px; mix-blend-mode:multiply; opacity:.38;
    `,
    vignette: `
      position:absolute; inset:0; pointer-events:none;
      background:radial-gradient(120% 90% at 50% 50%, #0000 0%, #0000 60%, rgba(0,0,0,.55) 100%);
      mix-blend-mode:multiply;
    `,
    hint: `
      color:#c8d2e6; font: 12px/1.2 "PressStart2P-Regular","Press Start 2P",monospace;
      opacity:.9; text-align:center; margin-top:2px;
    `
  };

  // ---------- SFX (WebAudio) ----------
  let AC = null;
  function ensureAC(){
    if (!AC) { const Ctx = window.AudioContext || window.webkitAudioContext; try { AC = new Ctx(); } catch {} }
    if (AC && AC.state === 'suspended') AC.resume().catch(()=>{});
    return AC;
  }
  function sfxBlip(){
    const ac = ensureAC(); if (!ac) return;
    const t0 = ac.currentTime; const o = ac.createOscillator(); const g = ac.createGain();
    o.type='square'; o.frequency.setValueAtTime(1180, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.18, t0+0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0+0.06);
    o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0+0.08);
  }
  function sfxBlob(){
    const ac = ensureAC(); if (!ac) return;
    const t0 = ac.currentTime; const o = ac.createOscillator(); const g = ac.createGain();
    o.type='triangle'; o.frequency.setValueAtTime(420, t0);
    o.frequency.exponentialRampToValueAtTime(220, t0+0.12);
    g.gain.setValueAtTime(0.001, t0);
    g.gain.exponentialRampToValueAtTime(0.25, t0+0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t0+0.16);
    o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0+0.18);
  }

  // ---------- Navigation Functions ----------
  function moveUp() {
    console.log('Menu: moveUp called, current sel:', sel);
    setSel(sel - 1);
  }

  function moveDown() {
    console.log('Menu: moveDown called, current sel:', sel);
    setSel(sel + 1);
  }

  function activateCurrent() {
    console.log('Menu: activateCurrent called, sel:', sel, 'item:', ITEMS[sel]);
    activate(ITEMS[sel].id);
  }

  // ---------- Render ----------
  function render() {
    node = document.createElement('div');
    node.id = 'state-menu';
    node.className = 'state';
    node.style.cssText = styles.root;

    const screen = document.createElement('div');
    screen.style.cssText = styles.screen;
    const bg = document.createElement('div'); bg.style.cssText = styles.bg; screen.appendChild(bg);
    const panel = document.createElement('div');
    panel.style.cssText = styles.panel; screen.appendChild(panel);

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
      const onOver = () => {
        console.log('Menu: mouse over item', i);
        setSel(i);
      };
      const onClick = async () => {
        console.log('Menu: mouse click item', i, it.id);
        await activate(it.id);
      };
      btnEl.addEventListener('pointerenter', onOver);
      btnEl.addEventListener('click', onClick);
      clickHandlers.push({ el: btnEl, onOver, onClick });
    });

    // Hint
    const hint = document.createElement('div');
    hint.style.cssText = styles.hint;
    hint.textContent = '↑/↓ W/S = NAV, ENTER/SPACE/A = OK';
    panel.appendChild(hint);

    // CRT overlays
    const scan = document.createElement('div'); scan.style.cssText = styles.scan; screen.appendChild(scan);
    const vig  = document.createElement('div'); vig.style.cssText  = styles.vignette; screen.appendChild(vig);

    document.getElementById('app').appendChild(node);
    node.appendChild(screen);

    highlight();

    // Activate WebAudio on first gesture
    window.addEventListener('pointerdown', () => ensureAC(), { once:true });
    window.addEventListener('keydown',     () => ensureAC(), { once:true });
  }

  function setSel(i) {
    const newSel = (i + ITEMS.length) % ITEMS.length;
    console.log('Menu: setSel from', sel, 'to', newSel);
    sel = newSel; try { sfxBlip(); } catch {}
    highlight();
  }

  function highlight() {
    if (!listEl) return;
    const children = Array.from(listEl.children);
    children.forEach((el, i) => {
      el.style.cssText = styles.item(i === sel);
    });
  }

  async function activate(id) {
    try { sfxBlob(); } catch {}
    console.log('Menu: activating item with id:', id);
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

  // ---------- Input Update Loop ----------
  function inputLoop() {
    if (!started) return;
    
    // CRITICAL: Call Input.tick() to process gamepad edges
    if (window.Input && Input.tick) {
      Input.tick();
    }
    
    rafId = requestAnimationFrame(inputLoop);
  }

  // ---------- Fallback Keyboard Handler (if Input system fails) ----------
  function onKey(e) {
    console.log('Menu: fallback keydown event:', e.code);
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        e.preventDefault();
        moveUp();
        break;
      case 'ArrowDown':
      case 'KeyS':
        e.preventDefault();
        moveDown();
        break;
      case 'Enter':
      case 'Space':
      case 'KeyA':
        e.preventDefault();
        activateCurrent();
        break;
      case 'Escape':
        e.preventDefault();
        break;
    }
  }

  // ---------- Lifecycle ----------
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

  // --- Audio-Bridge ---
  function applyAudioVolume(vol) {
    try { if (Audio.setMasterVolume) return Audio.setMasterVolume(vol); } catch {}
  }

  const Menu = {
    async show() {
      if (started) return;
      started = true;

      render();

      // Musik sicherstellen (Intro-Loop)
      try {
        await Audio.init?.({ musicVolume: 0.8, sfxVolume: 1, pauseOnHidden: true });
        await Audio.playMusic?.(INTRO_MUSIC, { loop:true });
      } catch (e) {
        console.warn('Menu: Audio init/play failed', e);
      }

      // Input bevorzugt über globales Input-Modul
      if (window.Input && Input.bind && Input.enableKeyboard) {
        usingInput = true;
        try { Input.enableKeyboard(); } catch {}

        unsubs.push(Input.bind('moveUp',   { down: moveUp }));
        unsubs.push(Input.bind('moveDown', { down: moveDown }));
        unsubs.push(Input.bind('fire',     { down: activateCurrent }));

        // Start Gamepad poll (falls dein Input-Package Poll braucht)
        rafId = requestAnimationFrame(inputLoop);
      } else {
        // Fallback: Keyboard Listener
        keyHandler = onKey;
        document.addEventListener('keydown', keyHandler, true);
        window.addEventListener('keydown', keyHandler, true);
      }

      console.log('Menu: Show complete');
    },

    async hide() {
      if (!started) return;
      started = false;

      // Audio bleibt für Attract-Loop aktiv – kein FadeOut hier

      // Cleanup Input
      if (usingInput) {
        unsubs.splice(0).forEach(fn => { 
          try { fn(); } catch (e) { console.warn('Menu: Error unsubscribing input', e); } 
        });
        try { Input.disableKeyboard(); } catch {}
      } else {
        // Cleanup local input
        if (keyHandler) {
          document.removeEventListener('keydown', keyHandler, true);
          window.removeEventListener('keydown', keyHandler, true);
          keyHandler = null;
        }
      }

      // Cleanup click handlers
      clickHandlers.forEach(({ el, onOver, onClick }) => {
        try {
          el.removeEventListener('pointerenter', onOver);
          el.removeEventListener('click', onClick);
        } catch {}
      });
      clickHandlers = [];

      // Stop RAF
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }

      // Remove DOM
      if (node && node.parentNode) {
        node.parentNode.removeChild(node);
      }
      node = listEl = null;

      console.log('Menu: Hide complete');
    }
  };

  Router.register('menu', Menu);
})();

