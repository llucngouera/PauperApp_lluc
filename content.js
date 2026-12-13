// S'executa a endstep.cc. Quan surt la pantalla «Match Record» (final de l'enfrontament),
// baixa la repetició de l'enfrontament, en treu el GAME LOG de cada partida (el mateix text
// que «Game Log → Copy as text») i et pregunta si les vols desar.
(() => {
  if (window.__endstepPauper) return;
  window.__endstepPauper = true;

  const SPY = ["Balustrade Spy", "Undercity Informer", "Lotleth Giant", "Dread Return", "Wall of Roots", "Gatecreeper Vine"];
  const STORM = ["Reaping the Graves", "Street Wraith", "Drannith Healer", "Imposing Vantasaur", "Horror of the Broken Lands", "Cabal Ritual"];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- Log a partir de la repetició (mateix format que «Copy as text» d'Endstep) ----------
  const BL = String.raw`\{[^{}[\]=]*=\[[^\]]*\](?:\s*,\s*[^{}[\]=]*=\[[^\]]*\])*\}`;
  const XL = new RegExp(String.raw`\s*` + BL, "g");
  const clean = (m) => m && m.replace(/\[\[([^[\]]+)\]\]/g, "$1").replace(XL, "")
    .replace(/\s*\(\[[^\]]*\]\)\s*$/, "").replace(/\s*\[[^\]]*\]\s*$/, "").replace(/ \(\d+\)/g, "").trim();

  function gamesFromReplay(text) {
    const lines = text.split("\n");
    let header = {};
    try { header = JSON.parse(lines[0]); } catch {}
    const games = [];
    let cur = null;
    for (const ln of lines.slice(1)) {
      if (!ln) continue;
      let o;
      try { o = JSON.parse(ln); } catch { continue; }
      if (o.k === "chapter" && o.edge === "start") { cur = { n: o.game, ev: [], gameId: null, outcome: null }; games.push(cur); }
      else if (o.k === "chapter" && o.edge === "end" && cur) cur.outcome = o.outcome;
      else if (o.k === "event" && cur && o.event) {
        if (!cur.gameId) cur.gameId = o.event.gameId;
        if (o.event.gameId !== cur.gameId) continue;
        // Un cop acabat el joc, només «Game finished» surt al log; la resta és la preparació del següent.
        if (cur.outcome && o.event.message !== "Game finished") continue;
        cur.ev.push(o.event);
      }
    }
    const me = (header.players || []).find((p) => p.seat === header.seat);
    const opp = (header.players || []).find((p) => p.seat !== header.seat);
    return games.filter((g) => g.outcome).map((g) => {
      const seen = new Set();
      const ev = g.ev.filter((e) => !seen.has(e.sequenceNumber) && seen.add(e.sequenceNumber));
      const log = ev.filter((e) => e.message && e.type !== "TURN_PHASE" && e.type !== "CARD_TAPPED")
        .map((e) => `${e.turnNumber == null ? "" : `T${e.turnNumber} `}${e.phase ? `[${e.phase}] ` : ""}${clean(e.message || "")}`)
        .join("\n").replace(/\r\n?/g, "\n");
      const end = ev.find((e) => e.type === "GAME_OUTCOME");
      return { n: g.n, log, outcome: g.outcome, turns: end && end.turnNumber, me: me && me.name, opp: opp && opp.name };
    });
  }

  function deckOf(logs, me) {
    const mine = logs.join("\n").split("\n").filter((l) => me && (l.startsWith(me + " ") || l.startsWith(me + "'s "))).join("\n");
    const spy = SPY.some((c) => mine.includes(c)), storm = STORM.some((c) => mine.includes(c));
    return spy && !storm ? "Spy Combo" : storm && !spy ? "Cycle Storm" : spy ? "Spy Combo" : "";
  }

  // Resum d'un log sol (per al pla B, quan no hi ha repetició).
  function parseLog(log) {
    const L = log.split("\n").map((s) => s.trim());
    const players = [];
    let turns = 0, winner = null, m;
    for (const l of L) {
      if ((m = l.match(/^Game started\.\s*(.+?) goes first\.?$/)) && !players.includes(m[1])) players.push(m[1]);
      else if ((m = l.match(/^(.+?) kept \d+\.?$/)) && !players.includes(m[1])) players.push(m[1]);
      else if ((m = l.match(/^T(\d+) Turn \d+ \((.+)\)$/))) turns = Math.max(turns, +m[1]);
      else if ((m = l.match(/Winner:\s*(.+?)\.?$/))) winner = m[1].trim();
    }
    const me = players.find((p) => deckOf([log], p));
    const opp = players.find((p) => p !== me);
    return { n: 1, log, turns, me, opp, outcome: !me || !winner ? null : winner === me ? "win" : "loss" };
  }

  // ---------- Endstep ----------
  async function replayGames(matchId) {
    for (let i = 0; i < 10; i++) { // la repetició pot trigar uns segons a tancar-se
      const r = await fetch(`/api/me/replays?limit=1&match=${encodeURIComponent(matchId)}`, { credentials: "include" });
      if (r.ok) {
        const rep = ((await r.json()).replays || [])[0];
        if (rep && rep.complete) {
          const f = await fetch(`/api/replays/${rep.id}/file`, { credentials: "include" });
          if (!f.ok) throw new Error(`Endstep ha respost ${f.status} en baixar la repetició`);
          const text = await new Response(f.body.pipeThrough(new DecompressionStream("gzip"))).text();
          return gamesFromReplay(text);
        }
      }
      await wait(3000);
    }
    return null;
  }

  // Pla B: demanar a main.js el text de «Copy as text» del Game Log obert.
  function copyAsText() {
    return new Promise((resolve) => {
      const id = Math.random().toString(36).slice(2);
      const on = (e) => {
        if (e.source !== window || !e.data || e.data.__pauper !== "captured" || e.data.id !== id) return;
        window.removeEventListener("message", on);
        resolve(e.data.text || null);
      };
      window.addEventListener("message", on);
      window.postMessage({ __pauper: "capture", id }, location.origin);
      setTimeout(() => { window.removeEventListener("message", on); resolve(null); }, 3000);
    });
  }

  // ---------- Diàleg ----------
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const RES = { win: "Guanyada", loss: "Perduda", draw: "Taules" };

  function box() {
    let host = document.getElementById("endstep-pauper-host");
    if (!host) {
      host = document.createElement("div");
      host.id = "endstep-pauper-host";
      host.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647";
      const root = host.attachShadow({ mode: "open" });
      root.innerHTML = `<style>
        .c{font:14px/1.4 system-ui,sans-serif;background:#1d1f24;color:#f2f2f2;border:1px solid #3a3d45;border-radius:12px;
           padding:14px 16px;box-shadow:0 8px 28px rgba(0,0,0,.5);width:310px}
        .t{font-weight:600;margin-bottom:2px}.s{color:#b9bcc4;font-size:13px;margin-bottom:10px}
        label{display:flex;gap:8px;align-items:center;padding:3px 0;font-size:13.5px;cursor:pointer}
        .r{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}
        button{font:inherit;border:0;border-radius:8px;padding:7px 14px;cursor:pointer}
        .y{background:#c9a24a;color:#1a1612;font-weight:600}.n{background:#3a3d45;color:#ddd}button:disabled{opacity:.6;cursor:default}
        .l{font-size:13px;padding:2px 0}
      </style><div class="c"></div>`;
      document.documentElement.appendChild(host);
    }
    return host.shadowRoot.querySelector(".c");
  }
  const close = () => document.getElementById("endstep-pauper-host")?.remove();

  function ask(games, key) {
    const deck = deckOf(games.map((g) => g.log), games[0].me);
    const c = box();
    c.innerHTML = `<div class="t">Desar ${games.length > 1 ? "les partides" : "la partida"}?</div>
      <div class="s">${esc([deck, "vs " + (games[0].opp || "?")].filter(Boolean).join(" "))}</div>
      ${games.map((g, i) => `<label><input type="checkbox" data-i="${i}" checked>
        Joc ${g.n} · ${esc(RES[g.outcome] || "?")}${g.turns != null ? " · T" + g.turns : ""}</label>`).join("")}
      <div class="r"><button class="n">No</button><button class="y">Desar</button></div>`;
    c.querySelector(".n").onclick = async () => { await markHandled(key); close(); };
    c.querySelector(".y").onclick = async () => {
      const pick = [...c.querySelectorAll("input:checked")].map((x) => games[+x.dataset.i]);
      c.querySelectorAll("button,input").forEach((b) => (b.disabled = true));
      c.querySelector(".y").textContent = "Desant…";
      const out = [];
      let failed = false;
      for (const g of pick) {
        let r;
        try { r = await chrome.runtime.sendMessage({ type: "save", log: g.log }); }
        catch { r = { ok: false, error: "L'extensió s'ha actualitzat: recarrega la pàgina." }; }
        if (!r || !r.ok) { failed = true; out.push(`✗ Joc ${g.n}: ${(r && r.error) || "error"}`); }
        else out.push(r.saved ? `✓ Joc ${g.n} desat` : `· Joc ${g.n} ja estava desat`);
      }
      if (!failed) await markHandled(key);
      c.innerHTML = `<div class="t">${failed ? "Alguna partida no s'ha desat" : "Fet"}</div>${out.map((l) => `<div class="l">${esc(l)}</div>`).join("")}
        <div class="r"><button class="n">Tancar</button></div>`;
      c.querySelector(".n").onclick = close;
      if (!failed) setTimeout(close, 5000);
    };
  }

  function notice(title, sub) {
    const c = box();
    c.innerHTML = `<div class="t">${esc(title)}</div><div class="s">${esc(sub)}</div><div class="r"><button class="n">Tancar</button></div>`;
    c.querySelector(".n").onclick = close;
  }

  // ---------- Detecció del final ----------
  const handledList = async () => (await chrome.storage.local.get("handled")).handled || [];
  const markHandled = async (k) => {
    const l = (await handledList()).filter((x) => x !== k);
    l.push(k);
    await chrome.storage.local.set({ handled: l.slice(-500) });
  };

  let busyFor = null;
  async function check() {
    const m = location.pathname.match(/^\/game\/([0-9a-f-]{36})/i);
    if (!m || !document.getElementById("match-record-verdict")) return;
    const matchId = m[1], key = "match:" + matchId;
    if (busyFor === matchId || (await handledList()).includes(key)) return;
    busyFor = matchId;
    try {
      let games = await replayGames(matchId);
      if (!games || !games.length) {
        const t = await copyAsText();
        games = t && /Winner:/.test(t) ? [parseLog(t.replace(/\r\n?/g, "\n"))] : null;
      }
      if (games && games.length) ask(games, key);
      else notice("No trobo el log d'aquesta partida",
        "Endstep no n'ha desat la repetició (potser tens la quota plena). Copia'l a mà: Game Log → ⋯ → Copy as text.");
    } catch (e) {
      // busyFor es queda posat: no ho reintentem en bucle (recarregant la pàgina es torna a provar).
      notice("No he pogut llegir la partida", e.message);
    }
  }

  let timer = null;
  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(check, 800); })
    .observe(document.documentElement, { childList: true, subtree: true });
  check();
})();
