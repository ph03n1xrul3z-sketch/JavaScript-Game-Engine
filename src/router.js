;(() => {
  const STATES = new Map(); // name -> { show(payload), hide() }
  const ORIGINS = new Map(); // name -> where it was registered
  let current = null;
  let appRoot = null;
  let isTransitioning = false;

  function ensureState(name) {
    if (!STATES.has(name)) {
      console.error('[Router] available states:', Array.from(STATES.keys()));
      throw new Error(`Router: unknown state "${name}"`);
    }
  }

  const Router = {
    register(name, api) {
      if (!api || typeof api.show !== 'function' || typeof api.hide !== 'function') {
        throw new Error(`Router.register("${name}"): state must expose show() & hide()`);
      }
      if (STATES.has(name)) {
        console.warn('[Router] State re-registered:', name, 'previous from', ORIGINS.get(name));
      }
      STATES.set(name, api);
      try {
        const origin = (new Error()).stack.split('\n')[2]?.trim() || '(unknown)';
        ORIGINS.set(name, origin);
      } catch {
        ORIGINS.set(name, '(unknown)');
      }
      log.info('Router.register', name);
    },

    init({ appRoot: root }) {
      if (!root) throw new Error('Router.init: missing appRoot');
      appRoot = root;
      log.info('Router.init', appRoot);
    },

    getState() { return current; },

    async goto(name, payload) {
      ensureState(name);
      if (isTransitioning) {
        log.warn('Router.goto ignored (transition in progress):', name);
        return;
      }
      if (current === name) {
        log.debug('Router.goto noop (already in state):', name);
        return;
      }
      isTransitioning = true;
      try {
        // exit previous
        if (current) {
          log.info('Router.exit', current);
          await STATES.get(current).hide();
          // Cleanup: remove any leftover state containers (defensiv)
          const el = document.getElementById(`state-${current}`);
          if (el && el.parentNode === appRoot) appRoot.removeChild(el);
        }
        // enter next
        log.info('Router.enter', name);
        await STATES.get(name).show(payload);
        current = name;
      } catch (err) {
        log.error('Router.goto error', err);
        throw err;
      } finally {
        isTransitioning = false;
      }
    },

    // Dev helper: Liste der registrierten States
    debugStates() {
      return Array.from(STATES.keys());
    }
  };

  window.Router = Router;
})();

