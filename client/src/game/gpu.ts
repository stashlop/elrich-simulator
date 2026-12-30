/** Which graphics card draws the game. `none`: the processor does it all, very slowly. `light`: the one built into the processor. `strong`: a card of its own. `unknown`: the browser keeps it to itself. */
export type Power = 'none' | 'light' | 'strong' | 'unknown';
export interface Gpu { name: string; power: Power }

/** Reads a card's plain name and strength out of what browsers report, such as "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU (0x00002520) Direct3D11 vs_5_0 ps_5_0, D3D11)". */
export function readGpu(raw: string): Gpu {
  const whole = raw.trim().replace(/, or similar$/, ''), inner = /^ANGLE \((.*)\)$/.exec(whole)?.[1] ?? whole, parts = inner.split(/,\s*/);
  const name = (parts.length > 1 ? parts[1] : parts[0]).replace(/^ANGLE Metal Renderer:\s*/, '').replace(/\s*\(0x[0-9a-f]+\)/gi, '').replace(/\s*(Direct3D|D3D|OpenGL|Vulkan|vs_\d|\/PCIe|\/SSE).*$/i, '').replace(/\((R|TM|C)\)/gi, '').replace(/\s+/g, ' ').trim();
  const power: Power = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(raw) ? 'none'
    : /geforce|\b[rg]tx\b|quadro|\bnvidia\b|radeon (rx (?!vega \d+ graphics)|pro|vii|r\d \w*\d{3})|\barc [ab]\d{3}|apple (m\d|gpu)/i.test(name) ? 'strong'
    : /intel|iris|\buhd\b|radeon|\bamd\b|mali|adreno|powervr/i.test(name) ? 'light' : 'unknown';
  return { name: power === 'none' ? 'none, the processor draws everything' : name || 'not shown by this browser', power };
}
/** Asks the card that is drawing right now. */
export function gpuOf(gl: WebGLRenderingContext | WebGL2RenderingContext): Gpu {
  const plain = String(gl.getParameter(gl.RENDERER) ?? ''); if (!/^webkit webgl$|^mozilla$|^$/i.test(plain)) return readGpu(plain);
  const x = gl.getExtension('WEBGL_debug_renderer_info'); return readGpu(x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL) ?? '') : '');
}
/** Phones of the last few years. Safari only ever says "Apple GPU". Whatever turns out too slow for Low is stepped down after a few seconds. */
export const quickPhone = (name: string) => /apple|immortalis|xclipse|adreno \(?(tm\)? )?([78]\d\d|6[5-9]\d)|mali-g(7[1-9]\d|7[78]\b|6[1-9]\d)/i.test(name);
/** What changes when the game meets a card for the first time. Built-in graphics start on the simplest picture, and a strong card found later leaves it again. Whoever switched the automatic choice off keeps their own. */
export function firstQuality(g: Gpu, p: { quality: string; autoQuality: boolean; gpuTold: string }, phone = false): { gpuTold: string; quality?: 'lowest' | 'low' | 'high' } | null {
  if (phone) return p.gpuTold === g.name ? null : { gpuTold: g.name, ...(p.autoQuality ? { quality: quickPhone(g.name) ? 'low' : 'lowest' } : {}) };
  if ((g.power === 'light' || g.power === 'none') && p.gpuTold !== g.name) return { gpuTold: g.name, ...(p.autoQuality ? { quality: 'lowest' } : {}) };
  if (g.power === 'strong' && p.gpuTold) return { gpuTold: '', ...(p.autoQuality && p.quality === 'lowest' ? { quality: 'high' } : {}) }; return null;
}
/** What to do about a slow card, in order. No page can switch cards by itself: Windows and the browser decide. */
export function gpuHelp(p: Power, app: boolean, windows: boolean): string[] {
  if (p === 'strong' || p === 'unknown') return [];
  const pick = windows ? [`Open Windows Settings > System > Display > Graphics, add ${app ? 'Elrich Simulator' : 'your browser'} and choose “High performance”.`] : [], again = app ? 'Close the game and start it again.' : 'Close every browser window and open the game again.';
  return [...(p === 'none' && !app ? ['Turn on graphics acceleration in your browser’s settings, under System.'] : []), ...pick, again, ...(app || !windows ? [] : ['Or play the Windows app, which asks for the strong card by itself.'])];
}
