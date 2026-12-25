type Child = Node | string | null | undefined | false;
type Tag<S extends string> = S extends `${infer T}.${string}` ? Tag<T> : S extends `${infer T}#${string}` ? Tag<T> : S; type El<S extends string> = Tag<S> extends keyof HTMLElementTagNameMap ? HTMLElementTagNameMap[Tag<S>] : HTMLElement;
/** Tiny DOM builder. `h('div.a.b#id', { onclick }, ...children)`; strings become text nodes, never markup. */
export function h<S extends string>(sel: S, attrs: Record<string, unknown> | null = null, ...kids: (Child | Child[])[]): El<S> {
  const [tag, ...rest] = sel.split(/(?=[.#])/), el = document.createElement(tag || 'div'); for (const r of rest) if (r[0] === '.') el.classList.add(r.slice(1)); else el.id = r.slice(1);
  for (const [k, v] of Object.entries(attrs ?? {})) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) (el as unknown as Record<string, unknown>)[k.toLowerCase()] = v; else if (k === 'value' || k === 'checked') (el as unknown as Record<string, unknown>)[k] = v; else el.setAttribute(k, v === true ? '' : String(v)); }
  for (const c of kids.flat()) if (c) el.append(c); return el as unknown as El<S>;
}
/** Writes only when the value changed, so per-frame HUD updates stay cheap. */
export function text(el: HTMLElement, v: string) { if (el.dataset.t !== v) { el.dataset.t = v; el.textContent = v; } }
export function cls(el: Element, c: string, on: boolean) { if (el.classList.contains(c) !== on) el.classList.toggle(c, on); }
export function css(el: HTMLElement, p: string, v: string) { const k = '_' + p; const e = el as unknown as Record<string, string>; if (e[k] !== v) { e[k] = v; el.style.setProperty(p, v); } }
export const mmss = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
