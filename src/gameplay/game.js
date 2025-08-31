;(() => {
  let node, rafId;
  let player, unsub = [];
  let x = 0, y = 0;
  let startTime = 0;
  let ended = false;

  const SPEED = 220; // px/s
  const MIN_W = 800; // Fallbacks wenn #app noch 0x0 misst
  const MIN_H = 600;

  function viewW() {
    return (node?.clientWidth || window.innerWidth || MIN_W);
  }
  function viewH() {
    return (node?.clientHeight || window.innerHeight || MIN_H);
  }

  function applyTransform() {
    if (player) player.style.transform = `translate(${Math.round(x-14)}px, ${Math.round(y-14)}px)`;
  }

  function clampToView() {
    const w = viewW(), h = viewH();
    x = Math.max(14, Math.min(w - 14, x));
    y = Math.max(14, Math.min(h - 14, y));
  }

  function triggerGameOver() {
    if (ended) return;
    ended = true;

    const elapsed = (performance.now() - startTime) / 1000;
    const score = Math.floor(elapsed * 10); // einfache Zeit-basierte Punkte

    try {
      Highscore.add(score, () => Router.goto('highscore'));
    } catch {
      Router.goto('menu');
    }
  }

  const Game = {
    async show() {
      // Root
      node = document.createElement('div');
      node.id = 'state-game';
      node.className = 'state';
      node.style.position = 'relative';
      node.style.overflow = 'hidden';
      node.style.inset = '0';
      node.style.width = '100%';
      node.style.height = '100%';
      node.innerHTML = '';
      document.getElementById('app').appendChild(node);

      // Menümusik sicher beenden
      try { Audio.stopMusic?.(); } catch {}

      // Spieler-Quadrat
      player = document.createElement('div');
      player.style.cssText = `
        position:absolute; width:28px; height:28px; border-radius:4px;
        background:#39f; box-shadow:0 0 8px rgba(0,0,0,.35); will-change:transform;
      `;
      node.appendChild(player);

      // Startposition Mitte (mit robustem Fallback)
      x = viewW() * 0.5;
      y = viewH() * 0.5;
      applyTransform();

      // Reset state
      startTime = performance.now();
      ended = false;

      // Input
      try { Input.enableKeyboard?.(); } catch {}
      // Fire = Farbe toggeln
      unsub.push(Input?.bind?.('fire', { down: () => {
        player.style.background =
          (player.style.background === 'rgb(51, 153, 255)' || player.style.background === '#39f') ? '#f93' : '#39f';
      }}) || (()=>{}));
      // Back = Game Over → Highscore
      unsub.push(Input?.bind?.('back', { down: () => triggerGameOver() }) || (()=>{}));

      // Resize-Clamp
      const onResize = () => { clampToView(); applyTransform(); };
      window.addEventListener('resize', onResize);
      unsub.push(() => window.removeEventListener('resize', onResize));

      // Loop
      let last = performance.now();
      const loop = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;

        try { Input?.tick?.(); } catch {}

        const v = (Input && Input.axis) ? Input.axis() : { x:0, y:0 };
        x += (v.x || 0) * SPEED * dt;
        y += (v.y || 0) * SPEED * dt;

        clampToView();
        applyTransform();

        if (!ended) rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);

      log.info?.('Game.show');
    },

    async hide() {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;

      unsub.splice(0).forEach(fn => { try { fn(); } catch {} });
      try { Input?.disableKeyboard?.(); } catch {}

      if (node && node.parentNode) node.parentNode.removeChild(node);
      node = null;
      player = null;

      log.info?.('Game.hide');
    }
  };

  Router.register('game', Game);
})();

