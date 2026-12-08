window.__ModuleLoader__.load({
  id: 'dsh-sidebar-pins',
  factory() {
    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.effect(() => {
          const endpoint = new URL('api/local-sidebar-pins', document.baseURI).href;
          const abort = new AbortController();
          const pending = new Map();
          let active = true;
          let ready = false;
          let applying = false;
          let writing = false;
          let desired = null;
          let source = null;
          let setter = null;
          let unsubscribe = () => {};
          let retry = null;
          let observed = [];
          const valid = value => Array.isArray(value)
            && value.length <= 256
            && value.every(id => typeof id === 'string' && id.length > 0 && id.length <= 160 && id !== 'plugins');
          const warn = error => {
            if (active && error?.name !== 'AbortError') console.warn('[侧栏固定状态保存]', error);
          };
          const schedule = task => {
            if (!active || retry !== null) return;
            retry = setTimeout(() => { retry = null; if (active) void task(); }, 2000);
          };
          async function request(options = {}) {
            const response = await fetch(endpoint, {
              credentials: 'same-origin', cache: 'no-store', signal: abort.signal,
              ...options,
            });
            if (!response.ok) throw new Error(`保存接口返回 ${response.status}`);
            const data = await response.json();
            if (!valid(data.unpinned) || typeof data.initialized !== 'boolean') throw new Error('保存数据格式不兼容');
            return data;
          }
          function restore() {
            if (!source || !setter || desired === null) return;
            applying = true;
            try {
              const current = source.getSnapshot();
              for (const id of new Set([...current, ...desired])) {
                const pinned = !desired.has(id);
                if (current.includes(id) === pinned) setter(id, pinned);
              }
              observed = [...source.getSnapshot()];
            } finally { applying = false; }
          }
          async function flush() {
            if (!active || !ready || writing || pending.size === 0) return;
            writing = true;
            const changes = [...pending].map(([id, pinned]) => ({ id, pinned }));
            pending.clear();
            let success = false;
            try {
              await request({ method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ changes }), keepalive: true });
              success = true;
            } catch (error) {
              for (const change of changes) if (!pending.has(change.id)) pending.set(change.id, change.pinned);
              warn(error);
              schedule(flush);
            } finally { writing = false; }
            if (success && active && pending.size) void flush();
          }
          function changed() {
            if (applying || !source) return;
            const next = source.getSnapshot();
            if (!valid(next)) { warn(new Error('侧栏固定列表格式不兼容')); return; }
            const before = new Set(observed);
            const after = new Set(next);
            for (const id of new Set([...before, ...after])) {
              if (before.has(id) !== after.has(id)) pending.set(id, !after.has(id));
            }
            observed = [...next];
            desired = after;
            void flush();
          }
          function bind() {
            try {
              const entries = ctx.slots.entriesOfSlot('sidebar');
              const entry = entries.find(item => typeof item.inject === 'function');
              const bridge = entry?.inject({}, {});
              const nextSource = bridge?.hooks?.entryPins;
              const nextSetter = bridge?.setPinned;
              if (!nextSource || typeof nextSource.getSnapshot !== 'function'
                || typeof nextSource.subscribe !== 'function' || typeof nextSetter !== 'function') {
                unsubscribe(); unsubscribe = () => {}; source = null; setter = null;
                if (entry) warn(new Error('当前 DSH 未提供兼容的侧栏接口'));
                return;
              }
              if (source === nextSource && setter === nextSetter) return;
              const current = nextSource.getSnapshot();
              if (!valid(current)) throw new Error('侧栏固定列表格式不兼容');
              unsubscribe();
              source = nextSource; setter = nextSetter; observed = [...current];
              if (desired === null) desired = new Set(current);
              restore();
              unsubscribe = source.subscribe(changed);
            } catch (error) { warn(error); }
          }
          async function initialize() {
            try {
              const saved = await request();
              if (!active) return;
              if (saved.initialized) {
                desired = new Set(saved.unpinned);
                for (const [id, pinned] of pending) pinned ? desired.delete(id) : desired.add(id);
              } else {
                for (const id of desired ?? []) if (!pending.has(id)) pending.set(id, false);
              }
              restore();
              ready = true;
              void flush();
            } catch (error) { warn(error); schedule(initialize); }
          }
          const stopSlots = ctx.slots.subscribe('sidebar', bind);
          bind();
          void initialize();
          return () => {
            active = false;
            abort.abort();
            if (retry !== null) clearTimeout(retry);
            unsubscribe();
            stopSlots();
          };
        }, 'local-sidebar-pins: restore and save');
      },
    };
  },
});
