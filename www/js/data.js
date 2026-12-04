/* SnB Loadouts — data layer (verified & normalized edition).
 * Loads baked-in JSON data files cleanly inside WebViews/Capacitor APKs
 * and exposes alias-safe, case-insensitive lookup helpers. */
'use strict';

const DB = {
  weapons: [],
  ships: [],
  armors: [],
  furniture: [],
  mechanics: null,
  seasonal: null,
  masteryTree: null,
  meta: {},
  raw: {},

  norm(s) {
    return String(s == null ? '' : s)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // strip diacritics (û → u)
      .toLowerCase()
      .replace(/[\u2018\u2019']/g, '')
      .replace(/-/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  },

  // Alias keys AND values must be written in normalized form (what norm()
  // produces): hyphen-free, diacritic-free. A key written with a hyphen or
  // an accent never matches a normalized lookup and is silently dead.
  ALIASES: {
    'worms breath turner': 'wyrms breath churner',
    'wyrms breath churner': 'wyrms breath churner',
    'daycurvage station': 'atelier de cuivrage',
    'nashkar long gun': 'nashkar',
    'buoy locker': 'buoy locker i',
    'spiteful spikes station': 'spikes station',
    'pain piper': 'pain-piper',
    'cannonball charging station': 'cannonball charging station',
    'riffled barrel workshop': 'rifled barrel workshop',
    // Codex renames 2026-12-01 (report §6): old app names still resolve,
    // so saved loadouts built before the rename keep their weapons.
    'burning culverin iii': 'fire culverin iii',
    'la piqure': 'la piqure iii',
    'little grace': 'little grace ii',
    'hongyipao': 'hong yi pao',
    // "demi-cannon" vs "demicannon" spelling split in the data.
    'explosive demi cannon iii': 'explosive demicannon iii',
    'piercing demi cannon iii': 'piercing demicannon iii',
    // Empirical patch 2026-12-03: legacy/typo names resolve to Codex spellings.
    'brightmaw': 'blightmaw',
    'tuning station': 'tuning station i',
    'bombard menuiserie': 'bombard menuiserie i',
    'buccaneers dath': 'buccaneers oath',
    'haydens guard': 'heydens guard',
    'royal sterilization station': 'royal sterilization tent',
  },

  _resolveKey(name) {
    const k = this.norm(name);
    return this.ALIASES[k] || k;
  },

  // Per-file load failures, recorded instead of swallowed: load() used to
  // fall back to empty arrays on every failure, so the app would render on
  // an empty database with no indication anything was wrong. loadOk is false
  // when any CORE file (weapons/ships/furniture/armor) failed; the boot code
  // refuses to render in that case.
  loadErrors: [],
  loadOk: false,

  async load() {
    this.loadErrors = [];
    const fetchJson = async (url, fallback) => {
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return await r.json();
      } catch (err) {
        this.loadErrors.push({ url, error: String(err && err.message || err) });
        console.error('[SnB data] failed to load ' + url + ':', err);
        return fallback;
      }
    };

    const [weapons, ships, furniture, mechanics, seasonal, masteryTree, armorRaw] = await Promise.all([
      fetchJson('data/weapons.json', { weapons: [] }),
      fetchJson('data/ships.json', { ships: [] }),
      fetchJson('data/furniture.json', { furniture: [] }),
      fetchJson('data/mechanics.json', { mechanics: {} }),
      fetchJson('data/seasonal_buffs.json', { nodes: [] }),
      fetchJson('data/mastery_tree_y3s2.json', { nodes: [] }),
      fetchJson('data/armor.json', []),
    ]);

    this.weapons = weapons.weapons || [];
    this.ships = ships.ships || [];
    this.furniture = furniture.furniture || [];
    this.armors = Array.isArray(armorRaw) ? armorRaw : (armorRaw.armors || armorRaw.armor || []);
    this.mechanics = mechanics.mechanics || {};
    this.seasonal = seasonal;
    this.masteryTree = masteryTree;

    const coreFailed = this.loadErrors.some(e =>
      /weapons\.json|ships\.json|furniture\.json|armor\.json/.test(e.url));
    this.loadOk = !coreFailed;

    this.meta = {
      weapons_verified: weapons.last_verified,
      ships_verified: ships.last_verified,
      furniture_verified: furniture.last_verified,
      season: seasonal.season || 'Y3S2',
      season_dates: seasonal.season_dates || null,
    };
    this.raw = { weapons, ships, furniture, mechanics, seasonal, masteryTree, armors: this.armors };
    this._buildIndexes();
  },

  // Name indexes: the *ByName lookups used to be linear scans on every call.
  // weaponByName keeps its "prefer an entry with real stats" rule when two
  // entries share a normalized name.
  _byName: null,
  _buildIndexes() {
    const idx = { weapon: new Map(), ship: new Map(), furniture: new Map(), armor: new Map() };
    this.weapons.forEach(w => {
      const k = this._resolveKey(w.name);
      if (!k) return;
      const prev = idx.weapon.get(k);
      if (!prev) { idx.weapon.set(k, w); return; }
      const prevOk = prev.reload_time_s && prev.damage_per_shot;
      const curOk = w.reload_time_s && w.damage_per_shot;
      if (!prevOk && curOk) idx.weapon.set(k, w);
    });
    this.ships.forEach(s => { const k = this._resolveKey(s.name); if (k && !idx.ship.has(k)) idx.ship.set(k, s); });
    this.furniture.forEach(f => { const k = this._resolveKey(f.name); if (k && !idx.furniture.has(k)) idx.furniture.set(k, f); });
    this.armors.forEach(a => { const k = this._resolveKey(a.name); if (k && !idx.armor.has(k)) idx.armor.set(k, a); });
    this._byName = idx;
  },

  weaponByName(name) {
    const key = this._resolveKey(name);
    if (!key) return null;
    if (this._byName) return this._byName.weapon.get(key) || null;
    const matches = this.weapons.filter(w => this._resolveKey(w.name) === key);
    if (!matches.length) return null;
    return matches.find(w => w.reload_time_s && w.damage_per_shot) || matches[0];
  },

  shipByName(name) {
    const key = this._resolveKey(name);
    if (!key) return null;
    if (this._byName) return this._byName.ship.get(key) || null;
    return this.ships.find(s => this._resolveKey(s.name) === key) || null;
  },

  furnitureByName(name) {
    const key = this._resolveKey(name);
    if (!key) return null;
    if (this._byName) return this._byName.furniture.get(key) || null;
    return this.furniture.find(f => this._resolveKey(f.name) === key) || null;
  },

  armorByName(name) {
    const key = this._resolveKey(name);
    if (!key) return null;
    if (this._byName) return this._byName.armor.get(key) || null;
    return this.armors.find(a => this._resolveKey(a.name) === key) || null;
  },

  weaponsForSlot(position) {
    const pos = position.toLowerCase();
    return this.weapons.filter(w => {
      const slots = (w.slot || '').toLowerCase().split('/');
      return slots.some(s => {
        // Empty segments must never match: ''.includes('') is true, which
        // used to return the six slot-less weapons for EVERY position.
        if (!s) return false;
        if (pos === 'auxiliary') return s.includes('aux');
        if (pos.startsWith('broadside')) return s.includes('broadside');
        return s.includes(pos) || pos.includes(s);
      });
    });
  },

  slotsForShip(ship) {
    if (!ship) return [];
    const rawSlots = ship.weapon_slots;
    // No invented layout: ships with no weapon_slots in the data (Battle
    // Junk, Schooner, Sloop of War, Fluyt) get no slots rather than a
    // fabricated 5-slot layout with made-up gunports.
    if (!rawSlots || !rawSlots.length) return [];
    const out = [];
    rawSlots.forEach(ws => {
      const n = ws.stations || 1;
      for (let i = 0; i < n; i++) {
        out.push({
          position: ws.position,
          index: i,
          notes: ws.notes || '',
          gunports: ws.gunports || ((ws.gunports_upper || 0) + (ws.gunports_lower || 0)) || null,
        });
      }
    });
    return out;
  },

  defaultVolleyFor(ship, position) {
    const pos = (position || '').toLowerCase();
    if (!pos.startsWith('broadside')) return 1;
    if (!ship) return 6;
    const slot = (ship.weapon_slots || []).find(s => (s.position || '').toLowerCase() === pos);
    if (slot) {
      const total = slot.gunports || ((slot.gunports_upper || 0) + (slot.gunports_lower || 0));
      if (total > 0) return total;
    }
    // gunports_total is the sum across ALL slots (Galleon 42 = 4+17+17+2+2),
    // so half of it is the broadside estimate for ships with no per-slot
    // data (Frigate: 34 → 17 per side). Last resort is the size heuristic.
    if (ship.gunports_total) return Math.floor(ship.gunports_total / 2);
    if (ship.size === 'large') return 14;
    if (ship.size === 'small' || ship.size === 'extra-small') return 3;
    return 6;
  },

  // Copies, not live arrays: callers mutating the return used to mutate the DB.
  seasonalNodes() { return ((this.seasonal && this.seasonal.nodes) || []).slice(); },
  masteryNodes() { return ((this.masteryTree && this.masteryTree.nodes) || []).slice(); },
  statusReference() {
    return (this.raw && this.raw.weapons && this.raw.weapons.status_effect_reference) || {};
  },
};
