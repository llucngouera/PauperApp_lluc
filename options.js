const $ = (id) => document.getElementById(id);
const send = (msg) => chrome.runtime.sendMessage(msg);
const say = (text, cls) => { $("m1").textContent = text; $("m1").className = "msg " + (cls || ""); };

async function refresh() {
  const { auth } = await chrome.storage.local.get("auth");
  $("in").hidden = !auth;
  $("login").hidden = !!auth;
  if (auth) $("who").textContent = auth.email || "";
}

$("login").onsubmit = async (e) => {
  e.preventDefault();
  say("Connectant…");
  const r = await send({ type: "login", email: $("email").value.trim(), password: $("pass").value });
  $("pass").value = "";
  if (r.ok) { say("Connectat ✓", "ok"); refresh(); }
  else say(/invalid/i.test(r.error) ? "Correu o contrasenya incorrectes." : r.error, "err");
};

$("logout").onclick = async () => { await send({ type: "logout" }); say(""); refresh(); };

refresh();
