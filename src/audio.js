;(() => {
  /**
   * Audio-Layer (musik + sfx) – policy-sicher
   * - Erst nach User-Geste (vom Preloader) aktiv
   * - Musik & SFX getrennte Gains
   * - Sanftes Fade-Out für Musik
   * - Optionale Visibility-Pause
   *
   * API:
   *   Audio.init({ musicVolume=0.8, sfxVolume=1, pauseOnHidden=true })
   *   Audio.playMusic(src, { loop:true })
   *   Audio.stopMusic()
   *   Audio.fadeOutMusic(ms=400)
   *   Audio.playSfx(src)
   *   Audio.muteAll(bool)
   *   Audio.setVolumes({ music, sfx })
   */

  let ctx = null;
  let masterGain = null;
  let musicGain = null;
  let sfxGain = null;

  let currentMusic = null;     // { source, buffer, loop, src }
  let isMuted = false;
  let cfg = { musicVolume: 0.8, sfxVolume: 1.0, pauseOnHidden: true };

  // Sichtbarkeit (optional)
  function onVisibility() {
    if (!cfg.pauseOnHidden || !ctx) return;
    if (document.hidden) {
      try { ctx.suspend(); } catch {}
    } else {
      // nur resumenten, wenn Gesture erfolgt ist (Preloader hat das getriggert)
      try { ctx.resume(); } catch {}
    }
  }

  async function ensureContext() {
    if (ctx) return ctx;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    // Exponieren (Preloader nutzt das, um ggf. zu resume'n)
    window.__AUDIO_CTX__ = ctx;

    masterGain = ctx.createGain();
    musicGain  = ctx.createGain();
    sfxGain    = ctx.createGain();

    masterGain.connect(ctx.destination);
    musicGain.connect(masterGain);
    sfxGain.connect(masterGain);

    // Start-Volumes
    masterGain.gain.value = isMuted ? 0 : 1;
    musicGain.gain.value  = cfg.musicVolume;
    sfxGain.gain.value    = cfg.sfxVolume;

    // Visibility
    document.addEventListener('visibilitychange', onVisibility);

    // Falls Preloader-Geste schon erfolgt ist, sofort resume versuchen
    try { await ctx.resume(); } catch {}

    return ctx;
  }

  async function fetchArrayBuffer(src) {
    const res = await fetch(src);
    if (!res.ok) throw new Error(`Audio fetch failed: ${src}`);
    return await res.arrayBuffer();
  }

  async function decode(src) {
    const audioCtx = await ensureContext();
    const ab = await fetchArrayBuffer(src);
    return new Promise((resolve, reject) => {
      audioCtx.decodeAudioData(
        ab,
        (buf) => resolve(buf),
        (e) => reject(e || new Error('decodeAudioData failed'))
      );
    });
  }

  function stopNode(node) {
    if (!node) return;
    try { node.stop(0); } catch {}
  }

  async function playBufferOnGain(buffer, destGain, loop=false) {
    const audioCtx = await ensureContext();
    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    src.loop = !!loop;
    src.connect(destGain);
    try { await audioCtx.resume(); } catch {}
    src.start(0);
    return src;
  }

  async function playMusic(src, opts={ loop:true }) {
    // Wenn gleiche Musik bereits läuft, nichts tun
    if (currentMusic && currentMusic.src === src) return;

    // Alte Musik beenden
    if (currentMusic) {
      stopNode(currentMusic.source);
      currentMusic = null;
    }
    const buffer = await decode(src);
    const source = await playBufferOnGain(buffer, musicGain, !!opts.loop);
    currentMusic = { source, buffer, loop: !!opts.loop, src };
  }

  function stopMusic() {
    if (!currentMusic) return;
    stopNode(currentMusic.source);
    currentMusic = null;
  }

  async function fadeOutMusic(ms=400) {
    if (!musicGain) return stopMusic();
    const g = musicGain.gain;
    const audioCtx = await ensureContext();
    const now = audioCtx.currentTime;
    const start = g.value;
    // lineares Fade
    g.cancelScheduledValues(now);
    g.setValueAtTime(start, now);
    g.linearRampToValueAtTime(0.0001, now + Math.max(0.01, ms/1000));
    // nach Fade stoppen & Volume wiederherstellen
    return new Promise((resolve) => {
      setTimeout(() => {
        stopMusic();
        g.value = cfg.musicVolume;
        resolve();
      }, ms + 30);
    });
  }

  async function playSfx(src) {
    const buffer = await decode(src);
    const node = await playBufferOnGain(buffer, sfxGain, false);
    // Fire & forget, keine Referenz nötig
    node.onended = () => { try { node.disconnect(); } catch {} };
  }

  function muteAll(flag) {
    isMuted = !!flag;
    if (!masterGain) return;
    masterGain.gain.value = isMuted ? 0 : 1;
  }

  function setVolumes({ music, sfx }) {
    if (typeof music === 'number' && musicGain) {
      cfg.musicVolume = Math.max(0, Math.min(1, music));
      musicGain.gain.value = cfg.musicVolume;
    }
    if (typeof sfx === 'number' && sfxGain) {
      cfg.sfxVolume = Math.max(0, Math.min(1, sfx));
      sfxGain.gain.value = cfg.sfxVolume;
    }
  }

  const AudioAPI = {
    init(options={}) {
      cfg = { ...cfg, ...options };
      // Context erst bei Bedarf anlegen → hier optional primen
      return ensureContext();
    },
    playMusic,
    stopMusic,
    fadeOutMusic,
    playSfx,
    muteAll,
    setVolumes
  };

  window.Audio = AudioAPI;
})();

