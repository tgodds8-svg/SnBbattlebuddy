/* Shipbuilder First Mate — offline safety net (www/js/ai-fallback.js).
 *
 * AiFallback.answer(text) runs when the Worker/BYOK call fails (no signal,
 * Worker down, cap hit) — AiClient calls it before surfacing the error.
 * It is a keyword matcher, not AI: it only routes to the app's OWN optimizer,
 * calculator and adapter, or answers from the data files directly.
 *
 * Returns null when it cannot answer (AiClient then shows the plain network
 * error), or { reply, result } in the same shape AiClient.send returns on
 * success, so the drawer renders it identically. result comes from
 * AiAdapter.execute, so numbers are always the app's real math.
 *
 * Scope: same as the bot — app navigation, builds, optimization, math only.
 * No save verb exists here either: a "save this" request gets a reply saying
 * saving is the user's tap, never an action.
 */
'use strict';

const AiFallback = {
  _lower(s) { return String(s || '').toLowerCase(); },

  _hasDB() {
    return typeof DB !== 'undefined' && DB && Array.isArray(DB.weapons) && DB.weapons.length > 0;
  },

  _emptyResult() {
    try {
      if (typeof AiAdapter !== 'undefined') return AiAdapter.execute([]);
    } catch (e) { /* fall through */ }
    return { ok: true, applied: [], failed: [], warnings: [], numbers: { before: null, after: null }, savedDiff: null };
  },

  _run(actions, reply) {
    try {
      if (typeof AiAdapter === 'undefined') return { reply, result: this._emptyResult() };
      return { reply, result: AiAdapter.execute(actions) };
    } catch (e) {
      return { reply, result: this._emptyResult() };
    }
  },

  // Longest data name contained in the text, or null.
  _namedIn(text, names) {
    const lower = this._lower(text);
    const hits = (names || []).filter(n => n && lower.includes(this._lower(n)));
    hits.sort((a, b) => b.length - a.length);
    return hits[0] || null;
  },

  _openShip() {
    try {
      if (typeof S !== 'undefined' && S.loadout && S.loadout.shipName) return S.loadout.shipName;
    } catch (e) { /* no open build */ }
    return null;
  },

  _enemyIn(text) {
    const lower = this._lower(text);
    if (lower.includes('kraken')) return 'kraken';
    if (lower.includes('la peste') || lower.includes('peste')) return 'la-peste';
    if (lower.includes('maelstrom')) return 'maelstrom';
    if (lower.includes('pvp') || lower.includes('cutthroat') || lower.includes('helm wager')) return 'pvp';
    return 'open-seas';
  },

  _objectiveIn(text) {
    const lower = this._lower(text);
    if (lower.includes('surviv') || lower.includes('tank') || lower.includes('outlast')) return 'survive';
    if (lower.includes('alpha') || lower.includes('broadside strike') || lower.includes('burst')) return 'alpha';
    if (lower.includes('speed') || lower.includes('fast') || lower.includes('pursuit') || lower.includes('ram')) return 'speed';
    return 'dps';
  },

  // "i don't have X" / "i don't own X" — split on " and " / " or " / commas.
  // The capture class includes '.' so "St. Elmo's Chains" survives intact.
  // ('or' is a split word only — putting it in the match tail would cut the
  // capture short at the first "or" and lose the items after it.)
  _excludesIn(text) {
    const m = this._lower(text).match(/don'?t (?:have|own) ([a-z0-9 '’\-,\/.]+?)(?:,| and | optimize| build| tune|$)/);
    if (!m) return [];
    return m[1].split(/,|\band\b|\bor\b/).map(s => s.trim()).filter(Boolean).slice(0, 5);
  },

  answer(text) {
    try {
      const raw = String(text || '').trim();
      if (!raw) return null;
      const lower = this._lower(raw);

      // Save / delete: never an action — say so plainly.
      if (/\bsave\b/.test(lower) || lower.includes('delete my') || lower.includes('remove my saved')) {
        return {
          reply: 'Saving is your tap on the Save button — I never save or delete builds. The build is open in the workspace.',
          result: this._emptyResult(),
        };
      }

      // Greetings.
      if (/^(hi|hey|hello|yo|sup)\b/.test(lower) && lower.length < 20) {
        return {
          reply: 'First Mate here — offline right now, so I can only run the app itself. Ask me to optimize, swap a weapon, or show your numbers.',
          result: this._emptyResult(),
        };
      }

      // Out of scope: weather, web, other apps.
      if (lower.includes('weather') || lower.includes('news') || lower.includes('google') || lower.includes('youtube')) {
        return {
          reply: 'That is outside the app — I only drive Shipbuilder, even offline. Ask me about a build, a weapon, furniture, armor, or the tree.',
          result: this._emptyResult(),
        };
      }

      // Tab navigation ("take me to / show me / open the tree" etc.).
      const tabWords = { tree: 'tree', optimize: 'optimize', tune: 'tune', build: 'build' };
      for (const [word, tab] of Object.entries(tabWords)) {
        if (new RegExp(`\\b(take me to|go to|show me|open|back to)\\b[^.]{0,20}\\b${word}\\b`).test(lower)) {
          return this._run([{ action: 'switchTab', tab }], 'Opening the ' + word + ' tab.');
        }
      }
      if (lower === 'tree' || lower === 'show me the tree') {
        return this._run([{ action: 'switchTab', tab: 'tree' }], 'Tree tab open.');
      }

      // Clear the tree.
      if (lower.includes('clear') && (lower.includes('tree') || lower.includes('nodes'))) {
        return this._run([{ action: 'setMasteryNodes', nodes: [] }], 'Tree cleared.');
      }

      // Share code.
      if (lower.includes('share code')) {
        return this._run([{ action: 'copyShareCode' }], 'Share code copied — it is on your clipboard.');
      }

      // Calculator.
      if (lower.includes("what's my dps") || lower.includes('what is my dps') ||
          lower.includes('how much damage') || lower.includes('calculate') ||
          lower.includes('show me the numbers') || lower.includes('my numbers')) {
        return this._run([{ action: 'calculate' }], 'Here are the calculator numbers for your open build.');
      }

      // Load a saved build ("load my saved X" / "load X").
      if (lower.includes('load')) {
        try {
          if (typeof getSaved === 'function') {
            const labels = Object.keys(getSaved());
            const hit = this._namedIn(raw, labels);
            if (hit) return this._run([{ action: 'loadLoadout', label: hit }], 'Loaded your saved ' + hit + ' build into the workspace.');
          }
        } catch (e) { /* fall through */ }
      }

      // Compare ("compare ... saved X").
      if (lower.includes('compare') || lower.includes('what if')) {
        try {
          if (typeof getSaved === 'function') {
            const labels = Object.keys(getSaved());
            const hit = this._namedIn(raw, labels);
            if (hit) {
              const verb = lower.includes('what if') ? 'diff' : 'compare';
              return this._run(
                [{ action: verb, loadout: 'saved:' + hit }],
                verb === 'diff'
                  ? 'Here is the what-if comparison card — open build against your saved ' + hit + ' build.'
                  : 'Comparing your open build against your saved ' + hit + ' build.'
              );
            }
          }
        } catch (e) { /* fall through */ }
      }

      // Ship switch ("switch to / put me on the X").
      if (this._hasDB() && (lower.includes('switch to') || lower.includes('put me on') || lower.includes('select'))) {
        const ship = this._namedIn(raw, (DB.ships || []).map(s => s.name));
        if (ship) return this._run([{ action: 'selectShip', ship }], 'Switched to the ' + ship + ' — fresh build started.');
      }

      // Weapon swap ("swap / put / equip <weapon>" + a slot word).
      if (this._hasDB() && (lower.includes('swap') || lower.includes('put') || lower.includes('equip') || lower.includes('change'))) {
        const weapon = this._namedIn(raw, DB.weapons.map(w => w.name));
        if (weapon) {
          let slot = null;
          if (lower.includes('bow')) slot = 'bow';
          else if (lower.includes('stern')) slot = 'stern';
          else if (lower.includes('starboard') || lower.includes('broadside-2') || lower.includes('right broadside')) slot = 'broadside-2';
          else if (lower.includes('port') || lower.includes('broadside-1') || lower.includes('left broadside') || lower.includes('broadside')) slot = 'broadside-1';
          else if (lower.includes('aux')) slot = 'aux';
          if (slot) return this._run([{ action: 'setWeapon', slot, weapon }], weapon + ' on the ' + slot + ' slot.');
        }
        const armor = this._namedIn(raw, (DB.armors || []).map(a => a.name));
        if (armor) return this._run([{ action: 'setArmor', armor }], armor + ' armor equipped.');
        const furn = this._namedIn(raw, (DB.furniture || []).map(f => f.name));
        if (furn) {
          const item = DB.furnitureByName(furn);
          const kind = (item && item.tier && String(item.tier).toLowerCase() === 'major') ? 'major' : 'minor';
          return this._run(
            [{ action: 'setFurniture', kind, slot: 0, furniture: furn }],
            furn + ' set as your ' + kind + ' furniture.'
          );
        }
      }

      // Optimize ("optimize / max dps / best build / tune ... / fix my weak spots").
      if (lower.includes('optim') || lower.includes('max dps') || lower.includes('best build') ||
          lower.includes('fix my weak spots') || lower.includes('make') && lower.includes('hit harder')) {
        const ship = this._hasDB() ? this._namedIn(raw, (DB.ships || []).map(s => s.name)) : null;
        const action = {
          action: 'optimize',
          enemy: this._enemyIn(raw),
          objective: this._objectiveIn(raw),
        };
        if (ship) action.ship = ship;
        else if (this._openShip()) action.ship = this._openShip();
        const exclude = this._excludesIn(raw);
        if (exclude.length) action.exclude = exclude;
        const enemyName = action.enemy === 'open-seas' ? 'open seas' : action.enemy;
        return this._run(
          [action],
          'Offline — running the app\'s own optimizer for ' + action.objective + ' against ' + enemyName +
          (exclude.length ? ', leaving ' + exclude.join(', ') + ' out' : '') + '.'
        );
      }

      // "What does X do" / "tell me about X" — answer from the data files.
      if (lower.includes('what does') || lower.includes('tell me about') || lower.includes('explain')) {
        if (this._hasDB()) {
          const weapon = this._namedIn(raw, DB.weapons.map(w => w.name));
          if (weapon) {
            const w = DB.weaponByName(weapon);
            const perk = (w.perks && w.perks[0]) || '';
            const statusNames = (w.status_effects || []).map(s => (typeof s === 'string' ? s : (s && (s.effect || s.name)) || '')).filter(Boolean);
            return {
              reply: weapon + ' — ' + (w.type || 'weapon') + ', ' + (w.damage_per_shot || '?') + ' damage per shot, ' +
                (w.reload_time_s || '?') + 's reload' +
                (statusNames.length ? ', status: ' + statusNames.join(', ') : '') + '.' +
                (perk ? ' ' + perk : ''),
              result: this._emptyResult(),
            };
          }
          const furn = this._namedIn(raw, (DB.furniture || []).map(f => f.name));
          if (furn) {
            const f = DB.furnitureByName(furn);
            return { reply: furn + ' (' + (f.tier || '?') + ') — ' + (f.perk_text || 'no perk text on file.'), result: this._emptyResult() };
          }
          const armor = this._namedIn(raw, (DB.armors || []).map(a => a.name));
          if (armor) {
            const a = DB.armorByName(armor);
            return { reply: armor + ' — armor ' + (a.armor_value || '?') + '. ' + (a.perk || ((a.perks && a.perks[0]) || '')), result: this._emptyResult() };
          }
          const ship = this._namedIn(raw, (DB.ships || []).map(s => s.name));
          if (ship) {
            const s = DB.shipByName(ship);
            return { reply: ship + ' — ' + (s.class || '') + ' ' + (s.role || '') + '.', result: this._emptyResult() };
          }
        }
      }

      // Nothing matched — let the network error surface instead of guessing.
      return null;
    } catch (e) {
      return null;
    }
  },
};

if (typeof window !== 'undefined') window.AiFallback = AiFallback;
if (typeof module !== 'undefined' && module.exports) module.exports = { AiFallback };
