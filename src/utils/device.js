;(() => {
  const Device = {
    hasTouch: () => ('ontouchstart' in window) || navigator.maxTouchPoints > 0,
    hasGamepad: () => 'getGamepads' in navigator,
    storageOK: () => {
      try {
        const k = '__tst__'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true;
      } catch { return false; }
    }
  };
  window.Device = Device;
})();

