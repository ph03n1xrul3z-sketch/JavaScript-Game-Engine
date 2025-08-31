;(() => {
  // Minimaler, robuster Storage-Wrapper mit Namespace
  const NS = 'rebound:';
  const key = (name) => NS + name;

  function getItem(name, fallback = null) {
    try {
      const v = localStorage.getItem(key(name));
      return v === null ? fallback : v;
    } catch { return fallback; }
  }

  function setItem(name, value) {
    try { localStorage.setItem(key(name), String(value)); return true; }
    catch { return false; }
  }

  function remove(name) {
    try { localStorage.removeItem(key(name)); return true; }
    catch { return false; }
  }

  function has(name) {
    try { return localStorage.getItem(key(name)) !== null; }
    catch { return false; }
  }

  function getJSON(name, fallback = null) {
    try {
      const raw = localStorage.getItem(key(name));
      return raw === null ? fallback : JSON.parse(raw);
    } catch { return fallback; }
  }

  function setJSON(name, obj) {
    try { localStorage.setItem(key(name), JSON.stringify(obj)); return true; }
    catch { return false; }
  }

  function getNumber(name, fallback = 0) {
    const v = getItem(name, null);
    if (v === null) return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function setNumber(name, n) {
    return setItem(name, String(n));
  }

  function getBool(name, fallback = false) {
    const v = getItem(name, null);
    if (v === null) return fallback;
    return v === 'true' || v === '1' || v === 'yes' || v === 'on';
  }

  function setBool(name, b) {
    return setItem(name, b ? 'true' : 'false');
  }

  function keys(prefix = '') {
    try {
      const out = [];
      for (let i = 0; i < localStorage.length; i++) {
        const full = localStorage.key(i);
        if (full && full.startsWith(NS + prefix)) {
          out.push(full.slice(NS.length));
        }
      }
      return out;
    } catch { return []; }
  }

  function reset(prefix = '') {
    const list = keys(prefix);
    list.forEach(n => { try { localStorage.removeItem(key(n)); } catch {} });
    return list.length;
  }

  // Public API
  window.Storage = {
    NS, key,
    getItem, setItem, remove, has,
    getJSON, setJSON,
    getNumber, setNumber,
    getBool, setBool,
    keys, reset
  };
})();

