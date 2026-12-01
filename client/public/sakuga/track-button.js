// <sakuga-track>: a plain button that reacts like an anime cut when you add a title.
// At rest: a real button with a label. On press: squash, then a burst behind it, ticks, a glint, and "don".
// It is a two-state control: attribute `tracked` mirrors aria-pressed; it never calls the API itself.
(() => {
  const fx = window.SakugaFX;
  if (!fx) return;
  const { Spring, at, squashy, burst, ticks, kira, puff, sfx, hollow, define } = fx;

  class TrackButton extends fx.Base {
    static delegates = true;
    static css = `
      .wrap { position: relative; z-index: 1; display: inline-block; }
      button {
        display: inline-flex; align-items: center; gap: 8px; height: 42px; padding: 0 16px;
        border: 2px solid var(--sk-ink); border-radius: 2px; background: var(--sk-pri);
        color: var(--sk-pri-ink); font: 800 12px/1 -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif;
        text-transform: uppercase; letter-spacing: 0.06em;
        cursor: pointer; box-shadow: 4px 4px 0 var(--sk-ink);
        transition: background 150ms ease, color 150ms ease, transform 120ms ease;
      }
      button:hover { background: #ff6a4f; }
      button:active { transform: translate(2px, 2px); box-shadow: 2px 2px 0 var(--sk-ink); }
      button:disabled { opacity: 0.55; cursor: progress; }
      svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
      .check { display: none; }
      button[aria-pressed="true"] { background: var(--sk-card); color: var(--sk-ink); }
      button[aria-pressed="true"] .check { display: inline; }
      button[aria-pressed="true"] .plus { display: none; }
    `;
    render() {
      return `<span class="wrap"><button type="button" aria-pressed="false">
        <svg class="plus" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
        <svg class="check" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5 9.5 18 20 6.5"/></svg>
        <span class="label">Track</span>
      </button></span>`;
    }
    setup() {
      const wrap = this.$(".wrap");
      const b = (this.b = this.$("button"));
      this.press = squashy(b, { low: 0.86, wide: 0.5 });
      this.heart = new Spring(1, 520, 11);
      this.back = this.backLayer();
      this.sync();
      b.addEventListener("click", () => {
        if (b.disabled) return;
        const next = b.getAttribute("aria-pressed") !== "true";
        b.setAttribute("aria-pressed", String(next));
        this.sync();
        const c = at(wrap);
        if (!next) {
          puff(c.x, c.y, { size: 9, n: 3, life: 0.4 });
        } else {
          this.heart.x = 0.35;
          burst(c.x, c.y, { r: 52, life: 0.38, layer: this.back });
          ticks(c.x, c.y, { dir: -Math.PI / 2, n: 7, r: 40, len: 18, fan: 0.6, life: 0.5 });
          kira(c.x + c.w / 2 - 6, c.y - c.h / 2 + 4, { r: 10, life: 0.55 });
          sfx("don", c.x, c.y - 74, { size: 110, ...hollow() });
        }
        this.emit("change", { tracked: next });
      });
    }
    sync() {
      const b = this.b;
      if (!b) return;
      const tracked = this.hasAttribute("tracked");
      b.setAttribute("aria-pressed", String(tracked));
      b.querySelector(".label").textContent = tracked ? "Tracked" : (this.getAttribute("label") || "Track");
      b.disabled = this.hasAttribute("disabled") || this.hasAttribute("busy");
    }
    attributeChangedCallback() {
      this.sync();
    }
    static observedAttributes = ["tracked", "label", "disabled", "busy"];
    frame(dt) {
      this.press.step(dt);
      this.b.style.setProperty("--s", Math.max(0, this.heart.step(dt)).toFixed(3));
    }
  }
  define("sakuga-track", TrackButton);
})();
