// Service worker: login a Supabase i desar partides a public.online_games.
const SB_URL = "https://kevnujyuriwiswotsdcx.supabase.co";
const SB_KEY = "sb_publishable_p468LeSDAQJZzNHghAQ0Kw_kt6yr5_f"; // clau pública (la mateixa que fa servir l'app)

const getAuth = async () => (await chrome.storage.local.get("auth")).auth || null;
const setAuth = (j, email) => chrome.storage.local.set({
  auth: {
    access: j.access_token,
    refresh: j.refresh_token,
    expires: Date.now() + (j.expires_in || 3600) * 1000,
    email: (j.user && j.user.email) || email,
  },
});

async function sbAuth(path, body) {
  const r = await fetch(`${SB_URL}/auth/v1/${path}`, {
    method: "POST",
    headers: { apikey: SB_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.msg || j.message || `Error ${r.status}`);
  return j;
}

async function token(force) {
  const a = await getAuth();
  if (!a) throw new Error("No has iniciat sessió a l'extensió: prem la icona de l'extensió i entra.");
  if (!force && a.expires - Date.now() > 60000) return a.access;
  try {
    const j = await sbAuth("token?grant_type=refresh_token", { refresh_token: a.refresh });
    await setAuth(j, a.email);
    return j.access_token;
  } catch (e) {
    await chrome.storage.local.remove("auth");
    throw new Error("La sessió ha caducat: torna a entrar des de la icona de l'extensió.");
  }
}

// Mateix efecte que «insert … on conflict (user_id, log_hash) do nothing returning id».
async function saveGame(log, retried) {
  const r = await fetch(`${SB_URL}/rest/v1/online_games?on_conflict=user_id,log_hash&select=id`, {
    method: "POST",
    headers: {
      apikey: SB_KEY,
      Authorization: "Bearer " + (await token(retried)),
      "Content-Type": "application/json",
      Prefer: "resolution=ignore-duplicates,return=representation",
    },
    body: JSON.stringify([{ log }]), // user_id = auth.uid() per defecte; log_hash es calcula sol
  });
  if (r.status === 401 && !retried) return saveGame(log, true);
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j && j.message) || `Error ${r.status}`);
  return { saved: Array.isArray(j) && j.length > 0 };
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    switch (msg && msg.type) {
      case "save": return saveGame(msg.log);
      case "login": {
        const j = await sbAuth("token?grant_type=password", { email: msg.email, password: msg.password });
        await setAuth(j, msg.email);
        return { email: j.user && j.user.email };
      }
      case "logout": {
        const a = await getAuth();
        if (a) fetch(`${SB_URL}/auth/v1/logout`, { method: "POST", headers: { apikey: SB_KEY, Authorization: "Bearer " + a.access } }).catch(() => {});
        await chrome.storage.local.remove("auth");
        return {};
      }
      default: throw new Error("Missatge desconegut");
    }
  })().then((r) => reply({ ok: true, ...r }), (e) => reply({ ok: false, error: e.message }));
  return true;
});
