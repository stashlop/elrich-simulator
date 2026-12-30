import { createHmac } from 'node:crypto';
import type { IceServer } from '../../../shared/types';

const list = (s: string | undefined) => (s ?? '').split(',').map(q => q.trim()).filter(Boolean);
/**
 * What helps two computers find a straight line between them for voice chat.
 * STUN_URLS: servers that tell a computer its own public address. Public ones are used unless this says otherwise; `none` uses none.
 * TURN_URLS with TURN_SECRET (coturn's `use-auth-secret`: a password that is good for a day), or with TURN_USER and TURN_PASSWORD: a relay for networks that allow no straight line.
 * Without one, those voices go through this game server, which works everywhere but waits longer when a packet gets lost.
 */
export function iceServers(id: string, env: Record<string, string | undefined> = process.env, now = Date.now()): IceServer[] {
  const out: IceServer[] = [], stun = env.STUN_URLS === 'none' ? [] : list(env.STUN_URLS ?? 'stun:stun.l.google.com:19302,stun:stun.cloudflare.com:3478'), turn = list(env.TURN_URLS); if (stun.length) out.push({ urls: stun }); if (!turn.length) return out;
  if (env.TURN_SECRET) { const username = `${Math.floor(now / 1000) + 86_400}:${id}`; out.push({ urls: turn, username, credential: createHmac('sha1', env.TURN_SECRET).update(username).digest('base64') }); } else if (env.TURN_USER && env.TURN_PASSWORD) out.push({ urls: turn, username: env.TURN_USER, credential: env.TURN_PASSWORD }); return out;
}
