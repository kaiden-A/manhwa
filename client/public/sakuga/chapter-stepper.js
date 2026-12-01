// <sakuga-stepper>: the chapter stepper. Minus / number / plus as one springy control.
// Press: squash. Step up: a "shun" slash. Step down: a quiet puff. Hold: repeat faster.
// The number is the value. It emits change{value} and nothing else.
(() => {
  const fx = window.SakugaFX;
  if (!fx) return;
  const { Spring, at, squashy, slash, puff, sfx, define } = fx;

  class ChapterStepper extends fx.Base {
    static css = `
      .wrap { display: inline-flex; align-items: center; gap: 2px; padding: 3px; border-radius: 2px; background: var(--sk-card); color: var(--sk-ink); border: 2px solid var(--sk-ink); box-shadow: 3px 3px 0 var(--sk-ink); }
      button { display: grid; place-items: center; width: 34px; height: 34px; border: 0; border-radius: 0; background: transparent; cursor: pointer; color: inherit; }
      button:hover:not(:disabled) { background: rgba(11,10,18,0.1); }
      button:disabled { opacity: 0.35; cursor: not-allowed; }
      svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2.8; stroke-linecap: round; }
      .num { min-width: 78px; padding: 0 6px; text-align: center; font: 600 14px/1 var(--font-mono, "IBM Plex Mono", ui-monospace, monospace); font-variant-numeric: tabular-nums; }
      .prefix { margin-right: 3px; font-size: 9px; font-weight: 600; color: rgba(11,10,18,0.5); letter-spacing: 0.08em; }
    `;
    render() {
      return `<div class="wrap">
        <button type="button" data-step="-1" aria-label="Back one chapter"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg></button>
        <span class="num" aria-live="polite"><span class="prefix">CH</span><span class="value">0</span></span>
        <button type="button" data-step="1" aria-label="Forward one chapter"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>
      </div>`;
    }
    setup() {
      const wrap = this.wrap = this.$(".wrap");
      this.valueEl = this.$(".value");
      this.press = squashy(wrap, { low: 0.94, wide: 0.2 });
      this.buttons = this.$$("button");
      this.sync();
      for (const b of this.buttons) {
        const step = Number(b.dataset.step);
        b.addEventListener("click", () => this.step(step, b));
        let hold;
        b.addEventListener("pointerdown", () => {
          hold = setTimeout(() => {
            const tick = () => { if (!b.disabled) this.step(step, b, true); };
            hold = setInterval(tick, 140);
          }, 420);
        });
        for (const evt of ["pointerup", "pointerleave", "pointercancel"]) {
          b.addEventListener(evt, () => { clearTimeout(hold); clearInterval(hold); });
        }
      }
    }
    chapter() {
      return Math.max(0, Number(this.getAttribute("value")) || 0);
    }
    step(dir, button, fast) {
      if (this.hasAttribute("disabled") || this.hasAttribute("busy")) return;
      const total = Number(this.getAttribute("max"));
      let next = this.chapter() + dir;
      if (next < 0) next = 0;
      if (Number.isFinite(total) && total > 0 && next > total) next = total;
      if (next === this.chapter()) return;
      this.setValue(next);
      this.heart = this.heart || new Spring(1, 500, 12);
      this.heart.x = dir > 0 ? 0.45 : 0.8;
      const box = at(button);
      if (fx.calm) return;
      if (dir > 0) {
        slash(box.x, box.y, { len: 54, ang: -0.6, thick: 8, life: 0.3 });
        if (!fast) sfx("shun", box.x - 40, box.y - 34, { size: 56, ...fx.hollow() });
      } else {
        puff(box.x, box.y, { size: 7, n: 2, life: 0.32 });
      }
      this.emit("change", { value: next });
    }
    setValue(next) {
      this.lastEmitted = next;
      this.setAttribute("value", String(next));
      this.sync();
    }
    sync() {
      if (!this.valueEl) return;
      this.valueEl.textContent = String(this.chapter());
      const total = Number(this.getAttribute("max"));
      const [minus, plus] = this.buttons;
      minus.disabled = this.chapter() <= 0 || this.hasAttribute("disabled") || this.hasAttribute("busy");
      plus.disabled =
        (Number.isFinite(total) && total > 0 && this.chapter() >= total) ||
        this.hasAttribute("disabled") ||
        this.hasAttribute("busy");
      this.wrap.setAttribute("aria-busy", String(this.hasAttribute("busy")));
    }
    attributeChangedCallback(name) {
      if (name === "value" && this.lastEmitted !== undefined && Number(this.getAttribute("value")) === this.lastEmitted) return;
      this.sync();
    }
    static observedAttributes = ["value", "max", "busy", "disabled"];
    frame(dt) {
      this.press.step(dt);
      if (this.heart) {
        this.heart.step(dt);
        this.valueEl.style.transform = this.heart.x === 1 ? "" : `scale(${Math.max(0.85, this.heart.x).toFixed(3)})`;
      }
    }
  }
  define("sakuga-stepper", ChapterStepper);
})();
