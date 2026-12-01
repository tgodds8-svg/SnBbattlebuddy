/* SnB Loadouts — Custom SVG Ship & Weapon Silhouettes + Rarity Helpers
 * Ship silhouettes are per-ship (keyed by ship name, 21 ships) so every
 * fleet card shows THAT ship's hull/mast/sail profile — never a generic
 * boat. The whole silhouette renders at 50% opacity (spec: 45-55%)
 * in gold via currentColor; the card frame carries the weight. */
'use strict';

const Icons = {
  /* Per-ship silhouettes, viewBox 0 0 64 36, waterline ~y30.
   * Hull / masts / sails vary per ship: mast count (1/2/3), sail type
   * (lateen triangle / square / gaff / battened junk), hull profile
   * (narrow / fat / long / high-stern), bowsprit or beak prow. */
  _SHIP_SVGS: {
    'dhow': '<path d="M6 25 Q32 33 58 25 L52 30 Q32 35 12 30 Z"/><path d="M34 24 L40 5" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M40 6 L50 23 L34 23 Z"/>',
    'bedar': '<path d="M8 25 L14 31 L50 31 L56 24 L46 26 L18 26 Z"/><path d="M30 25 L30 7" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M30 8 L44 24 L30 24 Z"/><path d="M30 10 L20 24 L30 24 Z"/>',
    'hulk': '<path d="M4 22 Q4 31 16 31 L48 31 Q60 31 60 22 L54 24 L10 24 Z"/><rect x="48" y="16" width="8" height="7"/><path d="M32 23 L32 5" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M22 8 L42 8 L42 20 L22 20 Z"/>',
    'cutter': '<path d="M6 24 L12 31 L52 31 L60 22 L50 24 L14 24 Z"/><path d="M58 22 L63 18" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M34 23 L34 6" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M34 7 L48 12 L48 23 L34 23 Z"/><path d="M34 9 L22 23 L34 23 Z"/>',
    'barge': '<path d="M4 26 L60 26 L56 31 L8 31 Z"/><rect x="26" y="19" width="12" height="7"/><path d="M32 19 L32 15" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M14 27 L14 30 M32 27 L32 30 M50 27 L50 30" stroke="#0a1420" stroke-width="1.2"/>',
    'sloop': '<path d="M7 24 L13 31 L51 31 L57 23 L47 25 L17 25 Z"/><path d="M30 24 L30 6" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M30 6 L42 10 L42 23 L30 23 Z"/><path d="M30 9 L20 23 L30 23 Z"/>',
    'padewakang': '<path d="M5 23 Q10 31 20 31 L50 31 Q58 31 59 20 L55 24 L14 24 Z"/><path d="M56 22 L60 12 L60 20 Z"/><path d="M24 23 L24 7 M42 23 L42 9" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M24 8 L38 22 L24 22 Z"/><path d="M42 10 L52 22 L42 22 Z"/>',
    'snow': '<path d="M6 23 L13 31 L51 31 L58 21 L48 24 L16 24 Z"/><path d="M57 21 L62 17" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M22 23 L22 5 M42 23 L42 5" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M14 8 L30 8 L30 19 L14 19 Z"/><path d="M34 8 L50 8 L50 19 L34 19 Z"/>',
    'brigantine': '<path d="M5 23 L12 31 L52 31 L59 21 L49 24 L15 24 Z"/><path d="M22 23 L22 5 M40 23 L40 5" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M14 8 L30 8 L30 19 L14 19 Z"/><path d="M40 7 L52 12 L52 23 L40 23 Z"/>',
    'sambuk': '<path d="M6 24 L12 31 L50 31 L58 22 L52 24 L16 24 Z"/><rect x="50" y="14" width="7" height="9"/><path d="M24 23 L24 7 M42 23 L42 9" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M24 8 L38 22 L24 22 Z"/><path d="M42 10 L52 22 L42 22 Z"/>',
    'barque': '<path d="M4 22 L11 31 L53 31 L60 20 L50 23 L14 23 Z"/><path d="M18 22 L18 5 M32 22 L32 4 M46 22 L46 6" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M11 8 L25 8 L25 18 L11 18 Z"/><path d="M25 7 L39 7 L39 18 L25 18 Z"/><path d="M46 8 L55 12 L55 22 L46 22 Z"/>',
    'brig': '<path d="M5 23 L12 31 L52 31 L59 21 L49 24 L15 24 Z"/><path d="M23 23 L23 5 M41 23 L41 5" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M15 7 L31 7 L31 19 L15 19 Z"/><path d="M33 7 L49 7 L49 19 L33 19 Z"/>',
    'battle junk': '<path d="M6 23 L14 31 L50 31 L58 21 L48 23 L16 23 Z"/><rect x="48" y="13" width="8" height="9"/><path d="M24 22 L24 6 M40 22 L40 7" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M16 8 L32 8 L32 21 L18 21 Z"/><path d="M16 12 L32 12 M16 16 L32 16" stroke="#0a1420" stroke-width="1.1" fill="none"/><path d="M34 9 L48 9 L48 21 L36 21 Z"/><path d="M35 13 L48 13 M35 17 L48 17" stroke="#0a1420" stroke-width="1.1" fill="none"/>',
    'schooner': '<path d="M5 24 L12 31 L52 31 L60 22 L50 24 L14 24 Z"/><path d="M58 22 L63 18" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M22 23 L22 6 M40 23 L40 5" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M22 7 L36 11 L36 23 L22 23 Z"/><path d="M40 6 L54 10 L54 23 L40 23 Z"/>',
    'frigate': '<path d="M3 21 L10 31 L54 31 L61 19 L50 22 L13 22 Z"/><rect x="52" y="15" width="6" height="6"/><rect x="13" y="25.5" width="38" height="1.6" opacity=".6"/><path d="M17 21 L17 4 M32 21 L32 3 M47 21 L47 5" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M10 7 L24 7 L24 17 L10 17 Z"/><path d="M25 6 L39 6 L39 17 L25 17 Z"/><path d="M41 8 L53 8 L53 17 L41 17 Z"/>',
    'sloop of war': '<path d="M6 23 L13 31 L51 31 L58 21 L48 24 L16 24 Z"/><rect x="16" y="26" width="30" height="1.6" opacity=".6"/><path d="M57 21 L62 17" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M30 23 L30 5" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M20 7 L40 7 L40 19 L20 19 Z"/><path d="M30 8 L44 21 L30 21 Z"/>',
    'corvette': '<path d="M6 23 L13 30 L51 30 L58 21 L49 23 L15 23 Z"/><path d="M19 22 L19 5 M32 22 L32 4 M45 22 L45 6" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M13 8 L25 8 L25 17 L13 17 Z"/><path d="M26 7 L38 7 L38 17 L26 17 Z"/><path d="M40 9 L50 9 L50 17 L40 17 Z"/>',
    'galleon': '<path d="M4 22 L11 31 L53 31 L60 20 L50 23 L14 23 Z"/><rect x="8" y="15" width="7" height="8"/><rect x="49" y="13" width="8" height="9"/><path d="M20 22 L20 5 M33 22 L33 4 M46 22 L46 6" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M13 7 L27 7 L27 17 L13 17 Z"/><path d="M27 6 L40 6 L40 17 L27 17 Z"/><path d="M46 7 L56 20 L46 20 Z"/>',
    'junk': '<path d="M5 23 L13 31 L51 31 L59 20 L49 23 L15 23 Z"/><rect x="50" y="10" width="8" height="12"/><path d="M20 22 L20 6 M33 22 L33 5 M44 22 L44 7" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M12 8 L28 8 L28 20 L14 20 Z"/><path d="M13 12 L28 12 M13 16 L28 16" stroke="#0a1420" stroke-width="1.1" fill="none"/><path d="M28 7 L40 7 L40 20 L30 20 Z"/><path d="M29 11 L40 11 M29 15 L40 15" stroke="#0a1420" stroke-width="1.1" fill="none"/><path d="M42 9 L52 9 L52 20 L44 20 Z"/><path d="M43 13 L52 13 M43 17 L52 17" stroke="#0a1420" stroke-width="1.1" fill="none"/>',
    'fluyt': '<path d="M8 21 Q4 28 12 31 L52 31 Q60 28 56 21 L48 23 L16 23 Z"/><rect x="50" y="14" width="7" height="8"/><path d="M20 22 L20 5 M33 22 L33 4 M45 22 L45 6" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M13 8 L27 8 L27 18 L13 18 Z"/><path d="M27 7 L40 7 L40 18 L27 18 Z"/><path d="M40 9 L52 9 L52 18 L40 18 Z"/>',
    'garuda': '<path d="M4 23 L12 31 L52 31 L60 20 L50 23 L14 23 Z"/><path d="M58 21 L64 17 L60 22 Z"/><path d="M22 22 L22 5 M40 22 L40 5" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M14 7 L30 7 L30 19 L14 19 Z"/><path d="M33 7 L49 7 L49 19 L33 19 Z"/>',
  },

  shipSvg(ship) {
    const name = String((ship && ship.name) || '').toLowerCase().trim();
    const inner = this._SHIP_SVGS[name];
    if (inner) {
      return `<svg viewBox="0 0 64 36" class="snb-svg"><g opacity="0.5" fill="currentColor">${inner}</g></svg>`;
    }
    /* Fallback for unknown ships: old class/size silhouettes, same 50%. */
    const size = (ship && ship.size) || 'medium';
    const cls = ((ship && ship.class) || '').toLowerCase();
    let fb;
    if (cls.includes('dhow') || size === 'extra-small') {
      fb = `<path d="M8 24 Q32 32 56 24 L50 30 Q32 35 14 30 Z"/><path d="M30 23 L30 6 L48 21 Z"/>`;
    } else if (cls.includes('junk')) {
      fb = `<path d="M6 23 L14 31 L50 31 L58 21 L48 23 L16 23 Z"/><path d="M22 22 L22 5 L34 8 L34 22 Z M37 22 L37 7 L49 10 L49 22 Z"/>`;
    } else if (size === 'large') {
      fb = `<path d="M4 21 L12 31 L52 31 L60 19 L50 22 L14 22 Z"/><path d="M18 21 L18 6 L27 8 L27 21 Z M30 21 L30 4 L40 6 L40 21 Z M43 21 L43 8 L51 10 L51 21 Z"/>`;
    } else if (size === 'small') {
      fb = `<path d="M10 24 L16 31 L48 31 L54 23 L44 25 L20 25 Z"/><path d="M28 24 L28 6 L44 21 Z M25 24 L25 10 L14 22 Z"/>`;
    } else {
      fb = `<path d="M7 22 L14 31 L50 31 L57 21 L47 24 L17 24 Z"/><path d="M23 23 L23 6 L34 8 L34 23 Z M37 23 L37 8 L47 10 L47 23 Z"/>`;
    }
    return `<svg viewBox="0 0 64 36" class="snb-svg"><g opacity="0.5" fill="currentColor">${fb}</g></svg>`;
  },

  weaponSvg(w) {
    const t = ((w && w.type) || '').toLowerCase().replace(/-/g, ' ');
    if (t.includes('torpedo')) {
      return `<svg viewBox="0 0 48 24" class="snb-svg"><rect x="8" y="9" width="28" height="6" rx="3" fill="currentColor"/><polygon points="36,9 43,12 36,15" fill="currentColor"/><polygon points="6,7 11,10 11,14 6,17" fill="currentColor" opacity=".8"/></svg>`;
    }
    if (t.includes('mortar')) {
      return `<svg viewBox="0 0 48 24" class="snb-svg"><path d="M10 18 L34 18 L36 21 L8 21 Z" fill="currentColor"/><path d="M15 17 L24 6 L31 11 L22 18 Z" fill="currentColor" opacity=".9"/></svg>`;
    }
    if (t.includes('rocket')) {
      return `<svg viewBox="0 0 48 24" class="snb-svg"><path d="M10 14 L34 7 L36 11 L12 18 Z" fill="currentColor"/><polygon points="34,7 41,7 36,11" fill="currentColor"/><rect x="12" y="16" width="22" height="3" fill="currentColor" opacity=".75"/></svg>`;
    }
    if (t.includes('ballista')) {
      return `<svg viewBox="0 0 48 24" class="snb-svg"><rect x="10" y="11" width="28" height="2.5" fill="currentColor"/><path d="M28 4 Q34 12 28 20" stroke="currentColor" stroke-width="2.5" fill="none"/><line x1="14" y1="12" x2="28" y2="4" stroke="currentColor" stroke-width="1"/><line x1="14" y1="12" x2="28" y2="20" stroke="currentColor" stroke-width="1"/></svg>`;
    }
    if (t.includes('springloader')) {
      return `<svg viewBox="0 0 48 24" class="snb-svg"><circle cx="24" cy="12" r="7" fill="currentColor"/><line x1="24" y1="2" x2="24" y2="22" stroke="currentColor" stroke-width="2"/><line x1="14" y1="12" x2="34" y2="12" stroke="currentColor" stroke-width="2"/></svg>`;
    }
    if (t.includes('sea fire')) {
      return `<svg viewBox="0 0 48 24" class="snb-svg"><rect x="6" y="10" width="20" height="5" rx="2" fill="currentColor"/><path d="M28 12 Q34 6 42 12 Q34 18 28 12 Z" fill="currentColor" opacity=".85"/></svg>`;
    }
    if (t.includes('demi')) {
      return `<svg viewBox="0 0 48 24" class="snb-svg"><path d="M10 9 L30 7 L30 17 L10 15 Z" fill="currentColor"/><circle cx="15" cy="17" r="3" fill="currentColor" opacity=".85"/></svg>`;
    }
    if (t.includes('bombard')) {
      return `<svg viewBox="0 0 48 24" class="snb-svg"><path d="M11 8 L28 6 L28 18 L11 16 Z" fill="currentColor"/><circle cx="35" cy="9" r="3" fill="currentColor" opacity=".85"/></svg>`;
    }
    if (t.includes('long gun')) {
      return `<svg viewBox="0 0 48 24" class="snb-svg"><path d="M8 10 L40 9 L40 14 L8 15 Z" fill="currentColor"/><circle cx="14" cy="17" r="3" fill="currentColor" opacity=".85"/></svg>`;
    }
    return `<svg viewBox="0 0 48 24" class="snb-svg"><path d="M9 10 L35 9 L35 15 L9 15 Z" fill="currentColor"/><circle cx="15" cy="17" r="3" fill="currentColor" opacity=".85"/></svg>`;
  },

  rarityClass(item) {
    const r = String((item && (item.rarity || item.category)) || '').toLowerCase();
    if (r.includes('exotic')) return 'rarity-exotic';
    if (r.includes('seasonal')) return 'rarity-seasonal';
    if (r.includes('epic')) return 'rarity-epic';
    if (r.includes('rare')) return 'rarity-rare';
    if (r.includes('advanced')) return 'rarity-advanced';
    return 'rarity-common';
  },

  verifiedBadge(item) {
    if (!item) return '';
    if (item.estimated) {
      return '<span class="est-badge" title="Community estimate — confirm in game">est.</span>';
    }
    if (item.verified_from_gameplay) {
      return '<span class="ver-badge" title="Verified from in-game card">✓ card</span>';
    }
    return '';
  },

  bossIcon(id) {
    if (id === 'kraken') return `<svg viewBox="0 0 48 48" class="snb-svg"><circle cx="24" cy="20" r="10" fill="currentColor" opacity=".8"/><path d="M14 30 Q10 42 8 44 M18 32 Q16 44 14 46 M24 33 Q24 46 24 48 M30 32 Q32 44 34 46 M34 30 Q38 42 40 44" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round"/><circle cx="20" cy="18" r="2.5" fill="#0a1420"/><circle cx="28" cy="18" r="2.5" fill="#0a1420"/></svg>`;
    if (id === 'la-peste') return `<svg viewBox="0 0 48 48" class="snb-svg"><circle cx="24" cy="22" r="12" fill="currentColor" opacity=".8"/><path d="M24 10 Q22 2 20 0 M24 10 Q26 2 28 0" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="19" cy="20" r="2" fill="#0a1420"/><circle cx="29" cy="20" r="2" fill="#0a1420"/><path d="M18 26 Q24 30 30 26" stroke="#0a1420" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>`;
    if (id === 'maelstrom') return `<svg viewBox="0 0 48 48" class="snb-svg"><path d="M24 8 a16 16 0 1 0 16 16" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M24 14 a10 10 0 1 0 10 10" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/><circle cx="24" cy="24" r="4" fill="currentColor"/></svg>`;
    if (id === 'pvp') return `<svg viewBox="0 0 48 48" class="snb-svg"><path d="M12 18L6 24l6 6M36 18l6 6-6 6" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 8 L24 40 L28 8Z" fill="currentColor" opacity=".85"/></svg>`;
    return `<svg viewBox="0 0 48 48" class="snb-svg"><path d="M4 30 Q12 22 20 30 Q28 38 36 30 Q44 22 44 30" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M8 24 Q14 16 20 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" opacity=".6"/></svg>`;
  },

  dirIcon(dir) {
    if (dir === 'bow') return `<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor"><path d="M8 2l5 10H3L8 2z"/></svg>`;
    if (dir === 'stern') return `<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor"><path d="M8 14l5-10H3l5 10z"/></svg>`;
    if (dir === 'port') return `<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor"><path d="M2 8l10-5v10L2 8z"/></svg>`;
    if (dir === 'starboard') return `<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor"><path d="M14 8L4 3v10l10-5z"/></svg>`;
    return '';
  },

  armorSvg() {
    return `<svg viewBox="0 0 48 48" class="snb-svg"><path d="M24 4L8 10v14c0 10 7 18 16 22 9-4 16-12 16-22V10L24 4z" fill="currentColor" opacity=".85"/><path d="M24 10l-10 4v9c0 6 4 11 10 14 6-3 10-8 10-14v-9l-10-4z" fill="#0a1420" opacity=".35"/></svg>`;
  },
};
