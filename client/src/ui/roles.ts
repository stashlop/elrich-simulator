import type { RoleId } from '../../../shared/constants';

/** What every screen shows of a role: a short name and a small line drawing. The colours are in styles.css (--runner and so on) and, for the map, in MapView.ts. */
export const SHORT: Record<RoleId, string> = { elrich: 'Elrich', shifter: 'Shapeshifter', runner: 'Runner', tracker: 'Tracker', expert: 'Searcher', medic: 'Medic', keeper: 'Lightkeeper' };
const DRAWN: Record<RoleId, string> = {
  elrich: 'M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.6-4 3.6-6 7.5-6s6.900 2 7.500 6z',
  shifter: 'M5 21v-9.500a7 7 0 0 1 14 0V21l-3.500-2.600L12 21l-3.500-2.600zM9.300 11.300v.1M14.700 11.300v.1M10 15h4',
  runner: 'M3 17.500V8.500c1.600 1 3.400.900 4.600-.600L8.800 6.500l4 4.600c1.200 1.400 2.900 2 4.700 2.300 2.300.400 3.500 1.700 3.500 4.100zM10.800 9.700l1.900-1.500M13.200 12.200l1.700-1.600',
  tracker: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.800 8.200l-2.200 5.400-5.400 2.200 2.200-5.400z',
  expert: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.300 15.300L21 21',
  medic: 'M9.500 3.500h5v6h6v5h-6v6h-5v-6h-6v-5h6z',
  keeper: 'M3 9.800h5L11 7h2.500v10H11l-3-2.800H3zM17 12h4M16.500 7.500l3.200-2.300M16.500 16.500l3.200 2.300',
};
const NS = 'http://www.w3.org/2000/svg';
export function roleIcon(r: RoleId) { const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ri'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', DRAWN[r]); s.append(p); return s; }
