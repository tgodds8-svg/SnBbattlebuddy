/* SnB Loadouts — loadout optimizer ("the machine") & Flagship Presets. */
'use strict';

const Optimizer = {

  ENEMIES: {
    'open-seas': {
      name: 'Open Seas (PvE)', icon: '🌊',
      archetypes: ['electric', 'explosive', 'fire'],
      note: 'General PvE. Electric brings published Stormstruck ticks; explosive and fire bring heavy AoE.',
    },
    'la-peste': {
      name: 'La Peste', icon: '☠️',
      archetypes: ['electric', 'explosive', 'piercing'],
      note: 'No published weakness data for La Peste — optimizing for raw DPS with status coverage.',
    },
    'maelstrom': {
      name: 'Maelstrom', icon: '🌀',
      archetypes: ['electric', 'explosive', 'flooding'],
      note: 'No published weakness data for the Maelstrom — optimizing for raw DPS with status coverage.',
    },
    'kraken': {
      name: 'Kraken', icon: '🐙',
      archetypes: ['electric', 'explosive', 'flooding'],
      note: 'No published weakness data for the Kraken — optimizing for raw DPS with status coverage, same as La Peste and Maelstrom.',
    },
    'pvp': {
      name: 'PvP Helm Wager / Cutthroat', icon: '⚔️',
      archetypes: ['tearing', 'explosive', 'electric'],
      note: 'Players dodge and repair. Tearing wrecks sails (slows escapes); alpha burst punishes mistakes.',
    },
  },

  OBJECTIVES: {
    'dps': {
      name: 'Sustained DPS Race', icon: '🔥',
      note: 'Maximum damage over time. Best for grinding and boss fights.',
    },
    'alpha': {
      name: 'Alpha Broadside Strike', icon: '💥',
      note: 'Biggest single broadside dump. Best for ambushes and PvP punishes.',
    },
    'survive': {
      name: 'Outlast & Tank', icon: '🛡️',
      note: 'Stay afloat first, kill second. Repair furniture + heavy armor.',
    },
    'speed': {
      name: 'Pursuit & Ramming', icon: '💨',
      note: 'Speed and positioning. Sailing furniture first; guns stay honest.',
    },
  },

  CURATED_MAJORS: {
    electric: "St. Elmo's Chains",
    explosive: "Wyrms' Breath Churner",
    flooding: 'Drowning Cabinet',
    fire: 'HELLSHOT SMITHY',
    piercing: 'Shot Carving Station',
    tearing: 'Megaphone',
    toxic: 'Stinkpot Station',
    support: 'First Aid Station',
    general: 'Megaphone',
  },

  PRESETS: [
    {
      id: 'flagship-brig-ram',
      name: 'In Too Deep — Brigantine Ram',
      tagline: 'Brigantine · Flooding Ram & Hit-and-Run',
      ship: 'Brigantine',
      armor: 'Leviathan',
      weapons: [
        { position: 'bow', name: 'The Drowned One' },
        { position: 'broadside_port', name: 'Carronade' },
        { position: 'broadside_starboard', name: 'Carronade' },
        { position: 'stern', name: 'Carronade' },
        { position: 'auxiliary', name: 'De Breker' },
      ],
      furniture: {
        major: 'Drowning Cabinet',
        minors: ['Trunnion Furnace', 'BREECHLOCK FURNACE', 'COUNTERTHRUST LOCKER', 'Caustic Spall Station', 'Beam Supports'],
      },
      why: 'The ram is the primary weapon here: Counterthrust Locker grants +300% acceleration for 5s after ramming to disengage cleanly while Drowned One and Carronades punish Flooded targets with severe damage.',
    },
    {
      id: 'flagship-junk-fire',
      name: 'Relentless — Junk Inferno',
      tagline: 'Junk · Sustained Fire & Ablaze Spread',
      ship: 'Junk',
      armor: 'Phoenix Crest',
      weapons: [
        { position: 'bow', name: 'Nashkar' },
        { position: 'broadside_port', name: 'Phoenix Talons' },
        { position: 'broadside_starboard', name: 'Phoenix Talons' },
        { position: 'stern', name: 'Hellepoort' },
        { position: 'auxiliary', name: 'Infernal Maw' },
      ],
      furniture: { major: 'HELLSHOT SMITHY', minors: ['Sea Fire Works I', 'Volatile Fuel I', 'Sticky Fuel Station I', 'Gunpowder Bench I', 'Beam Supports'] },
      why: 'Hellshot Smithy applies Charred on heavy burning hits (+30% burning damage taken) and spreads fire across nearby hulls. Nashkar and Hellepoort sustain hull health through lifesteal while Phoenix Talons stack Ablaze.',
    },
    {
      id: 'flagship-frigate-taunt',
      name: 'Iron Bastion — Frigate Taunt Loop',
      tagline: 'Frigate · Non-Electric Tank & Weakpoint Control',
      ship: 'Frigate',
      armor: 'Royal Custodian',
      weapons: [
        { position: 'bow', name: 'Lange Kartouwe' },
        { position: 'broadside_port', name: 'Faule Ilse' },
        { position: 'broadside_starboard', name: 'Faule Ilse' },
        { position: 'stern', name: "Urban's Great Gun" },
        { position: 'auxiliary', name: 'Infernal Maw' },
      ],
      furniture: {
        major: 'Shot Carving Station',
        minors: ['Beam Supports', 'Decoy Deck', 'Maintained Arsenal I', 'Accelerated Gunrail Smithy', 'Inverted Flag Rack'],
      },
      why: 'Built for shock-resistant encounters: Lange Kartouwe triggers guaranteed 7,500 delayed explosions on weakpoint hits to feed Shot Carving Station’s Taunting Charge, while Faule Ilse shreds weakpoints.',
    },
    {
      id: 'flagship-frigate-electric',
      name: 'Tempest — Frigate Electric Storm',
      tagline: 'Frigate · Stormstruck Chain Lightning',
      ship: 'Frigate',
      armor: 'Living Bastion',
      weapons: [
        { position: 'bow', name: 'Divine Thunder' },
        { position: 'broadside_port', name: 'Thunder Dragon Cannon' },
        { position: 'broadside_starboard', name: 'Thunder Dragon Cannon' },
        { position: 'stern', name: 'Divine Thunder' },
        { position: 'auxiliary', name: 'Infernal Maw' },
      ],
      furniture: {
        major: "St. Elmo's Chains",
        minors: ['Leyden Vault Array', 'Cannonball Charging Station', 'Copper Fastening Station'],
      },
      why: 'Thunder Dragon Cannons apply Stormstruck across broadsides while Leyden Vault Array adds +8% damage vs Stormstruck targets and -6% electric reload. St. Elmo’s Chains arcs lightning to nearby ships off Flooded targets.',
    },
    {
      id: 'flagship-garuda-loop',
      name: 'Sharpshooter — Garuda Weakpoint Loop',
      tagline: 'Garuda · Long-Range Piercing & Taunt Control',
      ship: 'Garuda',
      armor: 'Crimson Lotus',
      weapons: [
        { position: 'bow', name: 'Lange Kartouwe' },
        { position: 'broadside_port', name: 'Faule Ilse' },
        { position: 'broadside_starboard', name: 'Phoenix Talons' },
        { position: 'stern', name: "Urban's Great Gun" },
        { position: 'auxiliary', name: 'Infernal Maw' },
      ],
      furniture: {
        major: 'Shot Carving Station',
        minors: ['Beam Supports', 'Decoy Deck', 'Maintained Arsenal I', 'Accelerated Gunrail Smithy', 'Inverted Flag Rack'],
      },
      why: 'Pairs Garuda’s Deadeye range scaling with Lange Kartouwe weakpoint explosions and Faule Ilse ricochets, keeping targets Taunted for +14% bonus damage via Inverted Flag Rack.',
    },
    {
      id: 'flagship-galleon-maw',
      name: 'Hellfire — Galleon Minefield & Broadside',
      tagline: 'Galleon · Buoy Saturation & Heavy Broadside',
      ship: 'Galleon',
      armor: 'Living Bastion',
      weapons: [
        { position: 'bow', name: 'Fire Long Gun III' },
        { position: 'broadside_port', name: 'Faule Ilse' },
        { position: 'broadside_starboard', name: 'Faule Ilse' },
        { position: 'stern', name: 'Fire Long Gun III' },
        { position: 'auxiliary', name: 'Infernal Maw' },
      ],
      furniture: {
        major: 'Buoy Locker I',
        minors: ['Sea Fire Works I', 'BREECHLOCK FURNACE'],
      },
      why: 'Buoy Locker I saturates the water with Infernal Maw Sea Fire Mines while 17-gun Faule Ilse broadsides shred hulls at close range.',
    },
  ],

  scoreCtx(mastery) {
    return {
      stacking: Calc.defaultStacking(),
      mastery: mastery || {},
      assumptions: {
        rangeM: 300,
        weakpointRate: 20,
        weakpointBonus: 50,
        impetusUptime: 0.5,
        firepowerOrderUptime: 0.15,
        stormstruckArcs: 2,
      },
    };
  },

  weaponScore(weapon, position, ctx) {
    const r = Calc.weaponDps(
      { weapon, position, shotsPerVolley: 1, ascension: { tier: 'none', flat: 0, pct: 0 } },
      ctx
    );
    return r.dps;
  },

  // True when the item is on the user's exclusion list.
  _isExcluded(item, exclude) {
    return !!exclude && !!item && exclude.has((item.name || '').toLowerCase());
  },

  pickWeapons(ship, archetype, ctx, objective, includeEstimated, exclude) {
    const rangeM = (ctx.assumptions && ctx.assumptions.rangeM) || 300;
    const slots = DB.slotsForShip(ship);
    const warnings = [];
    // Corvette's data says its dual aux stations are mirrored and only one
    // fires — picking for both would double-count the same weapon's DPS.
    const auxFiresOnce = (ship.weapon_slots || []).some(ws =>
      (ws.position || '').toLowerCase() === 'auxiliary' && /one fires/i.test(ws.notes || ''));
    let auxPicked = false;
    const picks = [];
    slots.forEach(s => {
      if (s.position === 'auxiliary' && auxFiresOnce) {
        if (auxPicked) return;
        auxPicked = true;
      }
      // Strict empirical filter (patch 2026-12-03): candidates must have
      // published damage, reload AND range — no invented 9999m fallback.
      let cands = DB.weaponsForSlot(s.position)
        .filter(w => typeof w.damage_per_shot === 'number' && w.damage_per_shot > 0)
        .filter(w => typeof w.reload_time_s === 'number' && w.reload_time_s > 0)
        .filter(w => typeof w.range_m === 'number' && w.range_m >= rangeM)
        .filter(w => includeEstimated || !w.estimated)
        .filter(w => !this._isExcluded(w, exclude));

      let fallbackNote = null;
      if (archetype !== 'general') {
        const strict = cands.filter(w => Archetypes.weaponArchetypes(w).includes(archetype));
        const withGeneral = cands.filter(w => {
          const a = Archetypes.weaponArchetypes(w);
          return a.includes(archetype) || a.includes('general');
        });
        if (strict.length >= 2) cands = strict;
        else if (withGeneral.length >= 2) {
          cands = withGeneral;
          fallbackNote = strict.length === 1
            ? `Only one ${archetype} weapon fits the ${s.position} slot at ${rangeM}m — general weapons included.`
            : `No ${archetype} weapons fit the ${s.position} slot at ${rangeM}m — general weapons included.`;
        } else {
          fallbackNote = `No ${archetype} weapons fit the ${s.position} slot at ${rangeM}m — showing any weapon that fits.`;
        }
      }

      let best = null;
      cands.forEach(w => {
        const score = this.weaponScore(w, s.position, ctx);
        const finalScore = (objective === 'alpha' && s.position.toLowerCase().startsWith('broadside'))
          ? (w.damage_per_shot || 0)
          : score;
        if (!best || finalScore > best.score) best = { position: s.position, index: s.index || 0, weapon: w, score: finalScore };
      });
      if (!best) {
        warnings.push(`No weapon fits the ${s.position} slot at ${rangeM}m — left empty.`);
        return;
      }
      if (fallbackNote) warnings.push(fallbackNote);
      picks.push(best);
    });
    return { picks, warnings };
  },

  pickMajor(archetype, exclude) {
    const curated = this.CURATED_MAJORS[archetype];
    if (curated) {
      const item = DB.furnitureByName(curated);
      if (item && !this._isExcluded(item, exclude)) return item;
    }
    const cands = DB.furniture.filter(f => (f.tier || '').toLowerCase() === 'major')
      .filter(f => !this._isExcluded(f, exclude));
    const scored = cands.map(f => {
      const arch = Archetypes.furnitureArchetypes(f);
      const tmpl = Calc.templateFor(f.name);
      return {
        item: f,
        score: (arch.includes(archetype) ? 3 : 0) + (tmpl.length > 0 ? 2 : 0) + (f.verified_from_gameplay ? 1 : 0),
      };
    }).filter(s => s.score > 0);
    // Deterministic tie-break: equal scores always resolve the same way.
    scored.sort((a, b) => (b.score - a.score) || a.item.name.localeCompare(b.item.name));
    return scored.length ? scored[0].item : null;
  },

  pickMinors(weapons, archetype, count, exclude) {
    const cands = DB.furniture.filter(f => (f.tier || '').toLowerCase() !== 'major')
      .filter(f => !this._isExcluded(f, exclude));
    const scored = cands.map(f => {
      const tmpl = Calc.templateFor(f.name);
      let value = 0;
      // Each template mod counts once, at its single largest weapon hit —
      // summing the same mod across every weapon let a mediocre mod that
      // touches five guns beat a strong mod that transforms one.
      tmpl.forEach(m => {
        if (weapons.some(w => Calc.modifierMatches(m, w.weapon, w.position))) value += m.value;
      });
      const arch = Archetypes.furnitureArchetypes(f);
      if (arch.includes(archetype)) value += 0.05;
      return { item: f, value, hasTemplate: tmpl.length > 0 };
    });
    // Deterministic tie-break: equal scores always resolve the same way.
    scored.sort((a, b) => (b.value - a.value) || a.item.name.localeCompare(b.item.name));
    return scored.slice(0, count);
  },

  toLoadout(shipName, weaponPicks, major, minors, label, armorItem) {
    const ship = DB.shipByName(shipName);
    return {
      name: label,
      shipName,
      armor: armorItem || null,
      weaponSlots: weaponPicks.map(p => ({
        position: p.position,
        index: p.index || 0,
        weapon: p.weapon,
        shotsPerVolley: DB.defaultVolleyFor(ship, p.position),
        ascension: { tier: 'none', flat: 0, pct: 0 },
        customMods: [],
        extraStatusDps: 0,
      })),
      furniture: [
        { kind: 'major', item: major, customMods: [] },
        ...minors.map(m => ({ kind: 'minor', item: m.item, customMods: [] })),
      ],
      minorSlots: minors.length,
    };
  },

  explain(loadout, archetype, enemy, objective, result) {
    const lines = [];
    const meta = Archetypes.META[archetype] || Archetypes.META.general;
    lines.push(`${meta.icon} <strong>${meta.name} core</strong> — ${meta.blurb}.`);

    const synergies = [];
    (loadout.furniture || []).forEach(f => {
      if (!f.item) return;
      Calc.templateFor(f.item.name).forEach(m => {
        const helped = (loadout.weaponSlots || []).filter(s =>
          s.weapon && Calc.modifierMatches(m, s.weapon, s.position));
        if (helped.length) {
          const names = [...new Set(helped.map(s => s.weapon.name))];
          synergies.push(`<strong>${this._esc(f.item.name)}</strong>: ${this._esc(m.note)} → ${names.map(this._esc).join(', ')}`);
        }
      });
    });
    if (synergies.length) {
      lines.push('Synergies at work:<ul>' + synergies.map(s => `<li>${s}</li>`).join('') + '</ul>');
    }

    const ship = DB.shipByName(loadout.shipName);
    if (ship && ship.ship_perks && ship.ship_perks.length) {
      lines.push('Ship perks: ' + ship.ship_perks.map(p => `<strong>${this._esc(p.name)}</strong>`).join(', ') + '.');
    }

    const caveats = [];
    if (result.estimated) caveats.push('contains community-estimated stats');
    if (result.unparsedFurniture && result.unparsedFurniture.length) {
      caveats.push('utility/unparsed furniture: ' + result.unparsedFurniture.map(this._esc).join(', '));
    }
    caveats.push('armor mitigation curve is unpublished — relative rankings are the strongest signal');
    if (enemy.note) caveats.push(this._esc(enemy.note));
    lines.push('<span class="why-caveat">Notes: ' + caveats.join(' · ') + '.</span>');

    return lines.join('<br>');
  },

  _esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  },

  optimize(shipName, enemyId, objectiveId, opts) {
    opts = opts || {};
    const ship = DB.shipByName(shipName);
    if (!ship) return { error: 'Unknown ship: ' + shipName };
    const enemy = this.ENEMIES[enemyId] || this.ENEMIES['open-seas'];
    const objective = this.OBJECTIVES[objectiveId] || this.OBJECTIVES['dps'];
    const ctx = this.scoreCtx(opts.mastery);
    if (opts.rangeM) ctx.assumptions.rangeM = opts.rangeM;
    const includeEstimated = !!opts.includeEstimated;
    // "I don't have that" filter (plan §3, wired 2026-11-26): item names the
    // user excluded. Threaded through every pick below — an excluded item can
    // never come back as a weapon, major, minor, armor, or hardcoded fallback.
    const exclude = new Set((opts.exclude || []).filter(x => typeof x === 'string').map(x => x.toLowerCase()));

    let archetypes = [...enemy.archetypes];
    if (objectiveId === 'survive') archetypes = ['support', ...archetypes];
    if (objectiveId === 'speed') archetypes = ['general', ...archetypes];
    archetypes = [...new Set(archetypes)].slice(0, 3);

    // A furniture total of 0 is real (Dhow: no furniture at all) — only
    // null/undefined falls back to 4 minors. Ships with an unpublished slot
    // count are flagged in the warnings.
    const furnTotal = ship.furniture_slots && ship.furniture_slots.total;
    const minorCount = furnTotal != null ? Math.max(0, furnTotal - 1) : 4;
    const warnings = [];
    if (furnTotal == null) warnings.push('Furniture slot count unpublished for ' + shipName + ' — assuming 1 major + 4 minors.');
    if (!DB.slotsForShip(ship).length) warnings.push('Weapon layout unpublished for ' + shipName + ' — no weapons picked.');

    const results = archetypes.map(arch => {
      const { picks: weaponPicks, warnings: pickWarnings } = this.pickWeapons(ship, arch, ctx, objectiveId, includeEstimated, exclude);
      const allWarnings = [...warnings, ...pickWarnings];
      let major, minors, furnNote = null;
      let armorPick = DB.armorByName('Leviathan');
      if (this._isExcluded(armorPick, exclude)) armorPick = DB.armorByName('Black Prince');
      if (this._isExcluded(armorPick, exclude)) armorPick = null;
      if (objectiveId === 'survive') {
        major = DB.furnitureByName('First Aid Station');
        if (!major || this._isExcluded(major, exclude)) major = this.pickMajor('support', exclude);
        minors = this.pickMinors(weaponPicks, 'support', minorCount, exclude);
        const survArmor = DB.armorByName('Ouroboros');
        const survArmor2 = DB.armorByName('Living Bastion');
        armorPick = (!this._isExcluded(survArmor, exclude) && survArmor) ||
          (!this._isExcluded(survArmor2, exclude) && survArmor2) || armorPick;
        furnNote = 'Survival furniture & armor prioritized: repair first, DPS second.';
      } else if (objectiveId === 'speed') {
        major = DB.furnitureByName('War Drums');
        if (!major || this._isExcluded(major, exclude)) major = this.pickMajor('general', exclude);
        minors = this.pickMinors(weaponPicks, 'general', minorCount, exclude);
        const ct = DB.furnitureByName('COUNTERTHRUST LOCKER');
        if (ct && !this._isExcluded(ct, exclude) && minors.length && !minors.some(m => m.item.name === ct.name)) {
          minors[minors.length - 1] = { item: ct, value: 0, hasTemplate: false };
        }
        furnNote = 'Speed furniture prioritized: mobility & ramming first.';
      } else {
        major = this.pickMajor(arch, exclude);
        minors = this.pickMinors(weaponPicks, arch, minorCount, exclude);
      }

      const loadout = this.toLoadout(
        shipName,
        weaponPicks,
        major,
        minors.map(m => (m.item ? m : { item: null })),
        `${Archetypes.META[arch].name} — ${enemy.name}`,
        armorPick
      );
      const result = Calc.loadoutDps(loadout, ctx);
      let why = this.explain(loadout, arch, enemy, objective, result);
      if (furnNote) why = `<strong>${furnNote}</strong><br>` + why;
      if (major && !Calc.templateFor(major.name).length) {
        why += `<br><span class="why-caveat">${this._esc(major.name)}: utility/proc perk — picked for build synergy.</span>`;
      }
      if (allWarnings.length) {
        why += `<br><span class="why-caveat">Warnings: ${allWarnings.map(w => this._esc(w)).join(' · ')}.</span>`;
      }
      return { loadout, archetype: arch, result, why, weaponPicks, warnings: allWarnings };
    });

    // Rank by the objective asked for, not always by DPS. Survive ranks by
    // a rough survivability index (armor rating adjusted by hull%/armor%
    // furniture bonuses); speed ranks by the ship's top speed plus sailing
    // furniture in the build. DPS is the tiebreak in both cases.
    const survIndex = r => {
      const s0 = DB.shipByName(r.loadout.shipName);
      const armor = r.loadout.armor;
      const surv = Calc.armorSummary(s0, armor, r.loadout.furniture);
      const base = (armor && armor.armor_value) || (s0 && s0.armor) || 0;
      return base * (1 + (surv ? surv.hullPct : 0)) * (1 + (surv ? surv.armorPct : 0));
    };
    const speedIndex = r => {
      const s0 = DB.shipByName(r.loadout.shipName);
      const sailing = (r.loadout.furniture || []).filter(f =>
        f.item && /sail|top speed|acceleration|turn/i.test(f.item.perk_text || '')).length;
      return ((s0 && s0.speed_kn) || 0) + sailing;
    };
    const keyFor = r => {
      if (objectiveId === 'alpha') return [r.result.broadsideAlpha, 0];
      if (objectiveId === 'survive') return [survIndex(r), r.result.sustainedDps];
      if (objectiveId === 'speed') return [speedIndex(r), r.result.sustainedDps];
      return [r.result.sustainedDps, 0];
    };
    results.sort((a, b) => {
      const ka = keyFor(a), kb = keyFor(b);
      return (kb[0] - ka[0]) || (kb[1] - ka[1]);
    });

    return { results, scenario: { enemy, objective, shipName } };
  },

  presetLoadout(presetId) {
    const p = this.PRESETS.find(x => x.id === presetId);
    if (!p) return null;
    const ship = DB.shipByName(p.ship);
    // Missing items are reported in _presetMissing instead of silently
    // dropped, so a renamed weapon shows up as a gap rather than a hole.
    const missing = [];
    const weaponSlots = p.weapons.map(w => {
      const weapon = DB.weaponByName(w.name);
      if (!weapon) missing.push(w.name);
      return {
        position: w.position,
        index: 0,
        weapon,
        shotsPerVolley: DB.defaultVolleyFor(ship, w.position),
        ascension: { tier: 'none', flat: 0, pct: 0 },
        customMods: [],
        extraStatusDps: 0,
      };
    }).filter(s => s.weapon);
    const major = DB.furnitureByName(p.furniture.major);
    if (!major) missing.push(p.furniture.major);
    const minors = p.furniture.minors.map(n => {
      const f = DB.furnitureByName(n);
      if (!f) missing.push(n);
      return f;
    }).filter(Boolean);
    const armor = p.armor ? DB.armorByName(p.armor) : null;
    if (p.armor && !armor) missing.push(p.armor);
    return {
      name: p.name,
      shipName: p.ship,
      armor,
      weaponSlots,
      furniture: [
        { kind: 'major', item: major || null, customMods: [] },
        ...minors.map(m => ({ kind: 'minor', item: m, customMods: [] })),
      ],
      minorSlots: minors.length,
      _presetWhy: p.why,
      _presetTagline: p.tagline,
      _presetMissing: missing,
    };
  },
};
