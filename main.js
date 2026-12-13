// S'executa dins la pàgina d'Endstep (món MAIN). Quan content.js ho demana, fa el mateix que
// «Game Log → ⋯ → Copy as text», però captura el text en lloc de posar-lo al porta-retalls.
(() => {
  if (window.__endstepPauperMain) return;
  window.__endstepPauperMain = true;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function moreButton() {
    const all = [...document.querySelectorAll('button[aria-label="More actions"][aria-haspopup="menu"]')];
    // El del Game Log és el que comparteix capçalera amb el títol «Game Log».
    return all.find((b) => {
      for (let el = b.parentElement, i = 0; el && i < 6; el = el.parentElement, i++) if (el.querySelector(".gl-title")) return true;
      return false;
    }) || null;
  }

  async function capture() {
    const btn = moreButton();
    if (!btn) return { error: "nolog" };
    const clip = navigator.clipboard;
    const origWrite = clip && clip.writeText;
    const origPrompt = window.prompt;
    let got = null;
    try {
      if (clip) clip.writeText = async (t) => { got = String(t); };
      window.prompt = (msg, t) => { got = String(t); return null; };
      if (btn.getAttribute("aria-expanded") !== "true") btn.click();
      let item = null;
      for (let i = 0; i < 20 && !item; i++) {
        await wait(25);
        item = [...btn.parentElement.querySelectorAll('[role="menuitem"]')].find((b) => b.textContent.trim() === "Copy as text");
      }
      if (!item) return { error: "nomenu" };
      item.click();
      for (let i = 0; i < 20 && got == null; i++) await wait(25);
    } finally {
      if (clip) { if (origWrite) delete clip.writeText; if (clip.writeText !== origWrite) clip.writeText = origWrite; }
      window.prompt = origPrompt;
    }
    return got ? { text: got } : { error: "empty" };
  }

  window.addEventListener("message", async (e) => {
    if (e.source !== window || !e.data || e.data.__pauper !== "capture") return;
    let r;
    try { r = await capture(); } catch (err) { r = { error: String(err && err.message || err) }; }
    window.postMessage({ __pauper: "captured", id: e.data.id, ...r }, location.origin);
  });
})();
