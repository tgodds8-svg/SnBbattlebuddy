/* SnB Loadouts — DPS & Survivability calculator engine (Pro Edition).
 *
 * HONESTY MODEL:
 * - Armor mitigation curve is UNPUBLISHED. Absolute DPS numbers are
 *   ESTIMATES. Relative comparisons between two loadouts are armor-
 *   independent and much more trustworthy — use compare().
 * - Additive vs multiplicative stacking of % bonuses is UNPUBLISHED.
 *   Every modifier pool has a user-toggleable stacking mode.
 * - Selected Mastery Tree nodes (tree.js) feed into ctx.treeMods
 *   when "Sync Tree Nodes to DPS" is enabled.
 */
'use strict';

const Calc = {

  // Weakpoint bonus from the Tune tab is a pool too (optimizer + UI list it).
  POOLS: ['weaponDamage', 'secondaryDamage', 'reload', 'weakpointBonus'],

  defaultStacking() {
    return { weaponDamage: 'multiplicative', secondaryDamage: 'multiplicative', reload: 'multiplicative' };
  },

  combine(pool, values, mode) {
    if (!values.length) return 1;
    if (mode === 'additive') return 1 + values.reduce((a, b) => a + b, 0);
    return values.reduce((a, b) => a * (1 + b), 1);
  },

  combineReload(values, mode) {
    // Reload values are reductions (0.06 = -6% reload). Additive stacks them
    // as 1 - sum, multiplicative as the product of (1 - v); both clamped to
    // [0.1, 1] so a reload factor can never go zero or negative.
    let f;
    if (mode === 'additive') f = 1 - values.reduce((a, b) => a + b, 0);
    else f = values.reduce((a, b) => a * (1 - b), 1);
    return Math.min(1, Math.max(0.1, f));
  },

  /* Verified Y3S2 furniture modifiers. Keys normalized via DB._resolveKey */
  MOD_TEMPLATES: {
    'leyden vault array': [
      { pool: 'weaponDamage', value: 0.08, appliesTo: 'status:Stormstruck', note: '+8% damage vs Stormstruck targets' },
      { pool: 'reload', value: 0.06, appliesTo: 'status:electric', note: '-6% electric weapon reload' },
    ],
    'copper fastening station': [
      { pool: 'secondaryDamage', value: 0.12, appliesTo: 'status:electric', note: '+12% electric secondary damage' },
    ],
    /* Fixed 2026-12-01: these three were inverted in furniture.json ("Reduces").
       They INCREASE secondary damage by 12% and max range by 8% (range not modeled). */
    'devils concoction': [
      { pool: 'secondaryDamage', value: 0.12, appliesTo: 'status:burning', note: '+12% burning secondary damage' },
    ],
    'expanding corkscrew station': [
      { pool: 'secondaryDamage', value: 0.12, appliesTo: 'status:flooding', note: '+12% flooding secondary damage' },
    ],
    'high-velocity kegs': [
      { pool: 'secondaryDamage', value: 0.12, appliesTo: 'status:piercing', note: '+12% piercing secondary damage' },
    ],
    'ramrod workshop': [
      { pool: 'reload', value: 0.07, appliesTo: 'broadside', note: '-7% broadside reload' },
      { pool: 'secondaryDamage', value: 0.07, appliesTo: 'broadside', note: '+7% broadside secondary damage' },
    ],
    'fuse-fusing station': [
      { pool: 'reload', value: 0.09, appliesTo: 'bow/stern', note: '-9% front/rear reload' },
      { pool: 'secondaryDamage', value: 0.09, appliesTo: 'bow/stern', note: '+9% front/rear secondary damage' },
    ],
    'demi-cannon works i': [
      { pool: 'secondaryDamage', value: 0.19, appliesTo: 'demi-cannon', note: '+19% demi-cannon secondary damage' },
    ],
    'bombard works i': [
      { pool: 'secondaryDamage', value: 0.19, appliesTo: 'bombard', note: '+19% bombard secondary damage' },
    ],
    'culverin works i': [
      { pool: 'secondaryDamage', value: 0.19, appliesTo: 'culverin', note: '+19% culverin secondary damage' },
    ],
    'long gun works i': [
      { pool: 'secondaryDamage', value: 0.19, appliesTo: 'long gun', note: '+19% long gun secondary damage' },
    ],
    'ballista works i': [
      { pool: 'secondaryDamage', value: 0.19, appliesTo: 'ballista', note: '+19% ballista secondary damage' },
    ],
    'mortar works i': [
      { pool: 'secondaryDamage', value: 0.19, appliesTo: 'mortar', note: '+19% mortar secondary damage' },
    ],
    'rocket works i': [
      { pool: 'secondaryDamage', value: 0.19, appliesTo: 'rocket', note: '+19% rocket secondary damage' },
    ],
    'sea fire works i': [
      { pool: 'secondaryDamage', value: 0.19, appliesTo: 'sea fire', note: '+19% sea fire secondary damage' },
    ],
    // Furniture name is "Tuning Station I" (norm -> "tuning station i").
    'tuning station i': [
      { pool: 'secondaryDamage', value: 0.20, appliesTo: 'torpedo', note: '+20% torpedo secondary damage' },
    ],
    // Empirical patch 2026-12-03: furniture modifiers that were missing.
    'charge stores': [
      { pool: 'weaponDamage', value: 0.05, appliesTo: 'status:electric', note: '+5% electric weapon damage' },
    ],
    'bombard menuiserie i': [
      { pool: 'weaponDamage', value: 0.10, appliesTo: 'bombard', note: '+10% bombard weapon damage' },
    ],
    'gunpowder bench i': [
      { pool: 'weaponDamage', value: 0.10, appliesTo: 'status:Ablaze', note: '+10% damage vs Ablaze targets' },
    ],
    'inverted flag rack': [
      { pool: 'weaponDamage', value: 0.14, appliesTo: 'status:Taunted', note: '+14% weapon damage vs Taunted targets' },
    ],
    'royal ramming works': [
      { pool: 'weaponDamage', value: 0.15, appliesTo: 'piercing', note: '+15% piercing weapon damage vs Punctured targets' },
    ],
    'st. elmos chains': [
      { pool: 'weaponDamage', value: 0.50, appliesTo: 'status:electric', note: '+50% electric damage vs Flooded targets' },
    ],
    'gimbal ring stores': [
      { pool: 'weaponDamage', value: 0.15, appliesTo: 'demi-cannon', note: '+5% weapon damage per Demi-Cannon equipped (3x broadside/bow)' },
    ],
    'torpedo works i': [
      { pool: 'secondaryDamage', value: 0.19, appliesTo: 'torpedo', note: '+19% torpedo secondary damage' },
    ],
    'maintained arsenal i': [
      { pool: 'weaponDamage', value: 0.13, appliesTo: 'auxiliary', note: '+13% auxiliary weapon damage' },
    ],
    'front powder kegs i': [
      { pool: 'weaponDamage', value: 0.10, appliesTo: 'bow', note: '+10% front weapon damage' },
    ],
    'port powder kegs i': [
      { pool: 'weaponDamage', value: 0.10, appliesTo: 'broadside_port', note: '+10% port weapon damage' },
    ],
    'starboard powder kegs i': [
      { pool: 'weaponDamage', value: 0.10, appliesTo: 'broadside_starboard', note: '+10% starboard weapon damage' },
    ],
    // NOTE: Atelier de Cuivrage is deliberately NOT modeled here. Its +10%
    // weapon damage only applies above 50% hull and the calculator has no
    // hull state, so applying it unconditionally inflated DPS. It now shows
    // in the "not modeled" furniture notice instead.
    'siphon furnace': [
      { pool: 'weaponDamage', value: 0.10, appliesTo: 'status:Poisoned', note: '+10% toxic weapon damage vs Poisoned' },
    ],
    'stinkpot station': [
      // +8% toxic damage is unconditional. The +12% vs bracing / +10% vs
      // Poisoned lines only apply within 250m and are NOT modeled.
      { pool: 'weaponDamage', value: 0.08, appliesTo: 'status:toxic', note: '+8% toxic damage (conditional +12%/+10% within 250m not modeled)' },
    ],
    'wyrms breath churner': [
      { pool: 'weaponDamage', value: 0.05, appliesTo: 'explosive', note: '+5% explosive weapon damage' },
      { pool: 'secondaryDamage', value: 0.25, appliesTo: 'explosive', note: '+25% explosive secondary damage' },
    ],
    'bilgefire barrels': [
      { pool: 'weaponDamage', value: 0.05, appliesTo: 'broadside', note: '+5% broadside weapon damage' },
      { pool: 'secondaryDamage', value: 0.10, appliesTo: 'broadside', note: '+10% broadside secondary damage' },
    ],
    'drowning cabinet': [
      { pool: 'reload', value: 0.10, appliesTo: 'status:flooding', note: '-10% flooding weapon reload' },
    ],
    'shot carving station': [
      { pool: 'reload', value: 0.05, appliesTo: 'piercing', note: '-5% piercing weapon reload' },
    ],
    'plaguebringers ward': [
      { pool: 'reload', value: 0.07, appliesTo: 'status:toxic', note: '-7% toxic weapon reload' },
      { pool: 'weaponDamage', value: 0.04, appliesTo: 'status:toxic', note: '+4% toxic weapon damage' },
    ],
    'cascade coil bench': [
      { pool: 'weaponDamage', value: 0.13, appliesTo: 'sea fire', note: '+13% sea fire weapon damage' },
      { pool: 'secondaryDamage', value: 0.15, appliesTo: 'sea fire', note: '+15% sea fire secondary damage' },
    ],
    'breechlock furnace': [
      // Perk text: +20% secondary up close, -2% per 50m. Range-scaled at
      // evaluation time (see templateFor): +20% at 0m, +8% at 300m, 0% at 500m+.
      { pool: 'secondaryDamage', rangeScale: { base: 0.20, per50m: 0.02, min: 0 }, appliesTo: 'all', note: '+20% secondary up close, -2% per 50m (range-scaled)' },
    ],
    'organ harvesting station': [
      // The +5% rocket damage per 20% hull missing is NOT modeled (no hull
      // state); only the unconditional +10% secondary / -5% reload lines are.
      { pool: 'secondaryDamage', value: 0.10, appliesTo: 'rocket', note: '+10% rocket secondary damage' },
      { pool: 'reload', value: 0.05, appliesTo: 'rocket', note: '-5% rocket reload' },
    ],
  },

  // Return a copy of the template modifiers for a furniture item (or []).
  // Range-scaled entries (e.g. Breechlock Furnace) are evaluated at the
  // given range in metres (default 300m, the standard engagement range).
  templateFor(furnitureName, rangeM) {
    if (!furnitureName) return [];
    const key = (typeof DB !== 'undefined' && DB._resolveKey)
      ? DB._resolveKey(furnitureName)
      : furnitureName.toLowerCase().replace(/[\u2018\u2019']/g, '').trim();
    const t = this.MOD_TEMPLATES[key];
    if (!t) return [];
    const range = (rangeM == null || isNaN(rangeM)) ? 300 : +rangeM;
    return t.map(m => {
      const out = { ...m };
      if (m.rangeScale) {
        const rs = m.rangeScale;
        out.value = Math.max(rs.min || 0, rs.base - rs.per50m * (range / 50));
        delete out.rangeScale;
      }
      return out;
    });
  },

  modifierMatches(mod, weapon, slotPosition) {
    const t = (mod.appliesTo || 'all').toLowerCase().replace(/-/g, ' ');
    if (t === 'all') return true;
    const wtype = (weapon.type || '').toLowerCase().replace(/-/g, ' ');
    const wfam = (weapon.family || '').toLowerCase().replace(/-/g, ' ');
    const pos = (slotPosition || '').toLowerCase();

    if (t.startsWith('status:')) {
      const want = t.slice(7).trim();
      // Elemental damage ("+8% burning damage") matches the weapon's
      // damage_types; a status name ("vs Stormstruck targets") matches only
      // status_effects. The two must not be conflated: a piercing damage
      // type is not a "piercing" status effect.
      const ELEMENTS = ['electric', 'burning', 'flooding', 'piercing', 'toxic', 'explosive', 'fire', 'basic'];
      if (ELEMENTS.includes(want)) {
        return Object.keys(weapon.damage_types || {})
          .some(k => k.toLowerCase().replace(/-/g, ' ') === want);
      }
      const effects = (weapon.status_effects || []).map(s =>
        (typeof s === 'string' ? s : (s.effect || '')).toLowerCase().replace(/-/g, ' '));
      return effects.some(e => e === want || e.split(' ').includes(want));
    }
    if (t === 'broadside') return pos.startsWith('broadside');
    if (t === 'broadside_port' || t === 'broadside_starboard') return pos === t;
    if (t === 'bow') return pos === 'bow';
    if (t === 'stern') return pos === 'stern';
    if (t === 'bow/stern') return pos === 'bow' || pos === 'stern';
    if (t === 'auxiliary') return pos === 'auxiliary';
    return wtype.includes(t) || wfam.includes(t) || (wtype && t.includes(wtype));
  },

  /* Convert selected Mastery Tree nodes into structured Calc modifiers.
     peak=true: evaluate at MAX Impetus stacks (15 with Battle Tempo) — only
     Heavy Bombardment's max-stack bonus lives here; everything else is the same.
     Returns { mods, ignored, centerFlags }: ignored = selected keys with no
     DPS effect (hull/speed/repair nodes, etc.); centerFlags = center-perk
     nodes found in the selection, so the Tune-tab checkboxes stay in sync
     with what the tree actually has picked. */
  treeModifiers(selectedKeys, peak) {
    const empty = { mods: [], ignored: 0, centerFlags: {} };
    if (!selectedKeys || !selectedKeys.length || typeof DB === 'undefined') return empty;
    const nodes = DB.masteryNodes();
    if (this._treeByKeyNodes !== nodes) {
      this._treeByKey = {};
      nodes.forEach(n => { this._treeByKey[n.key] = n; });
      this._treeByKeyNodes = nodes;
    }
    const byKey = this._treeByKey;
    const mods = [];
    let ignored = 0;
    const centerFlags = {};
    // Exact names only — "Battering Prow" is a different node from "Battering Force".
    const CENTER = {
      'Battering Force': 'batteringForce',
      'Relentless Force': 'relentlessForce',
      'Weakness Finder': 'weaknessFinder',
      'Firepower Order': 'firepowerOrder',
      'Stormblaze Order': 'stormblazeOrder',
      'Mending Order': 'mendingOrder',
      'Battle Tempo': 'battleTempo',
      'Heavy Bombardment': 'heavyBombardment',
      'Impetus Order': 'impetusOrder',
    };
    selectedKeys.forEach(k => {
      const n = byKey[k];
      if (!n) { ignored++; return; }
      const flag = CENTER[n.name];
      if (flag) centerFlags[flag] = true;
      switch (n.name) {
        case 'Enhanced Damage':
          mods.push({ pool: 'weaponDamage', value: 0.10, appliesTo: 'all', src: 'Tree: Enhanced Damage' });
          break;
        case 'Hardened Munitions':
          mods.push({ pool: 'weaponDamage', value: 0.20, appliesTo: 'all', src: 'Tree: Hardened Munitions' });
          break;
        case 'Ready Fire':
          mods.push({ pool: 'reload', value: 0.03, appliesTo: 'all', src: 'Tree: Ready Fire' });
          break;
        case 'Deadeye':
          mods.push({ pool: 'weakpointBonus', value: 0.20, appliesTo: 'all', src: 'Tree: Deadeye' });
          break;
        case 'Precision Shot':
          mods.push({ pool: 'weakpointBonus', value: 0.10, appliesTo: 'long gun', src: 'Tree: Precision Shot' });
          break;
        case 'Precision Bolts':
          mods.push({ pool: 'weakpointBonus', value: 0.20, appliesTo: 'ballista', src: 'Tree: Precision Bolts' });
          break;
        case 'Heavy Shot Lg':
          mods.push({ pool: 'weaponDamage', value: 0.20, appliesTo: 'long gun', src: 'Tree: Heavy Shot Lg' });
          break;
        case 'Long Gun Drills':
          mods.push({ pool: 'reload', value: 0.10, appliesTo: 'long gun', src: 'Tree: Long Gun Drills' });
          break;
        case 'Heavy Shot':
          mods.push({ pool: 'weaponDamage', value: 0.20, appliesTo: 'culverin', src: 'Tree: Heavy Shot' });
          break;
        case 'Heavy Grapeshot':
          mods.push({ pool: 'weaponDamage', value: 0.20, appliesTo: 'demi-cannon', src: 'Tree: Heavy Grapeshot' });
          break;
        case 'Volley Fire':
          mods.push({ pool: 'weaponDamage', value: 0.10, appliesTo: 'demi-cannon', src: 'Tree: Volley Fire' });
          mods.push({ pool: 'weaponDamage', value: 0.10, appliesTo: 'culverin', src: 'Tree: Volley Fire' });
          break;
        case 'Heavy Bolts':
          mods.push({ pool: 'weaponDamage', value: 0.20, appliesTo: 'ballista', src: 'Tree: Heavy Bolts' });
          break;
        case 'Volatile Fuel Sf':
          mods.push({ pool: 'weaponDamage', value: 0.30, appliesTo: 'sea fire', src: 'Tree: Volatile Fuel Sf' });
          break;
        case 'Sea Fire Drills':
          mods.push({ pool: 'reload', value: 0.10, appliesTo: 'sea fire', src: 'Tree: Sea Fire Drills' });
          break;
        case 'Heavy Bombs':
          mods.push({ pool: 'weaponDamage', value: 0.20, appliesTo: 'bombard', src: 'Tree: Heavy Bombs' });
          break;
        case 'Bombard Drills':
          mods.push({ pool: 'reload', value: 0.05, appliesTo: 'bombard', src: 'Tree: Bombard Drills' });
          break;
        case 'Loaded Torpedoes':
          mods.push({ pool: 'weaponDamage', value: 0.20, appliesTo: 'torpedo', src: 'Tree: Loaded Torpedoes' });
          break;
        case 'All Hands On Deck':
          mods.push({ pool: 'weaponDamage', value: 0.10, appliesTo: 'bombard', src: 'Tree: All Hands On Deck' });
          mods.push({ pool: 'weaponDamage', value: 0.10, appliesTo: 'long gun', src: 'Tree: All Hands On Deck' });
          mods.push({ pool: 'weaponDamage', value: 0.10, appliesTo: 'torpedo', src: 'Tree: All Hands On Deck' });
          break;
        case 'Heavy Shells':
          mods.push({ pool: 'weaponDamage', value: 0.30, appliesTo: 'mortar', src: 'Tree: Heavy Shells' });
          break;
        case 'High Yield Mines':
          mods.push({ pool: 'weaponDamage', value: 0.30, appliesTo: 'springloader', src: 'Tree: High Yield Mines' });
          break;
        case 'Heavy Payload':
          mods.push({ pool: 'weaponDamage', value: 0.20, appliesTo: 'rocket', src: 'Tree: Heavy Payload' });
          break;
        case 'Heavy Weaponry':
          mods.push({ pool: 'weaponDamage', value: 0.15, appliesTo: 'mortar', src: 'Tree: Heavy Weaponry' });
          mods.push({ pool: 'weaponDamage', value: 0.15, appliesTo: 'rocket', src: 'Tree: Heavy Weaponry' });
          mods.push({ pool: 'weaponDamage', value: 0.15, appliesTo: 'springloader', src: 'Tree: Heavy Weaponry' });
          break;
        case 'Reactive Compounds':
          mods.push({ pool: 'secondaryDamage', value: 0.20, appliesTo: 'all', src: 'Tree: Reactive Compounds' });
          break;
        case 'Heavy Bombardment':
          // +20% secondary only at MAX Impetus stacks (15 with Battle Tempo) — peak only.
          if (peak) mods.push({ pool: 'secondaryDamage', value: 0.20, appliesTo: 'all', src: 'Tree: Heavy Bombardment (max Impetus stacks)' });
          break;
        default:
          // Nodes with no DPS effect (hull/speed/repair/etc.) — counted, not
          // silently dropped, so the UI can say how many are unmodeled.
          // Center perks are tracked via centerFlags, not counted here.
          if (!flag) ignored++;
      }
    });
    return { mods, ignored, centerFlags };
  },

  rangeMultiplier(weapon, rangeM) {
    const wtype = (weapon.type || '').toLowerCase().replace(/-/g, ' ');
    if (!wtype.includes('demi')) return { mult: 1, note: null };
    const maxR = weapon.range_m || 500;
    if (rangeM <= 120) return { mult: 1, note: null };
    const fall = Math.min(1, (rangeM - 120) / Math.max(1, maxR - 120));
    return { mult: 1 - 0.5 * fall, note: 'demi-cannon falloff (estimated)' };
  },

  statusDps(weapon, assumptions) {
    let dps = 0;
    let stormstruckDps = 0;
    const notes = [];
    const unmodeled = [];
    (weapon.status_effects || []).forEach(s => {
      const eff = (typeof s === 'string' ? s : (s.effect || '')).toLowerCase();
      if (eff.includes('stormstruck')) {
        // Stormstruck ticks are per-LOADOUT, not per weapon: every electric
        // weapon in the build feeds the same DoT. Compute it here so the
        // number lives in one place, but return it separately — loadoutDps
        // adds it exactly once. (It used to be counted once per weapon,
        // phantom-adding ~15k DPS on a 5-gun electric build.)
        const arcs = assumptions.stormstruckArcs != null ? assumptions.stormstruckArcs : 2;
        stormstruckDps = Math.max(stormstruckDps, 1000 / 3 + Math.min(4, arcs) * (2000 / 3));
        notes.push('Stormstruck DoT counted once per loadout (shared across weapons)');
      } else if (eff) {
        unmodeled.push(typeof s === 'string' ? s : s.effect);
      }
    });
    if (unmodeled.length) notes.push('Unmodeled status: ' + unmodeled.join(', ') + ' (no published tick values)');
    if (assumptions.extraStatusDps) {
      dps += assumptions.extraStatusDps;
      notes.push('User-assumed status DPS included');
    }
    return { dps, stormstruckDps, notes };
  },

  weaponDps(slot, ctx) {
    if (!slot || !slot.weapon) return null;
    ctx = ctx || {};
    ctx.assumptions = ctx.assumptions || {};
    const weapon = slot.weapon;
    const notes = [];
    let estimated = !!weapon.estimated;

    const asc = slot.ascension || {};
    // Strict empirical rule (patch 2026-12-03): unpublished base stats are
    // never invented — a weapon with no published damage or reload returns
    // a null-DPS row instead of a fabricated number.
    if (typeof weapon.damage_per_shot !== 'number' || typeof weapon.reload_time_s !== 'number') {
      if (weapon.damage_per_shot == null) notes.push('Base damage unpublished in game');
      if (weapon.reload_time_s == null) notes.push('Reload time unpublished in game');
      return {
        name: weapon.name,
        position: slot.position,
        tier: asc.tier || 'none',
        volleyDamage: null,
        cycle: null,
        hitDps: null,
        statusDps: 0,
        stormstruckDps: 0,
        dps: null,
        estimated: true,
        unverified: true,
        notes,
      };
    }
    const baseDamage = weapon.damage_per_shot + (asc.flat || 0);

    const pools = { weaponDamage: [], secondaryDamage: [], reload: [] };
    let extraWpBonus = 0;

    const pushMod = (pool, value) => {
      if (!value) return;
      if (pool === 'weakpointBonus') { extraWpBonus += value; return; }
      if (pools[pool]) pools[pool].push(value);
    };

    (ctx.furnitureMods || []).forEach(m => {
      if (this.modifierMatches(m, weapon, slot.position)) pushMod(m.pool, m.value);
    });
    (ctx.treeMods || []).forEach(m => {
      if (this.modifierMatches(m, weapon, slot.position)) pushMod(m.pool, m.value);
    });
    if (asc.pct) pushMod('weaponDamage', asc.pct);

    if (ctx.mastery && ctx.mastery.relentlessForce) {
      const uptime = ctx.assumptions.impetusUptime != null ? ctx.assumptions.impetusUptime : 0.5;
      pushMod('weaponDamage', 0.15 * uptime);
      notes.push('Relentless Force @ ' + Math.round(uptime * 100) + '% uptime (estimated)');
      estimated = true;
    } else if (ctx.mastery && ctx.mastery.batteringForce) {
      // T10 alternative to Relentless Force — mutually exclusive in the tree,
      // so only one of the two can ever apply. If both flags are ever set,
      // Relentless wins (they can never both be active in-game).
      const uptime = ctx.assumptions.impetusUptime != null ? ctx.assumptions.impetusUptime : 0.5;
      pushMod('weaponDamage', 0.50 * uptime);
      notes.push('Battering Force @ ' + Math.round(uptime * 100) + '% uptime (estimated)');
      estimated = true;
    }
    (ctx.buffMods || []).forEach(m => {
      if (this.modifierMatches(m, weapon, slot.position)) pushMod(m.pool, m.value);
    });
    (slot.customMods || []).forEach(m => pushMod(m.pool, m.value));

    const stacking = ctx.stacking || this.defaultStacking();
    const dmgMult = this.combine('weaponDamage', pools.weaponDamage, stacking.weaponDamage);
    const secMult = this.combine('secondaryDamage', pools.secondaryDamage, stacking.secondaryDamage);

    // Secondary-damage share is a HEURISTIC, not a published split: the data
    // lists damage by type, not by "weapon vs secondary" bucket, so we assume
    // the elemental share of base damage is the secondary share. Any figure
    // that uses it is an estimate.
    let effectiveMult = dmgMult;
    if (secMult > 1 && weapon.damage_types) {
      const dt = weapon.damage_types;
      const elemSum = Object.entries(dt)
        .filter(([k, v]) => k !== 'basic' && typeof v === 'number')
        .reduce((a, [, v]) => a + v, 0);
      if (elemSum > 0 && baseDamage > 0) {
        const secShare = Math.min(1, elemSum / baseDamage);
        effectiveMult = dmgMult * (1 + secShare * (secMult - 1));
        estimated = true;
      }
    }

    // Reload reductions stack through combineReload() like the other pools
    // and are clamped to [0.1, 1] — a negative reload factor is nonsense.
    const reloadFactor = this.combineReload(pools.reload, stacking.reload);

    const reload = weapon.reload_time_s;
    const shots = slot.shotsPerVolley || 1;
    const cycle = reload * reloadFactor;

    let wpRate = (ctx.assumptions.weakpointRate || 0) / 100;
    if (ctx.mastery && ctx.mastery.weaknessFinder) {
      const uptime = ctx.assumptions.impetusUptime != null ? ctx.assumptions.impetusUptime : 0.5;
      wpRate += 0.20 * uptime;
      notes.push('Weakness Finder conversion included (estimated)');
      estimated = true;
    }
    if (ctx.mastery && ctx.mastery.firepowerOrder) {
      const fpo = ctx.assumptions.firepowerOrderUptime != null ? ctx.assumptions.firepowerOrderUptime : 0.15;
      wpRate = wpRate + (1 - wpRate) * fpo;
      notes.push('Firepower Order window included (estimated)');
      estimated = true;
    }
    // A 0% weakpoint bonus is a real choice, not a missing value.
    const wpBonus = ((ctx.assumptions.weakpointBonus != null ? ctx.assumptions.weakpointBonus : 50) / 100) + extraWpBonus;
    const wpMult = 1 + Math.min(1, wpRate) * wpBonus;

    const range = ctx.assumptions.rangeM != null ? ctx.assumptions.rangeM : 300;
    const { mult: rangeMult, note: rangeNote } = this.rangeMultiplier(weapon, range);
    if (rangeNote) { notes.push(rangeNote); estimated = true; }

    const volleyDamage = baseDamage * shots * effectiveMult * wpMult * rangeMult;
    const hitDps = volleyDamage / Math.max(0.1, cycle);

    const st = this.statusDps(weapon, {
      stormstruckArcs: ctx.assumptions.stormstruckArcs,
      extraStatusDps: slot.extraStatusDps || 0,
    });
    st.notes.forEach(n => notes.push(n));
    if (st.notes.some(n => n.startsWith('Unmodeled'))) estimated = true;
    // Stormstruck DoT is counted once per loadout (see loadoutDps), never
    // per weapon — but a weapon that feeds it still makes the figure an
    // estimate, since the ticks assume the DoT stays up.
    if (st.stormstruckDps > 0) estimated = true;

    const totalDps = hitDps + st.dps;
    return {
      name: weapon.name,
      position: slot.position,
      tier: asc.tier || 'none',
      volleyDamage: Math.round(volleyDamage),
      cycle: +cycle.toFixed(2),
      hitDps: Math.round(hitDps),
      statusDps: Math.round(st.dps),
      stormstruckDps: Math.round(st.stormstruckDps),
      dps: Math.round(totalDps),
      estimated,
      notes,
    };
  },

  loadoutDps(loadout, ctx) {
    if (!loadout) return null;
    ctx = ctx || {};
    ctx.assumptions = ctx.assumptions || {};
    const rangeM = ctx.assumptions.rangeM != null ? ctx.assumptions.rangeM : 300;
    const furnitureMods = [];
    const unparsed = [];
    (loadout.furniture || []).forEach(f => {
      if (!f.item) return;
      const tmpl = this.templateFor(f.item.name, rangeM);
      tmpl.forEach(m => furnitureMods.push({ ...m, src: f.item.name }));
      (f.customMods || []).forEach(m => furnitureMods.push({ ...m, src: f.item.name + ' (custom)' }));
      if (!tmpl.length && !(f.customMods || []).length) {
        unparsed.push(f.item.name);
      }
    });

    const treeRes = (ctx.includeTree && ctx.treeKeys)
      ? this.treeModifiers(ctx.treeKeys, false)
      : { mods: [], ignored: 0, centerFlags: {} };
    const treeMods = treeRes.mods;
    // Center-perk nodes picked in the tree set the mastery flags, so the
    // Tune-tab checkboxes and the tree stay in sync either way (the tree
    // wins when they disagree — it is what the player actually owns).
    const treeMastery = { ...(ctx.mastery || {}), ...treeRes.centerFlags };
    const fullCtx = { ...ctx, mastery: treeMastery, furnitureMods, treeMods };

    const slots = (loadout.weaponSlots || []).filter(s => s.weapon);
    const weapons = slots.map(s => this.weaponDps(s, fullCtx)).filter(Boolean);

    // Stormstruck DoT is shared across the whole loadout: take the largest
    // per-weapon figure (the ticks are identical per weapon — same arcs
    // assumption) and add it exactly once.
    const stormstruckDps = Math.max(0, ...weapons.map(w => w.stormstruckDps || 0));
    const sustained = weapons.reduce((a, w) => a + w.dps, 0) + stormstruckDps;
    const alpha = weapons
      .filter(w => (w.position || '').toLowerCase().startsWith('broadside'))
      .reduce((a, w) => a + w.volleyDamage, 0);

    /* Stock Sustained DPS / Stock Alpha: pure base numbers — damage_per_shot
       and reload only. No furniture, tree, mastery, ascension, weakpoint or
       range effects. This is the "what does the gun do naked" figure, so buffed
       numbers can never inflate it. */
    const stockNotes = [];
    const stock = slots.map(s => {
      const w = s.weapon;
      const base = w.damage_per_shot || 0;
      const reload = w.reload_time_s;
      if (w.damage_per_shot == null) stockNotes.push(w.name + ': base damage unpublished — stock DPS excludes it');
      if (!reload) stockNotes.push(w.name + ': reload unpublished — stock DPS excludes it');
      const shots = s.shotsPerVolley || 1;
      const dps = (base && reload) ? (base * shots) / Math.max(0.1, reload) : 0;
      return { position: s.position, dps, alpha: base * shots };
    });
    const stockSustainedDps = Math.round(stock.reduce((a, s) => a + s.dps, 0));
    const stockAlpha = Math.round(stock
      .filter(s => (s.position || '').toLowerCase().startsWith('broadside'))
      .reduce((a, s) => a + s.alpha, 0));

    /* Peak Buffed Alpha: the broadside volley with everything firing at once —
       Impetus center perks live (Relentless/Battering + Weakness Finder +
       Firepower Order, 100% uptime), max Impetus stacks (15 with Battle Tempo,
       so Heavy Bombardment's +20% secondary applies), point-blank range (no
       demi-cannon falloff). Stormblaze Order's burst (150% max hull) is AoE, not
       volley damage, and is NOT included. */
    const peakTreeRes = (ctx.includeTree && ctx.treeKeys)
      ? this.treeModifiers(ctx.treeKeys, true)
      : { mods: [], ignored: 0, centerFlags: {} };
    // Peak assumes the Impetus center perks are live. The old code only
    // applied them when the user had ticked the Tune-tab boxes, so Peak was
    // really just "a buffed volley" unless the boxes were set.
    const peakMastery = {
      ...treeMastery,
      ...peakTreeRes.centerFlags,
      weaknessFinder: true,
      firepowerOrder: true,
    };
    if (!peakMastery.batteringForce) peakMastery.relentlessForce = true;
    // Furniture mods are re-evaluated at peak range (120m): range-scaled
    // entries like Breechlock Furnace are worth more up close.
    const peakFurnitureMods = [];
    (loadout.furniture || []).forEach(f => {
      if (!f.item) return;
      const tmpl = this.templateFor(f.item.name, 120);
      tmpl.forEach(m => peakFurnitureMods.push({ ...m, src: f.item.name }));
      (f.customMods || []).forEach(m => peakFurnitureMods.push({ ...m, src: f.item.name + ' (custom)' }));
    });
    const peakCtx = {
      ...fullCtx,
      treeMods: peakTreeRes.mods,
      furnitureMods: peakFurnitureMods,
      mastery: peakMastery,
      assumptions: { ...(fullCtx.assumptions || {}), impetusUptime: 1, firepowerOrderUptime: 1, rangeM: 120 },
    };
    const peakAlpha = Math.round(slots
      .filter(s => (s.position || '').toLowerCase().startsWith('broadside'))
      .map(s => this.weaponDps(s, peakCtx))
      .filter(Boolean)
      .reduce((a, w) => a + w.volleyDamage, 0));

    return {
      weapons,
      sustainedDps: Math.round(sustained),
      broadsideAlpha: Math.round(alpha),
      stockSustainedDps,
      stockAlpha,
      peakAlpha,
      stockNotes,
      peakNotes: [
        'Peak assumes Impetus center perks live (Relentless/Battering + Weakness Finder + Firepower Order), max stacks (15 with Battle Tempo), point-blank range.',
        'Stormblaze Order burst (150% max hull) not included.',
      ],
      estimated: weapons.some(w => w.estimated),
      hasUnverified: weapons.some(w => w.unverified),
      unparsedFurniture: unparsed,
      stormstruckDps: Math.round(stormstruckDps),
      treeActiveCount: treeMods.length,
      treeSelectedCount: (ctx.includeTree && ctx.treeKeys) ? ctx.treeKeys.length : 0,
      treeIgnoredCount: treeRes.ignored,
    };
  },

  armorSummary(ship, armor, furnitureList) {
    if (!ship) return null;
    let hull = ship.hull || 0;
    let armorVal = (armor && armor.armor_value) || ship.armor || 0;
    let hullPct = 0;
    let armorPct = 0;
    let flatArmor = 0;

    // Perk text is scanned with GLOBAL regexes (all matches, not just the
    // first) and decimal percents. Limitation, stated plainly: conditional
    // lines ("while trimming", "above 50% hull") are counted as written —
    // the calculator has no state for those conditions.
    (furnitureList || []).forEach(f => {
      const txt = (f && f.item && f.item.perk_text) || '';
      let m;
      const hullRe = /increases? max hull (?:health )?by ([\d.]+)%/gi;
      while ((m = hullRe.exec(txt))) hullPct += parseFloat(m[1]) / 100;
      const armorPctRe = /increases? armor rating(?: of equipped armor)? by ([\d.]+)%/gi;
      while ((m = armorPctRe.exec(txt))) armorPct += parseFloat(m[1]) / 100;
      const armorPctShortRe = /\+([\d.]+)% (?:equipped )?armor rating/gi;
      while ((m = armorPctShortRe.exec(txt))) armorPct += parseFloat(m[1]) / 100;
      const armorFlatRe = /increases? armor rating by (\d+)(?!%)/gi;
      while ((m = armorFlatRe.exec(txt))) flatArmor += parseInt(m[1], 10);
    });

    const totalHull = hull ? Math.round(hull * (1 + hullPct)) : null;
    const totalArmor = armorVal ? Math.round(armorVal * (1 + armorPct) + flatArmor) : null;
    const mitigation = (armor && armor.damage_mitigation) || {};

    return {
      shipName: ship.name,
      armorName: armor ? armor.name : null,
      baseHull: hull || null,
      totalHull,
      baseArmor: armorVal || null,
      totalArmor,
      hullPct,
      armorPct,
      flatArmor,
      mitigation,
    };
  },

  compare(a, b, ctx) {
    const ra = this.loadoutDps(a, ctx);
    const rb = this.loadoutDps(b, ctx);
    // No baseline (y === 0) with a real value (x !== 0) is an infinite
    // delta, not 0% — return null so the UI can show "—" instead of "+0%".
    const pct = (x, y) => (y ? ((x - y) / y) * 100 : (x !== 0 ? null : 0));
    const fmtPct = v => (v == null ? null : +v.toFixed(1));
    return {
      a: { name: a.name, sustainedDps: ra.sustainedDps, broadsideAlpha: ra.broadsideAlpha },
      b: { name: b.name, sustainedDps: rb.sustainedDps, broadsideAlpha: rb.broadsideAlpha },
      sustainedDeltaPct: fmtPct(pct(ra.sustainedDps, rb.sustainedDps)),
      alphaDeltaPct: fmtPct(pct(ra.broadsideAlpha, rb.broadsideAlpha)),
    };
  },
};
