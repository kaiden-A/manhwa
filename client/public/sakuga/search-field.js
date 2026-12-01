// <sakuga-search>: the search field. A real labelled input in a dark pill.
// Enter or the button fires change{value}; the submit gets a "shun" slash across the field.
// Empty submit: a small puff and a shake, so the failure is felt as well as read.
(() => {
  const fx = window.SakugaFX;
  if (!fx) return;
  const { at, slash, puff, sfx, define } = fx;

  class SearchField extends fx.Base {
    static delegates = true;
    static css = `
      .wrap { display: flex; align-items: center; gap: 4px; height: 50px; width: 100%; padding: 0 4px 0 14px;
        border-radius: 2px; border: 2px solid var(--sk-line, #2a2436); background: var(--sk-bg, #121019); }
      .wrap:focus-within { border-color: var(--sk-acc); box-shadow: 3px 3px 0 color-mix(in srgb, var(--sk-acc) 35%, transparent); }
      svg { width: 16px; height: 16px; flex: none; fill: none; stroke: var(--sk-dim); stroke-width: 2.4; stroke-linecap: round; }
      input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: transparent; color: var(--sk-card); font: 500 13px/1 -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif; }
      input::placeholder { color: var(--sk-dim); }
      button { height: 38px; padding: 0 14px; border: 2px solid var(--sk-ink); border-radius: 2px; background: var(--sk-pri); color: var(--sk-pri-ink);
        font: 800 11px/1 -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif; text-transform: uppercase; letter-spacing: 0.06em; cursor: pointer;
        box-shadow: 2px 2px 0 var(--sk-ink); }
      button:hover { background: #ff6a4f; }
      button:disabled { opacity: 0.55; cursor: progress; }
    `;
    render() {
      return `<div class="wrap" role="search">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>
        <input type="search" enterkeyhint="search" autocomplete="off" spellcheck="false" />
        <button type="button">Search</button>
      </div>`;
    }
    setup() {
      const wrap = this.wrap = this.$(".wrap");
      const input = this.input = this.$("input");
      const b = this.button = this.$("button");
      input.placeholder = this.getAttribute("placeholder") || "Search a title";
      input.setAttribute("aria-label", input.placeholder);
      if (this.getAttribute("value")) input.value = this.getAttribute("value");
      const go = () => {
        const value = input.value.trim();
        if (!value) {
          wrap.classList.remove("shake");
          void wrap.offsetWidth;
          wrap.classList.add("shake");
          puff(at(wrap).x, at(wrap).y, { size: 8, n: 3, life: 0.4 });
          return;
        }
        const box = at(wrap);
        slash(box.x, box.y, { len: box.w * 0.8, ang: -0.08, thick: 10, life: 0.32 });
        if (!fx.calm) sfx("shun", box.x, box.y - 46, { size: 60, ...fx.hollow() });
        this.emit("change", { value });
      };
      b.addEventListener("click", go);
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          go();
        }
      });
    }
    attributeChangedCallback(name) {
      if (!this.input) return;
      if (name === "placeholder") {
        const text = this.getAttribute("placeholder") || "Search a title";
        this.input.placeholder = text;
        this.input.setAttribute("aria-label", text);
        return;
      }
      if (this.hasAttribute("busy")) {
        this.button.disabled = true;
        this.input.setAttribute("aria-busy", "true");
      } else {
        this.button.disabled = false;
        this.input.removeAttribute("aria-busy");
      }
    }
    static observedAttributes = ["busy", "placeholder"];
  }
  define("sakuga-search", SearchField);
})();
