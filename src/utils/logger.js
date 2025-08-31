;(() => {
  const enabled = true; // bei Bedarf auf false
  const tag = (lvl) => `%c[Rebound:${lvl}]`;
  const sty = (c) => `color:${c};font-weight:600`;

  const logger = {
    debug: (...a) => enabled && console.debug(tag('DEBUG'), sty('#9aa0a6'), ...a),
    info:  (...a) => enabled && console.info (tag('INFO '), sty('#35c2ff'), ...a),
    warn:  (...a) => enabled && console.warn (tag('WARN '), sty('#ffb300'), ...a),
    error: (...a) => enabled && console.error(tag('ERROR'), sty('#ff5d5d'), ...a),
  };
  window.log = logger;
})();

