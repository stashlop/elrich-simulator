import * as THREE from 'three';
import { Rng } from '../../../shared/rng';

// Original, fictional shop names. Two-line boards: Marathi first, English second, as on a real Maharashtra street.
export const SHOPS: [string, string, string, string][] = [
  ['राजू मोबाईल', 'RAJU MOBILE & RECHARGE', '#b3201f', '#fff3d6'], ['पाटील किराणा स्टोअर्स', 'PATIL KIRANA STORES', '#0f5c3f', '#ffe27a'], ['न्यू स्टार हेअर सलून', 'NEW STAR HAIR SALOON', '#1b2f6b', '#ffffff'], ['माऊली मेडिकल', 'MAULI MEDICAL', '#ffffff', '#0b7a43'],
  ['लकी टेलर्स', 'LUCKY TAILORS', '#6a1b57', '#ffd9ee'], ['कोकण स्वीट्स', 'KOKAN SWEETS & FARSAN', '#e0861a', '#3a1503'], ['वसई फोटो स्टुडिओ', 'VASAI PHOTO STUDIO', '#111111', '#f7c531'], ['गणेश हार्डवेअर', 'GANESH HARDWARE & PAINTS', '#174a8c', '#ffe94d'],
  ['आई भोजनालय', 'AAI BHOJANALAY', '#8c1c13', '#ffd27a'], ['समर्थ झेरॉक्स', 'SAMARTH XEROX & PRINT', '#f4e9c8', '#c01818'], ['साई चप्पल मार्ट', 'SAI FOOTWEAR MART', '#0d6b78', '#ffffff'], ['रॉयल ऑप्टिक्स', 'ROYAL OPTICS', '#efefef', '#17315f'],
  ['जय इलेक्ट्रॉनिक्स', 'JAY ELECTRONICS', '#c81e1e', '#ffffff'], ['ताजी मच्छी', 'TAJI MACHHI FISH CENTRE', '#0a4d7a', '#aee6ff'], ['श्री ज्वेलर्स', 'SHREE JEWELLERS', '#4a0f1a', '#f3cf6b'], ['सायबर वर्ल्ड', 'CYBER WORLD ₹20/HR', '#101935', '#61f0c8'],
  ['विद्या क्लासेस', 'VIDYA CLASSES 8TH-10TH', '#f7d633', '#1a1a1a'], ['आनंद बेकरी', 'ANAND BAKERY', '#a34212', '#fff0cf'], ['सूर्या सायकल', 'SURYA CYCLE WORKS', '#1f6130', '#f5f5f5'], ['प्रिया साडी सेंटर', 'PRIYA SAREE CENTRE', '#a80f55', '#ffe3f1'],
  ['दत्त प्रॉपर्टी', 'DATTA ESTATE AGENT', '#ececec', '#a61616'], ['मस्त चहा', 'MAST CHAHA', '#5a2c0c', '#ffcf7d'], ['ओम डेअरी', 'OM DAIRY FARM', '#f2f7ff', '#0d56a6'], ['वॉटर सप्लाय', 'COOL WATER SUPPLIERS', '#0c79b8', '#ffffff'],
];
const COLS = 3, ROWS = 8;
export const signUV = (i: number) => { const n = i % (COLS * ROWS), c = n % COLS, r = Math.floor(n / COLS); return { u0: c / COLS + 0.002, u1: (c + 1) / COLS - 0.002, v0: 1 - (r + 1) / ROWS + 0.004, v1: 1 - r / ROWS - 0.004 }; };

const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
const toTex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
function fit(g: CanvasRenderingContext2D, s: string, font: (px: number) => string, px: number, max: number) { do { g.font = font(px); px -= 2; } while (g.measureText(s).width > max && px > 10); }
const DEV = '"Mukta","Nirmala UI","Kohinoor Devanagari",sans-serif';

export function makeSignAtlas(): THREE.Texture {
  const W = 2048 / COLS, H = 2048 / ROWS, [c, g] = canvas(2048, 2048), r = new Rng(5);
  SHOPS.forEach(([mr, en, bg, fg], i) => { const x = (i % COLS) * W, y = Math.floor(i / COLS) * H; g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip(); g.fillStyle = bg; g.fillRect(x, y, W, H); g.strokeStyle = fg; g.globalAlpha = 0.85; g.lineWidth = 6; g.strokeRect(x + 12, y + 12, W - 24, H - 24); g.globalAlpha = 1; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, mr, p => `700 ${p}px ${DEV}`, 112, W - 70); g.fillText(mr, x + W / 2, y + H * 0.4); fit(g, en, p => `600 ${p}px "Khand",sans-serif`, 62, W - 70); g.fillText(en, x + W / 2, y + H * 0.75);
    for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(40,30,20,${r.range(0.02, 0.09)})`; g.beginPath(); g.ellipse(x + r.range(0, W), y + r.range(0, H), r.range(2, 60), r.range(2, 14), r.range(0, 3), 0, 7); g.fill(); } g.restore(); });
  return toTex(c);
}
/** Shelves packed with packets, jars and boxes, used as the back wall of open shops. */
export function makeGoodsAtlas(): THREE.Texture {
  const [c, g] = canvas(1024, 1024), r = new Rng(9), P = ['#9c3a30', '#c29a44', '#4a7488', '#54785a', '#d6cfbd', '#6d4a66', '#b87342', '#33456a', '#c9b29c', '#8a9ea2', '#e2dccb', '#7a5a3c', '#a8a294'];
  for (let q = 0; q < 4; q++) { const ox = (q % 2) * 512, oy = (q >> 1) * 512; g.fillStyle = ['#3a2a1c', '#2b3138', '#40331f', '#2c2320'][q]; g.fillRect(ox, oy, 512, 512); for (let row = 0; row < 6; row++) { const y = oy + 8 + row * 84; let x = ox + 8; while (x < ox + 496) { const w = r.range(12, q === 1 ? 26 : 46), h = r.range(38, 70); g.fillStyle = r.pick(P); g.fillRect(x, y + 72 - h, Math.min(w, ox + 504 - x), h); const kind = r.int(0, 3), W = Math.min(w, ox + 504 - x), Y = y + 72 - h; if (kind < 3) { g.fillStyle = 'rgba(245,240,225,.62)'; g.fillRect(x + 3, Y + h * (0.2 + kind * 0.12), W - 6, h * 0.24); g.fillStyle = r.pick(P); g.fillRect(x + 5, Y + h * (0.26 + kind * 0.12), (W - 10) * r.range(0.4, 1), h * 0.07); g.fillStyle = 'rgba(30,24,18,.5)'; for (let l = 0; l < 3; l++) g.fillRect(x + 5, Y + h * (0.72 + l * 0.07), (W - 10) * r.range(0.3, 0.95), 1.5); } else { g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + W * 0.2, Y, W * 0.16, h); g.fillStyle = 'rgba(60,20,14,.8)'; g.fillRect(x, Y, W, h * 0.14); } const sh = g.createLinearGradient(x, 0, x + W, 0); sh.addColorStop(0, 'rgba(0,0,0,.28)'); sh.addColorStop(0.18, 'rgba(255,255,255,.07)'); sh.addColorStop(0.7, 'rgba(0,0,0,.05)'); sh.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = sh; g.fillRect(x, Y, W, h); x += w + 2; } g.fillStyle = '#8a6a45'; g.fillRect(ox, y + 72, 512, 8); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(ox, y + 80, 512, 6); const dk = g.createLinearGradient(0, y - 4, 0, y + 34); dk.addColorStop(0, 'rgba(8,5,3,.75)'); dk.addColorStop(1, 'rgba(8,5,3,0)'); g.fillStyle = dk; g.fillRect(ox, y - 4, 512, 38); } }
  return toTex(c);
}
/** Four patterns of window bars, one above the other: ovals, plain bars, diamonds, and a rising sun. */
export function makeGrille(): THREE.Texture {
  const S = 256, [c, g] = canvas(S, S * 4), line = (x0: number, y0: number, x1: number, y1: number) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }; g.strokeStyle = '#fff';
  for (let p = 0; p < 4; p++) { g.save(); g.beginPath(); g.rect(0, p * S, S, S); g.clip(); g.translate(0, p * S); g.lineWidth = 8; for (const y of p === 1 ? [4, 86, 170, 252] : [4, 128, 252]) line(0, y, S, y);
    if (p === 0) { for (let i = 0; i <= 4; i++) line(i * 64, 0, i * 64, S); g.lineWidth = 6; for (let i = 0; i < 4; i++) for (const y of [66, 190]) { g.beginPath(); g.ellipse(i * 64 + 32, y, 15, 34, 0, 0, 7); g.stroke(); } }
    if (p === 1) { g.lineWidth = 7; for (let i = 0; i <= 8; i++) line(i * 32, 0, i * 32, S); }
    if (p === 2) { g.lineWidth = 6; for (let i = -4; i <= 8; i++) { line(i * 64, 0, i * 64 + S, S); line(i * 64, S, i * 64 + S, 0); } g.lineWidth = 9; line(0, 0, 0, S); line(S, 0, S, S); }
    if (p === 3) { for (const x of [0, 128, 256]) line(x, 0, x, S); g.lineWidth = 6; for (const y of [128, 252]) for (const x of [64, 192]) { for (let k = 1; k < 6; k++) { const a = -Math.PI * k / 6; line(x, y, x + Math.cos(a) * 130, y + Math.sin(a) * 130); } g.beginPath(); g.arc(x, y, 34, Math.PI, 0); g.stroke(); } }
    g.restore(); } const t = toTex(c); t.wrapS = THREE.RepeatWrapping; return t;
}
/** One row of a pattern of bars, repeated sideways n times. */
export const bars = (pattern: number, n: number) => ({ u0: 0, v0: (3 - pattern) / 4 + 0.001, u1: n, v1: (4 - pattern) / 4 - 0.001 });
/** Single board texture: station name boards, direction signs, society names. */
export function board(lines: { t: string; px: number; y: number; dev?: boolean; c?: string }[], w: number, h: number, bg: string, fg: string, border = true): THREE.Texture {
  const [c, g] = canvas(w, h); g.fillStyle = bg; g.fillRect(0, 0, w, h); if (border) { g.strokeStyle = fg; g.lineWidth = Math.max(4, h * 0.02); g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9); } g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const l of lines) { g.fillStyle = l.c || fg; fit(g, l.t, p => l.dev ? `700 ${p}px ${DEV}` : `700 ${p}px "Khand",sans-serif`, l.px, w * 0.88); g.fillText(l.t, w / 2, h * l.y); } return toTex(c);
}
export const stationBoard = () => board([{ t: 'विरार', px: 200, y: 0.27, dev: true }, { t: 'VIRAR', px: 190, y: 0.6 }, { t: 'WESTERN SUBURBS LINE, 7 KM TOO EARLY', px: 54, y: 0.86 }], 1024, 512, '#f5c518', '#14110c');
