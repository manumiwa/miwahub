/* Liga o MiwaHub ao Supabase: login, itens e arquivos. O index.html usa window.miwaNuvem. */
(() => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const cfg = window.MIWA_CONFIG || {};
  const url = String(cfg.url || '').trim().replace(/\/+$/, ''), key = String(cfg.chave || '').trim();
  if (!url || !key || !window.supabase) return;

  const OWNER = 'miwahub_dona', STATE = 'miwahub_studio_v3', TABLE = 'miwahub_itens', BUCKET = 'miwahub';
  const sb = window.supabase.createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  let owner = read(OWNER);

  // O sw.js precisa do acesso atual para abrir os arquivos privados.
  async function shareAccess(session) {
    if (!session || !window.caches) return;
    const box = await caches.open('miwahub-acesso');
    await box.put('acesso', new Response(JSON.stringify({ url, key, token: session.access_token })));
  }

  const auth = {
    signedIn: !!owner,
    email: read('miwahub_email') || '',
    onSignedOut: null,
    async login(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) {
        if (error.code === 'invalid_credentials') return 'E-mail ou senha incorretos.';
        if (error.code === 'email_not_confirmed') return 'Este e-mail ainda não foi confirmado no Supabase.';
        if (!error.status) return 'Não consegui conectar. Confira a internet e o endereço no config.js.';
        if (error.status === 429) return 'Muitas tentativas. Espere um pouco e tente de novo.';
        return 'Não foi possível entrar: ' + error.message;
      }
      const id = data.user.id;
      try {
        if (owner && owner !== id) localStorage.removeItem(STATE);
        localStorage.setItem(OWNER, id);
        localStorage.setItem('miwahub_email', data.user.email || email);
      } catch (e) {}
      await shareAccess(data.session).catch(() => {});
      return '';
    },
    async logout() {
      await sb.auth.signOut({ scope: 'local' }).catch(() => {});
      try { localStorage.removeItem(OWNER); localStorage.removeItem('miwahub_email'); } catch (e) {}
      if (window.caches) await Promise.all(['miwahub-acesso', 'miwahub-arquivos'].map(n => caches.delete(n))).catch(() => {});
    }
  };
  sb.auth.onAuthStateChange((event, session) => {
    shareAccess(session).catch(() => {});
    if (event === 'SIGNED_OUT' && auth.signedIn) { auth.signedIn = false; if (auth.onSignedOut) auth.onSignedOut(); }
  });

  function problem(error, status) {
    const c = error.code || '';
    if (['42P01', 'PGRST205', '42501'].includes(c)) return { code: 'setup', message: 'O banco ainda não está pronto. Rode o banco.sql no Supabase e abra o site de novo.' };
    if (/^2[23]/.test(c) || status === 413) return { code: 'invalid_argument', message: error.message };
    return { code: 'unavailable', message: error.message };
  }

  function makeDb() {
    const rows = new Map();          // chave -> { at, data }
    let next = null, fail = null, busy = null, again = false, live = false, loaded = false, writes = 0;
    const emit = () => next && next({
      docs: [...rows].map(([id, r]) => ({ id, exists: true, data: () => r.data })),
      metadata: { fromCache: false, hasPendingWrites: false }
    });
    async function ask(q) {
      const { data, error, status } = await q;
      if (error) throw problem(error, status);
      return data;
    }
    async function load() {
      const { data } = await sb.auth.getSession();
      if (!data.session) throw { code: 'unavailable' };
      await shareAccess(data.session).catch(() => {});
      const before = writes, index = new Map();
      for (let from = 0; ; from += 1000) {
        const page = await ask(sb.from(TABLE).select('chave,atualizado_em').order('chave').range(from, from + 999));
        page.forEach(r => index.set(r.chave, r.atualizado_em));
        if (page.length < 1000) break;
      }
      const want = [...index].filter(([k, at]) => !rows.has(k) || rows.get(k).at !== at).map(([k]) => k), got = [];
      for (let i = 0; i < want.length; i += 40) got.push(...await ask(sb.from(TABLE).select('chave,dados,atualizado_em').in('chave', want.slice(i, i + 40))));
      if (writes !== before) { again = true; return; }   // gravou no meio da leitura: lê de novo
      let changed = !loaded;
      got.forEach(r => { rows.set(r.chave, { at: r.atualizado_em, data: r.dados }); changed = true; });
      [...rows.keys()].forEach(k => { if (!index.has(k)) { rows.delete(k); changed = true; } });
      loaded = true;
      if (changed) emit();
    }
    function refresh() {
      if (busy) { again = true; return busy; }
      busy = load().then(() => true, e => { if (e && e.code === 'setup' && fail) fail(e); return false; }).finally(() => {
        busy = null;
        if (again) { again = false; setTimeout(refresh, 300); }
      });
      return busy;
    }
    const write = async (k, q, data) => {
      writes++;
      try {
        const res = await ask(q);
        if (data) rows.set(k, { at: res[0].atualizado_em, data }); else rows.delete(k);
        emit();
      } finally { writes++; }
    };
    return {
      refresh,
      collection: () => ({
        doc: k => ({
          set: data => write(k, sb.from(TABLE).upsert({ dono: owner, chave: k, dados: data, atualizado_em: new Date().toISOString() }, { onConflict: 'dono,chave' }).select('atualizado_em'), data),
          delete: () => write(k, sb.from(TABLE).delete().eq('chave', k), null)
        }),
        onSnapshot(cb, err) {
          next = cb; fail = err;
          refresh();
          let wait = null;
          sb.channel('miwahub').on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, () => {
            clearTimeout(wait); wait = setTimeout(refresh, 250);
          }).subscribe(st => { live = st === 'SUBSCRIBED'; if (live) refresh(); });
          let tick = 0;
          setInterval(() => { tick++; if (!document.hidden && (!loaded || !live || tick % 6 === 0)) refresh(); }, 10000);
          document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
          window.addEventListener('online', refresh);
        }
      })
    };
  }

  const EXT = { 'image/jpeg': 'jpg', 'image/svg+xml': 'svg', 'video/quicktime': 'mov', 'text/plain': 'txt' };
  const assets = {
    async upload(blob) {
      const ext = EXT[blob.type] || (blob.type.split('/')[1] || 'bin').replace(/[^a-z0-9]/gi, '');
      const name = owner + '/' + generateId() + '.' + ext;
      const { error } = await sb.storage.from(BUCKET).upload(name, blob, { contentType: blob.type || 'application/octet-stream', cacheControl: '31536000' });
      if (error) {
        const st = Number(error.statusCode || error.status || 0);
        throw { code: !st || st >= 500 || st === 401 || st === 429 ? 'store_unavailable' : 'unsupported_type', message: error.message };
      }
      return { path: 'arquivo/' + name };
    }
  };
  function generateId() {
    return [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  const downloads = {
    async save({ filename, data }) {
      const file = new File([data], filename, { type: data.type });
      const phone = matchMedia('(pointer: coarse)').matches;
      if (phone && navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') throw e; }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file); a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
  };

  let db = null;
  window.miwaNuvem = {
    auth, maxMb: 50, anyVideo: true,
    refresh: async () => db ? db.refresh() : false,
    async use(name) {
      if (name === 'db') return db || (db = makeDb());
      return name === 'assets' ? assets : name === 'downloads' ? downloads : null;
    }
  };
})();
