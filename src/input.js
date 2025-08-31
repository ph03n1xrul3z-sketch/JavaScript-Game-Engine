;(() => {
  // Zentrales Input: Action-Map, Gamepad-Edge-Detection, Keyboard, einfache Touch-Stubs
  const DEADZONE = 0.25;

  // --- Keyboard tracking ---
  const heldKeys = new Set();
  const keyEdgeDown = new Set();
  const keyEdgeUp = new Set();
  let kbdOn = false;

  function onKeyDown(e) {
    if (!heldKeys.has(e.code)) keyEdgeDown.add(e.code);
    heldKeys.add(e.code);
  }
  function onKeyUp(e) {
    heldKeys.delete(e.code);
    keyEdgeUp.add(e.code);
  }

  // --- Gamepad tracking (erstes Pad) ---
  let gpPrev = [];
  const gpEdgeDown = new Set();
  const gpEdgeUp = new Set();

  function pollGamepadEdges() {
    gpEdgeDown.clear();
    gpEdgeUp.clear();
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    if (!pads.length) { gpPrev = []; return; }
    const gp = pads[0];

    const now = gp.buttons.map(b => !!(b && b.pressed));
    // Achsen als virtuelle Buttons
    gp.axes.forEach((v, i) => {
      if (Math.abs(v) < DEADZONE) return;
      const neg = 100 + i*2, pos = 101 + i*2;
      if (v < 0) now[neg] = true; else now[pos] = true;
    });

    const L = Math.max(now.length, gpPrev.length);
    for (let i = 0; i < L; i++) {
      const was = !!gpPrev[i], is = !!now[i];
      if (!was && is) gpEdgeDown.add(i);
      if (was && !is) gpEdgeUp.add(i);
    }
    gpPrev = now;
  }

  // --- Achsenaggregat (Keyboard + Gamepad) ---
  function axis() {
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    let x = 0, y = 0;

    if (heldKeys.has('ArrowLeft') || heldKeys.has('KeyA')) x -= 1;
    if (heldKeys.has('ArrowRight')|| heldKeys.has('KeyD')) x += 1;
    if (heldKeys.has('ArrowUp')   || heldKeys.has('KeyW')) y -= 1;
    if (heldKeys.has('ArrowDown') || heldKeys.has('KeyS')) y += 1;

    if (pads.length) {
      const gp = pads[0];
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      const dx = Math.abs(ax) < DEADZONE ? 0 : ax;
      const dy = Math.abs(ay) < DEADZONE ? 0 : ay;
      // Analog vor digital: wenn Stick ≠ 0, dann überschreibt er Keyboard
      x = dx || x;
      y = dy || y;
      // D-Pad überschreibt final:
      if (gp.buttons[14]?.pressed) x = -1;
      if (gp.buttons[15]?.pressed) x =  1;
      if (gp.buttons[12]?.pressed) y = -1;
      if (gp.buttons[13]?.pressed) y =  1;
    }

    // optional normalisieren bei diagonalen Bewegungen:
    if (x && y) { const n = Math.SQRT1_2; x *= n; y *= n; }
    return { x, y };
  }

  // --- Action-Map ---
  const PAD = { A:0, B:1, X:2, Y:3, LB:4, RB:5, BACK:8, START:9, AX_L:100, AX_R:101, AX_U:102, AX_D:103 };

  const ACTIONS = {
    moveLeft:  { keys: ['ArrowLeft','KeyA'], pads: [PAD.AX_L,14] },
    moveRight: { keys: ['ArrowRight','KeyD'],pads: [PAD.AX_R,15] },
    moveUp:    { keys: ['ArrowUp','KeyW'],   pads: [PAD.AX_U,12] },
    moveDown:  { keys: ['ArrowDown','KeyS'], pads: [PAD.AX_D,13] },
    fire:      { keys: ['Space','Enter'],    pads: [PAD.A] },
    back:      { keys: ['Escape','Backspace'], pads: [PAD.B, PAD.BACK] }
  };

  const handlers = new Map(); // action -> {down:Set<fn>, up:Set<fn>}

  function bind(action, { down, up } = {}) {
    if (!handlers.has(action)) handlers.set(action, { down: new Set(), up: new Set() });
    const h = handlers.get(action);
    if (down) h.down.add(down);
    if (up)   h.up.add(up);
    return () => { if (down) h.down.delete(down); if (up) h.up.delete(up); };
  }

  function _edgeKey(action, kind) {
    const set = kind === 'down' ? keyEdgeDown : keyEdgeUp;
    const def = ACTIONS[action]; if (!def) return false;
    return def.keys?.some(k => set.has(k));
  }

  function _edgePad(action, kind) {
    const set = kind === 'down' ? gpEdgeDown : gpEdgeUp;
    const def = ACTIONS[action]; if (!def) return false;
    return def.pads?.some(p => set.has(p));
  }

  // pro Frame aufrufen
  function tick() {
    pollGamepadEdges();

    for (const action of Object.keys(ACTIONS)) {
      const fireDown = _edgeKey(action, 'down') || _edgePad(action, 'down');
      const fireUp   = _edgeKey(action, 'up')   || _edgePad(action, 'up');
      const h = handlers.get(action);
      if (h) {
        if (fireDown) h.down.forEach(fn => { try { fn(); } catch {} });
        if (fireUp)   h.up.forEach(fn   => { try { fn(); } catch {} });
      }
    }

    // Keyboard-Edges leeren
    keyEdgeDown.clear();
    keyEdgeUp.clear();
  }

  // --- Keyboard on/off ---
  function enableKeyboard() {
    if (kbdOn) return;
    kbdOn = true;
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
  }
  function disableKeyboard() {
    if (!kbdOn) return;
    kbdOn = false;
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    heldKeys.clear();
    keyEdgeDown.clear();
    keyEdgeUp.clear();
  }

  // --- Simple Touch Stubs (zum Ausbauen) ---
  let touchActive = false, touchX = 0, touchY = 0;
  function bindTouch(el = document) {
    el.addEventListener('pointerdown', e => { touchActive = true; touchX = e.clientX; touchY = e.clientY; });
    el.addEventListener('pointermove', e => { if (touchActive) { touchX = e.clientX; touchY = e.clientY; } });
    el.addEventListener('pointerup',   () => { touchActive = false; });
  }
  function getTouchState() { return { active: touchActive, x: touchX, y: touchY }; }

  // --- Public API ---
  window.Input = {
    enableKeyboard,
    disableKeyboard,
    bind,
    tick,
    axis,
    bindTouch,
    getTouchState,
    PAD,
    ACTIONS
  };
})();

