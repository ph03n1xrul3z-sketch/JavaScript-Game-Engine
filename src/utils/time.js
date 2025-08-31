;(() => {
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const now = () => performance.now();
  window.Time = { clamp, now };
})();

