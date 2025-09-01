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

  // --- Input handling ---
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
      const onOver = () => {
        console.log('Menu: mouse over item', i);
        setSel(i);
      };
      const onClick = () => {
        console.log('Menu: mouse click item', i);
        activate(it.id);
      };
      btnEl.addEventListener('pointerenter', onOver);
      btnEl.addEventListener('click', onClick);
      clickHandlers.push([btnEl, 'pointerenter', onOver], [btnEl, 'click', onClick]);
    });

    // Hint
    const hint = document.createElement('div');
    hint.style.cssText = styles.hint;
    hint.innerHTML = '↑/↓ oder W/S &nbsp;•&nbsp; A/Enter/Space = OK &nbsp;•&nbsp; Touch: Tippen';
    panel.appendChild(hint);

    document.getElementById('app').appendChild(node);
    node.appendChild(panel);
    highlight();
  }

  function setSel(i) {
    const newSel = (i + ITEMS.length) % ITEMS.length;
    console.log('Menu: setSel from', sel, 'to', newSel);
    sel = newSel;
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
    if (!started) return;
    
    console.log('Menu: fallback keydown event:', e.code);
    
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        e.preventDefault();
        e.stopPropagation();
        moveUp();
        break;
      case 'ArrowDown':
      case 'KeyS':
        e.preventDefault();
        e.stopPropagation();
        moveDown();
        break;
      case 'Enter':
      case 'Space':
        e.preventDefault();
        e.stopPropagation();
        activateCurrent();
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        break;
    }
  }

  // ---------- Public State ----------
  const Menu = {
    async show() {
      if (started) return;
      started = true;
      
      console.log('Menu: Starting menu system');
      render();

      // Audio setup
      try {
        await Audio.init({ musicVolume: 0.8, sfxVolume: 1, pauseOnHidden: true });
        await Audio.playMusic(INTRO_MUSIC, { loop: true });
        try {
          const muted = window.Storage ? Storage.getBool('audio:mute', false) : false;
          const vol   = window.Storage ? Storage.getNumber('audio:volume', 0.8) : 0.8;
          applyAudioMute(!!muted);
          if (!muted) applyAudioVolume(vol);
        } catch {}
      } catch (e) {
        console.warn('Menu: Audio setup failed', e);
      }

      // Try to use centralized Input system
      if (window.Input && Input.bind && Input.enableKeyboard) {
        try {
          usingInput = true;
          console.log('Menu: Using centralized Input system');
          
          Input.enableKeyboard();
          
          // Bind actions to the centralized input system
          unsubs.push(Input.bind('moveUp',   { down: moveUp }));
          unsubs.push(Input.bind('moveDown', { down: moveDown }));
          unsubs.push(Input.bind('fire',     { down: activateCurrent }));
          // back is intentionally ignored in menu
          
          // CRITICAL: Start the input update loop to call Input.tick()
          rafId = requestAnimationFrame(inputLoop);
          
          console.log('Menu: Centralized input system setup complete');
        } catch (e) {
          console.warn('Menu: Centralized input failed, falling back to local input', e);
          usingInput = false;
        }
      }
      
      // Fallback to local input if centralized system not available
      if (!usingInput) {
        console.log('Menu: Using fallback local input');
        keyHandler = onKey;
        document.addEventListener('keydown', keyHandler, true);
        window.addEventListener('keydown', keyHandler, true);
      }

      console.log('Menu: Setup complete, input method:', usingInput ? 'centralized' : 'local');
    },

    async hide() {
      console.log('Menu: Hiding menu');
      started = false;
      
      // Stop input update loop
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      
      // Cleanup centralized input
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
      for (const [el, ev, fn] of clickHandlers) {
        try {
          el.removeEventListener(ev, fn);
        } catch {}
      }
      clickHandlers = [];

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