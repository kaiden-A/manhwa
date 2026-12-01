// <sakuga-status>: the reading-status picker. Six stamped tabs, a roving keyboard focus,
// and a highlight that slides on a spring with a "kachi" when the choice lands.
// Plain at rest. It emits change{status} and never saves by itself.
(() => {
  const fx = window.SakugaFX;
  if (!fx) return;
  const { Spring, at, squashy, ticks, sfx, define } = fx;

  const OPTIONS = [
    ["plan_to_read", "Plan"],
    ["reading", "Reading"],
    ["rereading", "Re-reading"],
    ["on_hold", "On hold"],
    ["completed", "Done"],
    ["dropped", "Dropped"],
  ];

  const SHORT = {
    plan_to_read: "Plan",
    reading: "Reading",
    rereading: "Reread",
    on_hold: "Hold",
    completed: "Done",
    dropped: "Dropped",
  };

  class StatusPicker extends fx.Base {
    static css = `
      .wrap { position: relative; display: inline-flex; padding: 3px; border-radius: 2px; background: var(--sk-track); border: 2px solid var(--sk-ink); max-width: 100%; overflow-x: auto; scrollbar-width: none; }
      .wrap::-webkit-scrollbar { display: none; }
      .pill { position: absolute; top: 3px; bottom: 3px; left: 3px; border-radius: 1px; background: var(--sk-card); box-shadow: 2px 2px 0 rgba(0,0,0,0.45); will-change: transform, width; }
      .row { position: relative; display: flex; gap: 0; }
      button {
        position: relative; height: 34px; padding: 0 11px; border: 0; border-radius: 1px; background: transparent;
        color: color-mix(in srgb, var(--sk-card) 58%, transparent);
        font: 700 11px/1 -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif;
        letter-spacing: 0.03em; text-transform: uppercase; cursor: pointer; white-space: nowrap; transition: color 160ms ease;
      }
      button[aria-pressed="true"] { color: var(--sk-ink); }
      button .short { display: none; }
      button:disabled { cursor: not-allowed; opacity: 0.55; }
      .wrap[aria-busy="true"] button[aria-pressed="true"]::after {
        content: ""; display: inline-block; width: 5px; height: 5px; margin-left: 6px;
        background: var(--sk-acc); animation: pulse 700ms ease-in-out infinite alternate;
      }
      @keyframes pulse { from { opacity: 0.25; } to { opacity: 1; } }
      @media (max-width: 420px) {
        button { padding: 0 8px; font-size: 10px; }
        button .full { display: none; }
        button .short { display: inline; }
        .wrap { max-width: 100%; }
      }
    `;
    render() {
      return `<div class="wrap" role="radiogroup" aria-label="Reading status">
        <span class="pill" aria-hidden="true"></span>
        <div class="row">${OPTIONS.map(
          ([value, label]) =>
            `<button type="button" role="radio" data-value="${value}" aria-checked="false" tabindex="-1"><span class="full">${label}</span><span class="short">${SHORT[value]}</span></button>`,
        ).join("")}</div>
      </div>`;
    }
    setup() {
      const wrap = (this.wrap = this.$(".wrap"));
      this.buttons = this.$$("button");
      this.pill = this.$(".pill");
      this.slide = new Spring(0, 380, 26);
      this.slide.to = 0;
      this.press = squashy(this.$(".row"), { low: 0.97, wide: 0.12 });
      this.offX = 3;
      this.buttons.forEach((b, i) => {
        b.addEventListener("click", () => this.choose(i, true));
        b.addEventListener("keydown", (event) => {
          const dir = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
          if (!dir) return;
          event.preventDefault();
          const next = (i + dir + this.buttons.length) % this.buttons.length;
          this.buttons[next].focus();
          this.choose(next, true);
        });
      });
      this.setValue(this.getAttribute("value") || "plan_to_read", false);
    }
    choose(index, animate) {
      if (this.hasAttribute("disabled") || this.hasAttribute("busy")) return;
      const b = this.buttons[index];
      this.setValue(b.dataset.value, true, index);
      const box = at(b);
      if (animate) {
        ticks(box.x, box.y, { dir: -Math.PI / 2, n: 3, r: 16, len: 9, fan: 0.5, life: 0.32 });
        if (!fx.calm) sfx("kachi", box.x, box.y - 40, { size: 64, ...fx.dotted() });
      }
      this.emit("change", { status: b.dataset.value });
    }
    setValue(value, animate, index) {
      this.buttons.forEach((b) => {
        const selected = b.dataset.value === value;
        b.setAttribute("aria-checked", String(selected));
        b.setAttribute("aria-pressed", String(selected));
        b.setAttribute("tabindex", selected ? "0" : "-1");
      });
      const i = index ?? Math.max(0, this.buttons.findIndex((b) => b.dataset.value === value));
      this.index = i;
      this.measure();
      if (animate) this.slide.to = this.pillX();
    }
    pillX() {
      const b = this.buttons[this.index];
      if (!b) return 0;
      return this.offX + b.offsetLeft;
    }
    measure() {
      const b = this.buttons[this.index];
      if (!b) return;
      this.pill.style.width = `${b.offsetWidth}px`;
    }
    attributeChangedCallback() {
      if (!this.buttons) return;
      const value = this.getAttribute("value");
      if (value) this.setValue(value, true);
      this.wrap?.setAttribute("aria-busy", String(this.hasAttribute("busy")));
      this.buttons.forEach((b) => (b.disabled = this.hasAttribute("disabled") || this.hasAttribute("busy")));
    }
    static observedAttributes = ["value", "busy", "disabled"];
    frame(dt) {
      this.press.step(dt);
      this.slide.step(dt);
      this.pill.style.transform = `translateX(${this.slide.x.toFixed(2)}px)`;
    }
  }
  define("sakuga-status", StatusPicker);
})();
