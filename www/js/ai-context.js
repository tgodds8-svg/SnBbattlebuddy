/* Shipbuilder First Mate — context slicer (www/js/ai-context.js).
 *
 * AiContext.build(message, loadout) picks the slice of the app's own data
 * the question needs, so each Worker/BYOK call stays small and cheap.
 * The model only ever sees this slice + the open build — never the whole
 * data files. Every line here comes from data.js (DB) at run time, so a
 * patch that changes a stat changes the answer with it.
 *
 * Rules:
 * - Only real data. No invented stats, no computed DPS (that is Calc's job).
 * - Capped output (~6,000 chars): the slice is a prompt aid, not a dump.
 * - Degrades gracefully: if DB is missing or a lookup finds nothing, the
 *   function returns '' and AiClient sends the message without context.
 * - No DOM, no network, no side effects. Pure function over DB + text.
 */
'use strict';

const AiContext = {
  MAX_CHARS: 6000,
  MAX_WEAPONS: 12,
  MAX_FURNITURE: 10,
  MAX_ARMOR: 8,

  // Status words the user might say -> the status tags the data files use.
  STATUS_WORDS: {
    toxic: ['toxic', 'poison'],
    electric: ['electric', 'stormstruck', 'lightning'],
    fire: ['fire', 'burning', 'blaze', 'ablaze'],
    flooding: ['flooding', 'flood', 'drown'],
    explosive: ['explosive', 'explosion'],
    piercing: ['piercing', 'pierce'],
    tearing: ['tearing', 'sail'],
  },

  _hasDB() {
    return typeof DB !== 'undefined' && DB && Array.isArray(DB.weapons) && DB.weapons.length > 0;
  },

  _lower(s) { return String(s || '').toLowerCase(); },

  // Find every data item whose name appears in the message (longest first,
  // so "Thunder Dragon Cannon" wins over "Thunder").
  _mentionedNames(message, list) {
    const text = this._lower(message);
    return list
      .filter(n => n && text.includes(this._lower(n)))
      .sort((a, b) => b.length - a.length);
  },

  _weaponLine(w) {
    const parts = ['WEAPON: ' + w.name];
    if (w.slot) parts.push('slot ' + w.slot);
    if (w.type) parts.push(w.type);
    parts.push(typeof w.damage_per_shot === 'number' ? w.damage_per_shot + '/shot' : 'damage: unpublished');
    parts.push(typeof w.reload_time_s === 'number' ? 'reload ' + w.reload_time_s + 's' : 'reload: unpublished');
    parts.push(typeof w.range_m === 'number' ? 'range ' + w.range_m + 'm' : 'range: unpublished');
    if (Array.isArray(w.status_effects) && w.status_effects.length) {
      // Status effects are strings OR { effect, application } objects —
      // the field is `effect`, not `name` (the old code read .name and
      // silently dropped every object-form status).
      const names = w.status_effects.map(s => (typeof s === 'string' ? s : (s && (s.effect || s.name)) || '')).filter(Boolean);
      if (names.length) parts.push('status: ' + names.join(', '));
    }
    if (w.estimated) parts.push('(unverified stats)');
    return parts.join(' | ');
  },

  _furnitureLine(f) {
    let line = 'FURNITURE: ' + f.name + ' (' + (f.tier || '?') + ')';
    const perk = f.perk_text || (Array.isArray(f.perks) && f.perks[0]) || '';
    if (perk) line += ' — ' + String(perk).slice(0, 200);
    if (f.estimated) line += ' (estimated)';
    return line;
  },

  _armorLine(a) {
    let line = 'ARMOR: ' + a.name;
    if (typeof a.armor_value === 'number') line += ' | armor ' + a.armor_value;
    const perk = a.perk || (Array.isArray(a.perks) && a.perks[0]) || '';
    if (perk) line += ' — ' + String(perk).slice(0, 200);
    if (a.estimated) line += ' (estimated)';
    return line;
  },

  _shipLine(ship) {
    let line = 'SHIP: ' + ship.name;
    if (ship.class) line += ' | ' + ship.class;
    if (ship.role) line += ' | ' + ship.role;
    if (Array.isArray(ship.ship_perks) && ship.ship_perks.length) {
      line += ' | perks: ' + ship.ship_perks.map(p => p.name + ' — ' + String(p.description || '').slice(0, 120)).join('; ');
    }
    return line;
  },

  _statusesIn(message) {
    const text = this._lower(message);
    const found = [];
    for (const [key, words] of Object.entries(this.STATUS_WORDS)) {
      if (words.some(w => text.includes(w))) found.push(key);
    }
    return found;
  },

  // Status key -> the effect/damage words that count as that status on a
  // weapon (a Stormstruck weapon with no electric damage type still counts
  // as electric — its status IS the electric effect).
  _STATUS_EFFECTS: {
    toxic: ['toxic', 'poison', 'poisoned'],
    electric: ['electric', 'stormstruck', 'lightning'],
    fire: ['fire', 'burning', 'blaze', 'ablaze'],
    flooding: ['flooding', 'flooded', 'flood', 'drown'],
    explosive: ['explosive', 'explosion', 'shell-shocked'],
    piercing: ['piercing', 'pierce', 'punctured'],
    tearing: ['tearing', 'torn sails', 'sail'],
  },

  _weaponMatchesStatus(w, statuses) {
    if (!statuses.length) return false;
    const statusNames = (w) => (Array.isArray(w.status_effects) ? w.status_effects : [])
      .map(s => (typeof s === 'string' ? s : (s && (s.effect || s.name)) || '')).join(' ');
    const hay = this._lower(
      (w.name || '') + ' ' + (w.type || '') + ' ' + statusNames(w) + ' ' +
      Object.keys(w.damage_types || {}).join(' ') + ' ' +
      (Array.isArray(w.perks) ? w.perks.join(' ') : '')
    );
    return statuses.some(s => {
      const words = this._STATUS_EFFECTS[s] || [s];
      return words.some(word => hay.includes(word)) || (s === 'toxic' && hay.includes('poison'));
    });
  },

  _furnitureMatchesStatus(f, statuses) {
    if (!statuses.length) return false;
    const hay = this._lower((f.name || '') + ' ' + (f.perk_text || ''));
    return statuses.some(s => hay.includes(s) || (s === 'toxic' && hay.includes('poison')));
  },

  build(message, loadout) {
    try {
      if (!this._hasDB()) return '';
      const text = String(message || '');
      const lower = this._lower(text);
      const lines = [];
      const push = (line) => {
        if (line && lines.join('\n').length + line.length < this.MAX_CHARS) lines.push(line);
      };

      // 1. Ship: named in the message, else the open build's ship.
      const shipNames = (DB.ships || []).map(s => s.name).filter(Boolean);
      const mentionedShips = this._mentionedNames(text, shipNames);
      const shipName = mentionedShips[0] || (loadout && loadout.shipName) || null;
      const ship = shipName ? DB.shipByName(shipName) : null;
      if (ship) push(this._shipLine(ship));

      // 2. Items named outright — always include them in full.
      const mentionedWeapons = this._mentionedNames(text, DB.weapons.map(w => w.name));
      mentionedWeapons.slice(0, this.MAX_WEAPONS).forEach(n => {
        const w = DB.weaponByName(n);
        if (w) push(this._weaponLine(w));
      });
      const mentionedFurniture = this._mentionedNames(text, (DB.furniture || []).map(f => f.name));
      mentionedFurniture.slice(0, this.MAX_FURNITURE).forEach(n => {
        const f = DB.furnitureByName(n);
        if (f) push(this._furnitureLine(f));
      });
      const mentionedArmor = this._mentionedNames(text, (DB.armors || []).map(a => a.name));
      mentionedArmor.slice(0, this.MAX_ARMOR).forEach(n => {
        const a = DB.armorByName(n);
        if (a) push(this._armorLine(a));
      });

      // 3. Status filters ("toxic", "electric", ...): matching weapons + furniture.
      const statuses = this._statusesIn(text);
      if (statuses.length) {
        push('STATUS FILTER: ' + statuses.join(', '));
        const seen = new Set(mentionedWeapons);
        DB.weapons
          .filter(w => !seen.has(w.name) && this._weaponMatchesStatus(w, statuses))
          .slice(0, this.MAX_WEAPONS)
          .forEach(w => push(this._weaponLine(w)));
        const seenF = new Set(mentionedFurniture);
        (DB.furniture || [])
          .filter(f => !seenF.has(f.name) && this._furnitureMatchesStatus(f, statuses))
          .slice(0, this.MAX_FURNITURE)
          .forEach(f => push(this._furnitureLine(f)));
      }

      // 4. Type words: mortar / torpedo / long gun / demi-cannon / culverin / carronade.
      const typeWords = ['mortar', 'torpedo', 'long gun', 'demi-cannon', 'culverin', 'carronade'];
      const typeHit = typeWords.find(t => lower.includes(t));
      if (typeHit) {
        const seen = new Set(mentionedWeapons);
        DB.weapons
          .filter(w => !seen.has(w.name) && this._lower(w.type || '').includes(typeHit))
          .slice(0, this.MAX_WEAPONS)
          .forEach(w => push(this._weaponLine(w)));
      }

      // 5. "Armor" or "furniture" asked about generally: the open build's
      // own pieces first, then a short spread of the data.
      if (lower.includes('armor') && !mentionedArmor.length) {
        if (loadout && loadout.armor) {
          const a = DB.armorByName(loadout.armor.name || loadout.armor);
          if (a) push(this._armorLine(a));
        }
        (DB.armors || []).slice(0, 4).forEach(a => push(this._armorLine(a)));
      }
      if (lower.includes('furniture') && !mentionedFurniture.length) {
        if (loadout && Array.isArray(loadout.furniture)) {
          loadout.furniture.forEach(fn => {
            const f = fn && fn.item ? DB.furnitureByName(fn.item.name || fn.item) : null;
            if (f) push(this._furnitureLine(f));
          });
        }
        (DB.furniture || [])
          .filter(f => f.tier && String(f.tier).toLowerCase() === 'major')
          .slice(0, 5)
          .forEach(f => push(this._furnitureLine(f)));
      }

      // 6. Mastery / tree questions: the milestone keys + a count, never the
      // whole 565-node tree (the adapter validates node keys at run time).
      if (lower.includes('tree') || lower.includes('mastery') || lower.includes('node')) {
        const nodes = (typeof DB.masteryNodes === 'function' ? DB.masteryNodes() : []) || [];
        push('MASTERY TREE: ' + nodes.length + ' nodes, 90 point cap. Milestone keys: SPIO (Impetus Order), SPBF (Battering Force), SPRF (Relentless Force), SPHB (Heavy Bombardment), SPWF (Weakness Finder), SPFO (Firepower Order), SPMO (Mending Order), SPSO (Stormblaze Order), KBAA (Adaptive Arsenal).');
      }

      // 7. Status-effect explainers: the reference table, if the data has it.
      if ((lower.includes('what does') || lower.includes('how does') || lower.includes('explain')) &&
          typeof DB.statusReference === 'function') {
        const ref = DB.statusReference() || {};
        const keys = Object.keys(ref);
        if (keys.length) {
          const hit = keys.find(k => lower.includes(this._lower(k)));
          if (hit) push('STATUS: ' + hit + ' — ' + String(ref[hit]).slice(0, 300));
        }
      }

      // 8. Optimize / tune questions: the enemy/objective tables the optimizer uses.
      const enemyHit = (typeof Optimizer !== 'undefined' && Optimizer.ENEMIES)
        ? Object.entries(Optimizer.ENEMIES).some(([k, v]) => lower.includes(k) || lower.includes(this._lower(v.name || '')))
        : false;
      if (lower.includes('optim') || lower.includes('tune') || enemyHit) {
        if (typeof Optimizer !== 'undefined' && Optimizer.ENEMIES) {
          push('ENEMIES: ' + Object.entries(Optimizer.ENEMIES).map(([k, v]) => k + ' (' + (v.archetypes || []).join('/') + ')').join('; ') + '.');
        }
        if (typeof Optimizer !== 'undefined' && Optimizer.OBJECTIVES) {
          push('OBJECTIVES: ' + Object.keys(Optimizer.OBJECTIVES).join(', ') + '.');
        }
      }

      if (!lines.length) return '';
      return lines.join('\n');
    } catch (e) {
      return '';
    }
  },
};

if (typeof window !== 'undefined') window.AiContext = AiContext;
if (typeof module !== 'undefined' && module.exports) module.exports = { AiContext };
