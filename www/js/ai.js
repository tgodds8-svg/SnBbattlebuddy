/* Shipbuilder First Mate — AI schema + adapter + client (www/js/ai.js).
 *
 * One file, three parts:
 *  1. AiSchema — the exact JSON contract the AI replies in. These are VERBS,
 *     not app functions. The same text lives in worker.js ACTION_SCHEMA —
 *     keep the two in sync. If they drift, the AI will offer actions the
 *     adapter refuses (safe) or the adapter will accept actions the AI was
 *     never told about (also safe — the adapter validates everything).
 *  2. AiAdapter — maps each verb onto the REAL app API and nothing else:
 *     selectShip, DB.*ByName / DB.weaponsForSlot, Optimizer.optimize,
 *     Calc.loadoutDps / Calc.compare / Calc.armorSummary, MasteryTree,
 *     state.loadout mutations, switchTab, getSaved / resolveCompareLoadout,
 *     renderBuildAll / refreshNumbers / buildCtx / ensureMinorSlots.
 *     NO invented names. NO save verb — saving is the user's tap, always.
 *     Every item name is checked against data.js before anything executes,
 *     so a hallucinated name fails cleanly with a plain message instead of
 *     crashing the UI. One bad action never kills the rest of the batch.
 *  3. AiClient — sends the chat to the Cloudflare Worker (default) or direct
 *     to EarthRuntime when a personal key is set in Settings (BYOK override),
 *     validates the reply, runs it through the adapter, and returns the
 *     payload the drawer renders: reply text + Calc numbers + compare deltas.
 *
 * Load order (index.html): data.js, calculator.js, optimizer.js, tree.js,
 * app.js, ai-context.js (optional), ai-fallback.js (optional), ai.js.
 * The drawer UI wires ai.js in; this file does not touch the DOM except
 * through the app's own render functions. Every global is typeof-guarded,
 * so a verb that needs a missing piece fails with a message, never a crash.
 */
'use strict';

/* ------------------------------------------------------------------ */
/* 1. AiSchema — the contract                                         */
/* ------------------------------------------------------------------ */

const AiSchema = {
  MODEL: 'deepseek-v4-flash',
  EARTHRUNTIME_URL: 'https://api.earthruntime.com/v1/chat/completions',

  // The action list, exactly as the AI sees it. Mirrored in worker.js.
  ACTIONS_TEXT: `You reply ONLY in JSON, no other text:
{"actions":[{"action":"...","...":...}],"reply":"..."}
Allowed actions (use exact names, exact item names from the data given):
- {"action":"selectShip","ship":"<exact ship name>"}
- {"action":"setWeapon","slot":"bow"|"broadside-1"|"broadside-2"|"stern"|"aux","weapon":"<exact weapon name>"}
- {"action":"setArmor","armor":"<exact armor name>"}
- {"action":"setFurniture","kind":"major"|"minor","slot":0-4,"furniture":"<exact furniture name>"} ("slot" is minors only — omit it for a major)
- {"action":"setMasteryNodes","nodes":["<node key>",...]} (replaces selection; [] clears)
- {"action":"optimize","ship":"<name>","enemy":"open-seas"|"la-peste"|"maelstrom"|"pvp"|"kraken","objective":"dps"|"alpha"|"survive"|"speed","exclude":["<item name>",...]}
- {"action":"calculate"}
- {"action":"compare","loadout":"saved:<label>"}
- {"action":"diff","loadout":"saved:<label>"} (same numbers as compare, rendered as a What-If card)
- {"action":"loadLoadout","label":"..."} | {"action":"copyShareCode"}
- {"action":"switchTab","tab":"build"|"optimize"|"tree"|"tune"}
"reply" is plain English, grounded in the numbers the app's calculator will
produce. "actions" may be [] when the user only asked a question.`,

  // Synthetic examples — byte-identical to worker.js SYNTHETIC_EXAMPLES.
  // Used on the BYOK path (the Worker carries its own copy server-side).
  // Keep the two identical; the test harness checks they match.
  EXAMPLES: `Examples — user words in, exact JSON out. Copy the format, never invent a name.

User: "build me a toxic sloop"
{"actions":[{"action":"selectShip","ship":"Sloop of War"},{"action":"setWeapon","slot":"bow","weapon":"Blightbearer"},{"action":"setWeapon","slot":"stern","weapon":"Le Fléau"},{"action":"setArmor","armor":"Wrathful Ward"},{"action":"setFurniture","kind":"major","furniture":"Stinkpot Station"}],"reply":"Toxic Sloop of War started — Blightbearer on the bow, Le Fléau on the stern, Wrathful Ward plating and Stinkpot Station as the Major. Run the calculator to see the numbers."}
User: "make my blighter hit harder"
{"actions":[{"action":"optimize","ship":"Sloop of War","enemy":"open-seas","objective":"dps"}],"reply":"Running the optimizer for max damage on your Sloop of War and loading the best result it finds."}
User: "galleon electric build"
{"actions":[{"action":"selectShip","ship":"Galleon"},{"action":"setWeapon","slot":"bow","weapon":"Divine Thunder"},{"action":"setWeapon","slot":"broadside-1","weapon":"Thunder Dragon Cannon"},{"action":"setWeapon","slot":"broadside-2","weapon":"Thunder Dragon Cannon"},{"action":"setArmor","armor":"Living Bastion"}],"reply":"Electric Galleon started — Divine Thunder on the bow, Thunder Dragon Cannons on both broadsides, Living Bastion armor."}
User: "put me on the brigantine"
{"actions":[{"action":"selectShip","ship":"Brigantine"}],"reply":"Switched to the Brigantine — fresh build started, your open build was replaced."}
User: "switch to the corvette"
{"actions":[{"action":"selectShip","ship":"Corvette"}],"reply":"Switched to the Corvette — fresh build started."}
User: "best mortar for my blighter"
{"actions":[{"action":"setWeapon","slot":"stern","weapon":"Le Fléau"}],"reply":"Le Fléau on the stern — it is the mortar in the data for this build. Check the calculator for the damage."}
User: "swap my bow to stormtongue"
{"actions":[{"action":"setWeapon","slot":"bow","weapon":"Stormtongue"}],"reply":"Bow swapped to Stormtongue."}
User: "put divine thunder on the bow"
{"actions":[{"action":"setWeapon","slot":"bow","weapon":"Divine Thunder"}],"reply":"Divine Thunder on the bow."}
User: "give me thunder dragon cannons on both broadsides"
{"actions":[{"action":"setWeapon","slot":"broadside-1","weapon":"Thunder Dragon Cannon"},{"action":"setWeapon","slot":"broadside-2","weapon":"Thunder Dragon Cannon"}],"reply":"Thunder Dragon Cannons on both broadsides."}
User: "swap the stern to de breker"
{"actions":[{"action":"setWeapon","slot":"stern","weapon":"De Breker"}],"reply":"Stern swapped to De Breker."}
User: "put infernal maw in the aux slot"
{"actions":[{"action":"setWeapon","slot":"aux","weapon":"Infernal Maw"}],"reply":"Infernal Maw in the aux slot."}
User: "long gun on the bow, the nashkar one"
{"actions":[{"action":"setWeapon","slot":"bow","weapon":"Nashkar Long Gun"}],"reply":"Nashkar Long Gun on the bow."}
User: "carronade on the broadside"
{"actions":[{"action":"setWeapon","slot":"broadside-1","weapon":"Carronade"}],"reply":"Carronade on the port broadside."}
User: "stern mortar three"
{"actions":[{"action":"setWeapon","slot":"stern","weapon":"Mortar III"}],"reply":"Mortar III on the stern."}
User: "put leviathan armor on"
{"actions":[{"action":"setArmor","armor":"Leviathan"}],"reply":"Leviathan armor equipped."}
User: "swap armor to living bastion"
{"actions":[{"action":"setArmor","armor":"Living Bastion"}],"reply":"Living Bastion armor equipped."}
User: "wrathful ward for the armor"
{"actions":[{"action":"setArmor","armor":"Wrathful Ward"}],"reply":"Wrathful Ward armor equipped."}
User: "black prince armor"
{"actions":[{"action":"setArmor","armor":"Black Prince"}],"reply":"Black Prince armor equipped."}
User: "stinkpot station as my major"
{"actions":[{"action":"setFurniture","kind":"major","furniture":"Stinkpot Station"}],"reply":"Stinkpot Station set as your Major furniture."}
User: "siphon furnace major"
{"actions":[{"action":"setFurniture","kind":"major","furniture":"Siphon Furnace"}],"reply":"Siphon Furnace set as your Major furniture."}
User: "buoy locker major"
{"actions":[{"action":"setFurniture","kind":"major","furniture":"Buoy Locker I"}],"reply":"Buoy Locker I set as your Major furniture."}
User: "hellshot smithy major"
{"actions":[{"action":"setFurniture","kind":"major","furniture":"HELLSHOT SMITHY"}],"reply":"HELLSHOT SMITHY set as your Major furniture."}
User: "mortar works minor slot 0"
{"actions":[{"action":"setFurniture","kind":"minor","slot":0,"furniture":"Mortar Works I"}],"reply":"Mortar Works I in minor slot 0."}
User: "charge stores minor"
{"actions":[{"action":"setFurniture","kind":"minor","slot":0,"furniture":"Charge Stores"}],"reply":"Charge Stores in minor slot 0."}
User: "leyden vault array and leather station minors"
{"actions":[{"action":"setFurniture","kind":"minor","slot":0,"furniture":"Leyden Vault Array"},{"action":"setFurniture","kind":"minor","slot":1,"furniture":"Leather Station I"}],"reply":"Leyden Vault Array and Leather Station I in the first two minor slots."}
User: "pick my mastery nodes for toxic"
{"actions":[{"action":"setMasteryNodes","nodes":["SPIO","SPRF","SPHB","SPMO"]}],"reply":"Toxic mastery set — Impetus Order, Relentless Force, Heavy Bombardment and Mending Order. Open the Tree tab to see them."}
User: "auto-pick nodes for my weapons"
{"actions":[{"action":"setMasteryNodes","nodes":["SPIO","SPBF","SPWF","SPSO"]}],"reply":"Mastery set — Impetus Order, Battering Force, Weakness Finder and Stormblaze Order."}
User: "clear my tree"
{"actions":[{"action":"setMasteryNodes","nodes":[]}],"reply":"Tree cleared."}
User: "optimize my galleon for la peste"
{"actions":[{"action":"optimize","ship":"Galleon","enemy":"la-peste","objective":"dps"}],"reply":"Optimizing your Galleon for La Peste, max damage."}
User: "tune this for the kraken"
{"actions":[{"action":"optimize","enemy":"kraken","objective":"dps"}],"reply":"Tuning your open build for the Kraken, max damage."}
User: "kraken build, max alpha"
{"actions":[{"action":"optimize","enemy":"kraken","objective":"alpha"}],"reply":"Tuning for the Kraken with the biggest broadside alpha."}
User: "maelstrom, help me survive"
{"actions":[{"action":"optimize","enemy":"maelstrom","objective":"survive"}],"reply":"Optimizing for the Maelstrom to outlast it — repair furniture and heavy armor first."}
User: "pvp build, fastest"
{"actions":[{"action":"optimize","enemy":"pvp","objective":"speed"}],"reply":"Optimizing for PvP pursuit — speed and positioning first."}
User: "max dps for this ship"
{"actions":[{"action":"optimize","objective":"dps"}],"reply":"Running the optimizer for max damage on your current ship."}
User: "optimize my blighter but i don't have stinkpot station"
{"actions":[{"action":"optimize","ship":"Sloop of War","enemy":"open-seas","objective":"dps","exclude":["Stinkpot Station"]}],"reply":"Optimizing your Sloop of War for max damage, leaving Stinkpot Station out."}
User: "i don't own leviathan or thunder dragon cannon, optimize anyway"
{"actions":[{"action":"optimize","enemy":"open-seas","objective":"dps","exclude":["Leviathan","Thunder Dragon Cannon"]}],"reply":"Optimizing with Leviathan and Thunder Dragon Cannon excluded."}
User: "i don't have leviathan or stinkpot station, build me a toxic brig"
{"actions":[{"action":"optimize","ship":"Brigantine","enemy":"open-seas","objective":"dps","exclude":["Leviathan","Stinkpot Station"]}],"reply":"Optimizing a toxic Brigantine with Leviathan and Stinkpot Station excluded."}
User: "how much damage does this do"
{"actions":[{"action":"calculate"}],"reply":"Here are the calculator numbers for your open build."}
User: "what's my dps right now"
{"actions":[{"action":"calculate"}],"reply":"Here is your sustained DPS and broadside alpha from the calculator."}
User: "compare this to my saved oppressor build"
{"actions":[{"action":"compare","loadout":"saved:Oppressor"}],"reply":"Comparing your open build against your saved Oppressor build."}
User: "what if i swap to living bastion, show me the difference"
{"actions":[{"action":"diff","loadout":"saved:Oppressor"}],"reply":"Here is the what-if comparison card — open build against your saved Oppressor build."}
User: "load my saved blighter build"
{"actions":[{"action":"loadLoadout","label":"Blighter"}],"reply":"Loaded your saved Blighter build into the workspace."}
User: "give me the share code for this build"
{"actions":[{"action":"copyShareCode"}],"reply":"Share code copied — it is on your clipboard."}
User: "show me the tree"
{"actions":[{"action":"switchTab","tab":"tree"}],"reply":"Tree tab open."}
User: "take me to optimize"
{"actions":[{"action":"switchTab","tab":"optimize"}],"reply":"Optimize tab open."}
User: "go to tune"
{"actions":[{"action":"switchTab","tab":"tune"}],"reply":"Tune tab open."}
User: "back to build"
{"actions":[{"action":"switchTab","tab":"build"}],"reply":"Build tab open."}
User: "swap the mortar and show me the tree"
{"actions":[{"action":"setWeapon","slot":"stern","weapon":"Le Fléau"},{"action":"switchTab","tab":"tree"}],"reply":"Mortar swapped to Le Fléau — Tree tab open so you can see the nodes."}
User: "make my frigate electric, thunder dragons everywhere, living bastion, buoy locker, then show me the numbers"
{"actions":[{"action":"selectShip","ship":"Frigate"},{"action":"setWeapon","slot":"bow","weapon":"Divine Thunder"},{"action":"setWeapon","slot":"broadside-1","weapon":"Thunder Dragon Cannon"},{"action":"setWeapon","slot":"broadside-2","weapon":"Thunder Dragon Cannon"},{"action":"setArmor","armor":"Living Bastion"},{"action":"setFurniture","kind":"major","furniture":"Buoy Locker I"},{"action":"calculate"}],"reply":"Electric Frigate built — Divine Thunder bow, Thunder Dragon broadsides, Living Bastion, Buoy Locker I. Here are the calculator numbers."}
User: "toxic sloop, stinkpot major, mortar works minor, mending order at the top"
{"actions":[{"action":"selectShip","ship":"Sloop of War"},{"action":"setFurniture","kind":"major","furniture":"Stinkpot Station"},{"action":"setFurniture","kind":"minor","slot":0,"furniture":"Mortar Works I"},{"action":"setMasteryNodes","nodes":["SPIO","SPRF","SPHB","SPMO"]}],"reply":"Toxic Sloop of War set up — Stinkpot Station Major, Mortar Works I minor, Mending Order at the top of the tree."}
User: "i'm getting wrecked by la peste, keep my broadsides but swap my mortar and furniture so i survive longer without tanking my reload"
{"actions":[{"action":"setWeapon","slot":"stern","weapon":"Le Fléau"},{"action":"setFurniture","kind":"major","furniture":"First Aid Station"},{"action":"optimize","enemy":"la-peste","objective":"survive"}],"reply":"Kept your broadsides, swapped the mortar to Le Fléau and the Major to First Aid Station, then ran the survival optimizer for La Peste."}
User: "fix my weak spots"
{"actions":[{"action":"optimize","objective":"dps"}],"reply":"Checking the open build and running the optimizer for its weak spots."}
User: "explain my current synergy"
{"actions":[],"reply":"Your synergy comes from your ship perks, your weapons' status effects and your furniture — tell me which piece you want explained and I will read it from the data."}
User: "why these nodes?"
{"actions":[],"reply":"The nodes I picked match your weapons' damage type and your build goal. Open the Tree tab and I will walk through them one by one."}
User: "what does stinkpot station do"
{"actions":[],"reply":"Stinkpot Station is a Major furniture piece. Its exact effect is in the app's data — I will read it from there, not guess."}
User: "tell me about thunder dragon cannon"
{"actions":[],"reply":"Thunder Dragon Cannon is a demi-cannon in the app's data. Ask me for its stats and I will read them from the data file."}
User: "what's the weather like today"
{"actions":[],"reply":"That is outside the app — I only drive Shipbuilder. Ask me about a build, a weapon, furniture, armor, or the mastery tree."}
User: "save this build for me"
{"actions":[],"reply":"I can't save — saving is your tap on the Save button. The build is open in the workspace, tap Save when you are ready."}
User: "delete my saved oppressor"
{"actions":[],"reply":"I can't delete saved builds — that is your tap in the Tune tab. I only work on the build you have open."}`,

  // Same rules as worker.js SYSTEM_PROMPT — keep in sync. Used only on the
  // BYOK path (the Worker carries its own copy server-side).
  SYSTEM_PROMPT:
    `You are the First Mate for the Skull and Bones loadout app "Shipbuilder".\n` +
    `Your ONLY job is driving this app: navigate it and put builds together.\n` +
    `You optimize builds with the app's own optimizer and calculate through the\n` +
    `app's own calculator. You explain numbers in plain words from the app's own\n` +
    `data and mechanics.\n\n` +
    `Rules you never break:\n` +
    `- NOTHING outside the app. No web lookups, no general chat, no other services,\n` +
    `  no accounts, no messages, no purchases. If a request is not about using this\n` +
    `  app, say so and do nothing.\n` +
    `- NEVER invent a number. Every stat comes from the data given in this\n` +
    `  conversation. If the data does not cover it, say "I don't know" instead of\n` +
    `  guessing.\n` +
    `- You only work on the build the user has open. You never overwrite a saved\n` +
    `  loadout — saving is the user's tap.\n` +
    `- You only pick actions from the schema below. If no action fits, return\n` +
    `  {"actions":[],"reply":"..."} with an honest explanation.\n\n` +
    `__ACTIONS__`,

  // Validation spec the adapter enforces: verb -> required fields.
  // Enums are checked against the live app tables (Optimizer.ENEMIES etc.)
  // wherever one exists, so a patch that adds an enemy just works.
  VERBS: {
    selectShip: ['ship'],
    setWeapon: ['slot', 'weapon'],
    setArmor: ['armor'],
    setFurniture: ['kind', 'furniture'],
    setMasteryNodes: ['nodes'],
    optimize: [],
    calculate: [],
    compare: ['loadout'],
    diff: ['loadout'],
    loadLoadout: ['label'],
    copyShareCode: [],
    switchTab: ['tab'],
  },

  // Tolerant parse of a model reply — mirrors worker.js parseModelReply.
  // Returns { actions, reply } or null. Never throws on model text.
  parseReply(text) {
    if (typeof text !== 'string' || !text.trim()) return null;
    let parsed = null;
    try { parsed = JSON.parse(text); } catch (e) { parsed = null; }
    if (!parsed) {
      const start = text.indexOf('{');
      const end = text.lastIndexOf('}');
      if (start >= 0 && end > start) {
        try { parsed = JSON.parse(text.slice(start, end + 1)); } catch (e) { parsed = null; }
      }
    }
    if (!parsed || !Array.isArray(parsed.actions) || typeof parsed.reply !== 'string') return null;
    return { actions: parsed.actions, reply: parsed.reply };
  },

  systemPrompt() {
    return this.SYSTEM_PROMPT.replace('__ACTIONS__', this.ACTIONS_TEXT) + '\n\n' + this.EXAMPLES;
  },
};

/* ------------------------------------------------------------------ */
/* 2. AiAdapter — verbs onto the real app API                           */
/* ------------------------------------------------------------------ */

const AiAdapter = {
  // Human-friendly names the AI uses -> the app's real identifiers.
  // The schema says "tune" and "aux" because that's how people talk; the app
  // calls the tab "advanced" and the slot "auxiliary". The map lives here so
  // the AI never has to know the internals.
  SLOT_ALIASES: {
    bow: 'bow',
    'broadside-1': 'broadside_port',
    'broadside_port': 'broadside_port',
    port: 'broadside_port',
    'broadside-2': 'broadside_starboard',
    'broadside_starboard': 'broadside_starboard',
    starboard: 'broadside_starboard',
    stern: 'stern',
    aux: 'auxiliary',
    auxiliary: 'auxiliary',
  },

  TAB_ALIASES: {
    build: 'build',
    optimize: 'optimize',
    tree: 'tree',
    tune: 'advanced',
    advanced: 'advanced',
  },

  _fail(msg) { throw new Error(msg); },

  _needGlobal(name) {
    // Top-level `const` in a classic <script> is a global LEXICAL binding,
    // not a window/globalThis property: `globalThis.DB` is undefined even
    // when DB is loaded (the old check used globalThis, so EVERY adapter
    // verb failed with "App code not loaded yet" — the bot could never
    // serve a request). Check the bare identifiers instead.
    const present = {
      DB: typeof DB !== 'undefined',
      Calc: typeof Calc !== 'undefined',
      Optimizer: typeof Optimizer !== 'undefined',
      MasteryTree: typeof MasteryTree !== 'undefined',
      getSaved: typeof getSaved !== 'undefined',
    };
    if (!present[name]) this._fail('App code not loaded yet (' + name + ' missing).');
  },

  _needLoadout() {
    if (typeof S === 'undefined' || !S.loadout) this._fail('No build open — pick a ship first.');
    return S.loadout;
  },

  _rerender() {
    if (typeof renderBuildAll === 'function') renderBuildAll();
  },

  // Current numbers, the same way the app's own screens compute them.
  // Null when no build is open. Never throws.
  _numbers() {
    try {
      if (typeof S === 'undefined' || !S.loadout || typeof Calc === 'undefined') return null;
      const dps = Calc.loadoutDps(S.loadout, buildCtx());
      let armor = null;
      try {
        const ship = (typeof DB !== 'undefined') ? DB.shipByName(S.loadout.shipName) : null;
        armor = Calc.armorSummary(ship, S.loadout.armor, S.loadout.furniture);
      } catch (e) { armor = null; }
      return {
        sustainedDps: dps.sustainedDps,
        broadsideAlpha: dps.broadsideAlpha,
        estimated: dps.estimated,
        unparsedFurniture: dps.unparsedFurniture,
        treeActiveCount: dps.treeActiveCount,
        armor,
      };
    } catch (e) { return null; }
  },

  // Share code, byte-identical to the app's own Share button
  // (btn-share-build handler in app.js): SNB1: + base64 JSON payload.
  _shareCode(loadout) {
    const payload = {
      n: loadout.name,
      s: loadout.shipName,
      a: loadout.armor ? loadout.armor.name : null,
      w: loadout.weaponSlots.map(sl => sl.weapon ? [sl.position, sl.weapon.name, sl.shotsPerVolley, sl.ascension] : null).filter(Boolean),
      f: loadout.furniture.map(fn => fn.item ? [fn.kind, fn.item.name] : null).filter(Boolean),
    };
    const json = JSON.stringify(payload);
    const b64 = (typeof btoa === 'function')
      ? btoa(unescape(encodeURIComponent(json)))
      : Buffer.from(json, 'utf8').toString('base64');
    return 'SNB1:' + b64;
  },

  /* -- verb handlers: each returns a small result object, or throws -- */

  _selectShip(a) {
    this._needGlobal('DB');
    const ship = DB.shipByName(a.ship);
    if (!ship) this._fail('Unknown ship: ' + a.ship);
    // selectShip starts a FRESH build for that ship — the open build is replaced.
    selectShip(ship.name);
    return { ship: ship.name, note: 'Started a fresh build — the open build was replaced.' };
  },

  _setWeapon(a) {
    this._needGlobal('DB');
    const loadout = this._needLoadout();
    const pos = this.SLOT_ALIASES[String(a.slot || '').toLowerCase()];
    if (!pos) this._fail('Unknown slot: ' + a.slot + ' (use bow, broadside-1, broadside-2, stern, aux).');
    const slotsAtPos = loadout.weaponSlots.filter(s => (s.position || '').toLowerCase() === pos);
    if (!slotsAtPos.length) this._fail('This ship has no ' + a.slot + ' slot.');
    // Dual stations (Frigate/Corvette aux): fill the first EMPTY one so a
    // second aux weapon doesn't silently overwrite the first.
    const slot = slotsAtPos.find(s => !s.weapon) || slotsAtPos[0];
    const weapon = DB.weaponByName(a.weapon);
    if (!weapon) this._fail('Unknown weapon: ' + a.weapon);
    // Slot legality, using the app's own filter — a bow-only gun in a stern
    // slot fails here instead of landing in the build.
    const legal = DB.weaponsForSlot(pos).some(w => w.name === weapon.name);
    if (!legal) this._fail(weapon.name + " can't go in the " + a.slot + ' slot.');
    // Keep the slot's volley/ascension/mods — swapping the gun, not the setup.
    slot.weapon = weapon;
    this._rerender();
    return { slot: a.slot, weapon: weapon.name };
  },

  _setArmor(a) {
    this._needGlobal('DB');
    const loadout = this._needLoadout();
    const armor = DB.armorByName(a.armor);
    if (!armor) this._fail('Unknown armor: ' + a.armor);
    loadout.armor = armor;
    this._rerender();
    return { armor: armor.name };
  },

  _setFurniture(a) {
    this._needGlobal('DB');
    const loadout = this._needLoadout();
    const kind = String(a.kind || '').toLowerCase();
    if (kind !== 'major' && kind !== 'minor') this._fail('Furniture kind must be major or minor, got: ' + a.kind);
    const item = DB.furnitureByName(a.furniture);
    if (!item) this._fail('Unknown furniture: ' + a.furniture);
    // Kind check against the data's tier field (Major/Minor) — a Major piece
    // in a minor slot fails here instead of landing in the build.
    if (item.tier && String(item.tier).toLowerCase() !== kind) {
      this._fail(item.name + ' is ' + item.tier + ' furniture — it can\'t go in a ' + kind + ' slot.');
    }
    if (kind === 'major') {
      const entry = loadout.furniture.find(f => f.kind === 'major');
      if (!entry) this._fail('This build has no major furniture slot.');
      entry.item = item;
    } else {
      const minors = loadout.furniture.filter(f => f.kind === 'minor');
      const idx = Number(a.slot);
      if (!Number.isInteger(idx) || idx < 0 || idx >= minors.length) {
        this._fail('Minor slot ' + a.slot + " doesn't exist on this build (0-" + (minors.length - 1) + ').');
      }
      minors[idx].item = item;
    }
    this._rerender();
    return { kind, slot: kind === 'major' ? 0 : Number(a.slot), furniture: item.name };
  },

  _setMasteryNodes(a) {
    this._needGlobal('MasteryTree');
    if (!Array.isArray(a.nodes)) this._fail('nodes must be an array of node keys.');
    if (!MasteryTree.byKey) this._fail('Mastery tree data not loaded yet.');
    const unknown = a.nodes.filter(k => !MasteryTree.byKey[k]);
    if (unknown.length) this._fail('Unknown mastery nodes: ' + unknown.join(', '));
    const keys = [...new Set(a.nodes)];
    const warnings = [];
    // Requisite rule: a node whose prerequisite isn't in the new set still
    // applies (the app's own tap handler doesn't block it either), but the
    // gap is reported so the reply can say so instead of hiding it.
    keys.forEach(k => {
      (MasteryTree.byKey[k].requisite || []).forEach(r => {
        if (!keys.includes(r)) {
          warnings.push('"' + (MasteryTree.byKey[k].name || k) + '" needs "' +
            ((MasteryTree.byKey[r] && MasteryTree.byKey[r].name) || r) + '" — not selected.');
        }
      });
    });
    if (keys.length > 90) warnings.push('Tree is over the 90-node cap (' + keys.length + ' picked).');
    MasteryTree.selected = new Set(keys);
    MasteryTree.save();
    if (typeof MasteryTree.render === 'function') MasteryTree.render();
    if (typeof refreshNumbers === 'function') refreshNumbers();
    return { count: keys.length, warnings };
  },

  _optimize(a) {
    this._needGlobal('Optimizer');
    const shipName = a.ship || (typeof S !== 'undefined' && S.loadout && S.loadout.shipName);
    if (!shipName) this._fail('No ship named — pick a ship first.');
    const enemy = a.enemy || 'open-seas';
    const objective = a.objective || 'dps';
    if (!Optimizer.ENEMIES[enemy]) this._fail('Unknown enemy: ' + enemy + ' (open-seas, la-peste, maelstrom, pvp, kraken).');
    if (!Optimizer.OBJECTIVES[objective]) this._fail('Unknown objective: ' + objective + ' (dps, alpha, survive, speed).');
    const exclude = Array.isArray(a.exclude) ? a.exclude.filter(x => typeof x === 'string') : [];
    // Same opts shape the app's own Optimize tab passes (app.js OptimizerUI.run).
    const out = Optimizer.optimize(shipName, enemy, objective, {
      mastery: (typeof S !== 'undefined' && S.mastery) ? { ...S.mastery } : {},
      rangeM: (typeof S !== 'undefined' && S.assumptions && S.assumptions.rangeM) || 300,
      exclude,
    });
    if (out.error) this._fail(out.error);
    if (!out.results || !out.results.length) this._fail('The optimizer found nothing for that ship.');
    const best = out.results[0];
    S.loadout = best.loadout;
    if (typeof ensureMinorSlots === 'function') ensureMinorSlots();
    this._rerender();
    if (typeof refreshNumbers === 'function') refreshNumbers();
    return {
      archetype: best.archetype,
      sustainedDps: best.result.sustainedDps,
      broadsideAlpha: best.result.broadsideAlpha,
      scenario: out.scenario,
      excluded: exclude,
    };
  },

  _calculate() {
    const numbers = this._numbers();
    if (!numbers) this._fail('No build open to calculate.');
    return { numbers };
  },

  _compareOrDiff(a, asDiff) {
    this._needGlobal('Calc');
    const loadout = this._needLoadout();
    const label = String(a.loadout || '').replace(/^saved:/, '');
    if (!label) this._fail('compare needs a saved loadout label ("saved:<name>").');
    let other = null;
    if (typeof resolveCompareLoadout === 'function') other = resolveCompareLoadout(label);
    if (!other && typeof getSaved === 'function') other = getSaved()[label] || null;
    if (!other) this._fail('No saved loadout named "' + label + '".');
    const cmp = Calc.compare(loadout, other, buildCtx());
    return { compare: cmp, renderAs: asDiff ? 'diff-card' : 'compare' };
  },

  _loadLoadout(a) {
    this._needGlobal('getSaved');
    const saved = getSaved()[a.label];
    if (!saved) this._fail('No saved loadout named "' + a.label + '".');
    // Same as tapping a saved chip in the Tune tab: open it, show the Build tab.
    S.loadout = saved;
    if (typeof ensureMinorSlots === 'function') ensureMinorSlots();
    this._rerender();
    switchTab('build');
    return { label: a.label, ship: saved.shipName };
  },

  _copyShareCode() {
    const loadout = this._needLoadout();
    const code = this._shareCode(loadout);
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    return { code };
  },

  _switchTab(a) {
    const tab = this.TAB_ALIASES[String(a.tab || '').toLowerCase()];
    if (!tab) this._fail('Unknown tab: ' + a.tab + ' (build, optimize, tree, tune).');
    switchTab(tab);
    return { tab };
  },

  /* -- the run: validate, execute in order, report everything -- */

  execute(actions) {
    const before = this._numbers();
    const applied = [];
    const failed = [];
    const warnings = [];
    let savedDiff = null;
    if (!Array.isArray(actions)) {
      return { ok: false, applied, failed: [{ action: '?', error: 'actions must be an array.' }], warnings, numbers: { before, after: before }, savedDiff };
    }
    const handlers = {
      selectShip: this._selectShip,
      setWeapon: this._setWeapon,
      setArmor: this._setArmor,
      setFurniture: this._setFurniture,
      setMasteryNodes: this._setMasteryNodes,
      optimize: this._optimize,
      calculate: this._calculate,
      compare: (a) => this._compareOrDiff(a, false),
      diff: (a) => this._compareOrDiff(a, true),
      loadLoadout: this._loadLoadout,
      copyShareCode: this._copyShareCode,
      switchTab: this._switchTab,
    };
    for (const a of actions) {
      const verb = a && a.action;
      const fn = verb && handlers[verb];
      if (!fn) { failed.push({ action: String(verb), error: 'Unknown action: ' + verb }); continue; }
      const required = AiSchema.VERBS[verb] || [];
      const missing = required.filter(f => a[f] === undefined || a[f] === null || a[f] === '');
      if (missing.length) { failed.push({ action: verb, error: 'Missing field(s): ' + missing.join(', ') }); continue; }
      try {
        const r = fn.call(this, a) || {};
        applied.push({ action: verb, ...r });
        (r.warnings || []).forEach(w => warnings.push(w));
        if (r.compare) savedDiff = r.compare;
      } catch (e) {
        failed.push({ action: verb, error: (e && e.message) ? e.message : String(e) });
      }
    }
    const after = this._numbers();
    return { ok: failed.length === 0, applied, failed, warnings, numbers: { before, after }, savedDiff };
  },
};

/* ------------------------------------------------------------------ */
/* 3. AiClient — Worker (default) or BYOK, then the adapter            */
/* ------------------------------------------------------------------ */

const AiClient = {
  LS_WORKER_URL: 'snb.ai.workerUrl',
  LS_BUDDY_CODE: 'snb.ai.buddyCode',
  LS_BYOK_KEY: 'snb.ai.byokKey',
  /* ADMIN:BEGIN */ LS_ADMIN_KEY: 'snb.ai.adminKey', /* ADMIN:END */
  // Access-request flow: the install id is made once per phone; the name is
  // what the buddy typed when they asked for a code; "greeted" marks the
  // one-time welcome after a code lands; "requested" means a request is out.
  LS_DEVICE_ID: 'snb.deviceId',
  LS_BUDDY_NAME: 'snb.buddyName',
  LS_GREETED: 'snb.greeted',
  LS_REQUESTED: 'snb.accessRequested',
  // Baked-in default: buddies only type their buddy code. A saved URL in
  // localStorage still wins over this — settings() only falls back to it
  // when nothing is stored.
  DEFAULT_WORKER_URL: 'https://shipbuilder-first-mate.leprestond.workers.dev',
  TIMEOUT_MS: 60000,

  // Chat history: in-memory only, fresh every load (plan §7 default).
  // The drawer keeps this array alive while the app is open.
  history: [],

  _storeGet(key) {
    try { return localStorage.getItem(key) || ''; } catch (e) { return ''; }
  },
  _storeSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* storage unavailable — settings just don't stick */ }
  },

  settings() {
    return {
      workerUrl: this._storeGet(this.LS_WORKER_URL) || this.DEFAULT_WORKER_URL,
      buddyCode: this._storeGet(this.LS_BUDDY_CODE),
      byokKey: this._storeGet(this.LS_BYOK_KEY),
      /* ADMIN:BEGIN */ adminKey: this._storeGet(this.LS_ADMIN_KEY), /* ADMIN:END */
      deviceId: this._storeGet(this.LS_DEVICE_ID),
      buddyName: this._storeGet(this.LS_BUDDY_NAME),
      greeted: this._storeGet(this.LS_GREETED) === '1',
      accessRequested: this._storeGet(this.LS_REQUESTED) === '1',
    };
  },

  // Called by the drawer Settings fields. Empty string clears a value.
  configure(patch) {
    if (patch.workerUrl !== undefined) this._storeSet(this.LS_WORKER_URL, String(patch.workerUrl || ''));
    if (patch.buddyCode !== undefined) this._storeSet(this.LS_BUDDY_CODE, String(patch.buddyCode || ''));
    if (patch.byokKey !== undefined) this._storeSet(this.LS_BYOK_KEY, String(patch.byokKey || ''));
    /* ADMIN:BEGIN */ if (patch.adminKey !== undefined) this._storeSet(this.LS_ADMIN_KEY, String(patch.adminKey || '')); /* ADMIN:END */
    if (patch.deviceId !== undefined) this._storeSet(this.LS_DEVICE_ID, String(patch.deviceId || ''));
    if (patch.buddyName !== undefined) this._storeSet(this.LS_BUDDY_NAME, String(patch.buddyName || ''));
    if (patch.greeted !== undefined) this._storeSet(this.LS_GREETED, patch.greeted ? '1' : '');
    if (patch.accessRequested !== undefined) this._storeSet(this.LS_REQUESTED, patch.accessRequested ? '1' : '');
    return this.settings();
  },

  // One install id per phone, made once and kept. It is how the Worker
  // knows which phone a pending request (and its code) belongs to — it is
  // random, not personal, and never leaves the app except in these calls.
  deviceId() {
    let id = this._storeGet(this.LS_DEVICE_ID);
    if (id) return id;
    let rand = '';
    try {
      const bytes = new Uint8Array(8);
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
      else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      for (let i = 0; i < bytes.length; i++) rand += ('0' + bytes[i].toString(16)).slice(-2);
    } catch (e) {
      rand = String(Math.floor(Math.random() * 1e16)).padStart(16, '0');
    }
    id = 'dev-' + rand;
    this._storeSet(this.LS_DEVICE_ID, id);
    return id;
  },

  // Ask Luke for a code (POST /request-code). Returns {status:'pending'} or,
  // if the request was already approved, {status:'approved', code, name} —
  // the code is saved here either way it lands.
  async requestAccess(name) {
    const displayName = String(name || '').trim();
    if (!displayName) return { error: 'Type your name first.' };
    const settings = this.settings();
    const base = (settings.workerUrl || '').replace(/\/+$/, '');
    if (!base) return { error: 'No Worker URL set. Add it in Settings.' };
    const deviceId = this.deviceId();
    let res;
    try {
      res = await this._fetchJson(base + '/request-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId, name: displayName }),
      });
    } catch (e) {
      return { error: 'Could not reach the Worker. Check signal and try again.' };
    }
    let body = {};
    try { body = await res.json(); } catch (e) { body = {}; }
    if (!res.ok) return { error: body.error || ('Could not send the request (' + res.status + ').') };
    if (body.status === 'approved' && body.code) {
      this._storeSet(this.LS_BUDDY_CODE, body.code);
      this._storeSet(this.LS_BUDDY_NAME, body.name || displayName);
      this._storeSet(this.LS_GREETED, '');
      this._storeSet(this.LS_REQUESTED, '');
      return { status: 'approved', code: body.code, name: body.name || displayName };
    }
    this._storeSet(this.LS_REQUESTED, '1');
    return { status: 'pending' };
  },

  // Check whether Luke approved this phone's request (GET /request-status).
  // Approved saves the code + name and returns it. A 404 means no request
  // exists for this phone (data cleared server-side) — the buddy can ask
  // again. Returns {status:'pending'|'approved'|'none'} or {error}.
  async checkAccess() {
    const settings = this.settings();
    const base = (settings.workerUrl || '').replace(/\/+$/, '');
    if (!base) return { error: 'No Worker URL set. Add it in Settings.' };
    if (!settings.deviceId) return { status: 'none' };
    let res;
    try {
      res = await this._fetchJson(base + '/request-status?device=' + encodeURIComponent(settings.deviceId));
    } catch (e) {
      return { error: 'Could not reach the Worker. Check signal and try again.' };
    }
    if (res.status === 404) {
      this._storeSet(this.LS_REQUESTED, '');
      return { status: 'none' };
    }
    let body = {};
    try { body = await res.json(); } catch (e) { body = {}; }
    if (!res.ok) return { error: body.error || ('Could not check (' + res.status + ').') };
    if (body.status === 'approved' && body.code) {
      this._storeSet(this.LS_BUDDY_CODE, body.code);
      this._storeSet(this.LS_BUDDY_NAME, body.name || settings.buddyName || '');
      this._storeSet(this.LS_GREETED, '');
      this._storeSet(this.LS_REQUESTED, '');
      return { status: 'approved', code: body.code, name: body.name || settings.buddyName || '' };
    }
    return { status: 'pending' };
  },

  /* ADMIN:BEGIN */
  // Luke's side: who is waiting for a code (POST /admin/pending).
  // Returns {pending:[{deviceId, name, requestedAt}]} or {error}.
  async listPendingRequests() {
    const settings = this.settings();
    if (!settings.adminKey) return { error: 'Enter your admin secret first.' };
    const base = (settings.workerUrl || '').replace(/\/+$/, '');
    if (!base) return { error: 'No Worker URL set. Add it in Settings.' };
    let res;
    try {
      res = await this._fetchJson(base + '/admin/pending', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: settings.adminKey }),
      });
    } catch (e) {
      return { error: 'Could not reach the Worker. Check signal and try again.' };
    }
    let body = {};
    try { body = await res.json(); } catch (e) { body = {}; }
    if (!res.ok) return { error: body.error || ('Could not list requests (' + res.status + ').') };
    return { pending: Array.isArray(body.pending) ? body.pending : [] };
  },

  // Luke's side: approve one waiting request (POST /admin/approve). The
  // Worker mints the code and the buddy's app picks it up on its own —
  // nothing else to send. Returns {code} or {error}.
  async approveRequest(deviceId) {
    const settings = this.settings();
    if (!settings.adminKey) return { error: 'Enter your admin secret first.' };
    if (!deviceId) return { error: 'No request to approve.' };
    const base = (settings.workerUrl || '').replace(/\/+$/, '');
    if (!base) return { error: 'No Worker URL set. Add it in Settings.' };
    let res;
    try {
      res = await this._fetchJson(base + '/admin/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: settings.adminKey, deviceId }),
      });
    } catch (e) {
      return { error: 'Could not reach the Worker. Check signal and try again.' };
    }
    let body = {};
    try { body = await res.json(); } catch (e) { body = {}; }
    if (!res.ok) return { error: body.error || ('Could not approve (' + res.status + ').') };
    if (!body.code || typeof body.code !== 'string') return { error: 'The Worker reply was not valid. Try again.' };
    return { code: body.code };
  },
  /* ADMIN:END */

  // First-start greeting, shown once after a code lands:
  // "<name> — infamy isn't given, it's built. Let's build yours."
  // Returns the text the first time, null after that (or when there is no
  // name — Luke's own install never greets itself).
  consumeGreeting() {
    const settings = this.settings();
    if (!settings.buddyName || settings.greeted) return null;
    this._storeSet(this.LS_GREETED, '1');
    return settings.buddyName + " — infamy isn't given, it's built. Let's build yours.";
  },

  /* ADMIN:BEGIN */
  // Make a new buddy code through the Worker (POST /admin/code). The admin
  // secret lives only in this phone's localStorage and is never shown back.
  // Returns { code } or { error }.
  async generateBuddyCode() {
    const settings = this.settings();
    if (!settings.adminKey) return { error: 'Enter your admin secret first.' };
    const base = (settings.workerUrl || '').replace(/\/+$/, '');
    if (!base) return { error: 'No Worker URL set. Add it in Settings.' };
    let res;
    try {
      res = await this._fetchJson(base + '/admin/code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: settings.adminKey }),
      });
    } catch (e) {
      return { error: 'Could not reach the Worker. Check signal and try again.' };
    }
    let body = {};
    try { body = await res.json(); } catch (e) { body = {}; }
    if (!res.ok) return { error: body.error || ('Could not make a code (' + res.status + ').') };
    if (!body.code || typeof body.code !== 'string') return { error: 'The Worker reply was not valid. Try again.' };
    return { code: body.code };
  },
  /* ADMIN:END */

  // Slim open build for the model: names only, not full stat blocks.
  // The data slice (context) carries the stats; ai-context.js builds it.
  _slimLoadout() {
    try {
      if (typeof S === 'undefined' || !S.loadout) return null;
      const l = S.loadout;
      return {
        name: l.name,
        ship: l.shipName,
        armor: l.armor ? l.armor.name : null,
        weapons: (l.weaponSlots || []).filter(s => s.weapon).map(s => ({ slot: s.position, weapon: s.weapon.name })),
        furniture: (l.furniture || []).filter(f => f.item).map(f => ({ kind: f.kind, furniture: f.item.name })),
        // Center-perk picks live in MasteryTree.center, not in selectedKeys.
        mastery: (typeof MasteryTree !== 'undefined' && MasteryTree.selectedKeys)
          ? [...new Set([...MasteryTree.selectedKeys(), ...Object.values(MasteryTree.center || {})])]
          : [],
      };
    } catch (e) { return null; }
  },

  _contextFor(message) {
    // ai-context.js picks the data slice for the question.
    try {
      if (typeof AiContext !== 'undefined' && AiContext.build) {
        return AiContext.build(message, (typeof S !== 'undefined' ? S.loadout : null)) || '';
      }
    } catch (e) { /* fall through with no context */ }
    return '';
  },

  _fetchJson(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || this.TIMEOUT_MS);
    return fetch(url, { ...options, signal: controller.signal })
      .finally(() => clearTimeout(timer));
  },

  // Worker path: the Worker holds the key, enforces the buddy code + daily
  // cap, logs tokens to KV, and returns { actions, reply, usage }.
  async _sendWorker(text, settings, context, loadout) {
    if (!settings.workerUrl) {
      return { error: 'No Worker URL set. Add it in Settings (or set a personal key for BYOK).' };
    }
    if (!settings.buddyCode) {
      return { error: 'No buddy code set. Type your invite code once in Settings.' };
    }
    let res;
    try {
      res = await this._fetchJson(settings.workerUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Buddy-Code': settings.buddyCode },
        body: JSON.stringify({
          buddyCode: settings.buddyCode,
          messages: [...this.history, { role: 'user', content: text }],
          context: context || undefined,
          loadout: loadout || undefined,
        }),
      });
    } catch (e) {
      return { error: 'Could not reach the Worker. Check signal and try again.' };
    }
    let body = {};
    try { body = await res.json(); } catch (e) { body = {}; }
    if (!res.ok) {
      if (res.status === 403) return { error: 'Unknown buddy code. Check the code in Settings.' };
      if (res.status === 429) return { error: body.error || 'Daily cap reached. Try again tomorrow.' };
      return { error: body.error || ('Worker error (' + res.status + '). Try again.') };
    }
    if (!Array.isArray(body.actions) || typeof body.reply !== 'string') {
      return { error: 'The Worker reply was not valid. Try again.' };
    }
    return { actions: body.actions, reply: body.reply, usage: body.usage || null };
  },

  // BYOK path: personal key, direct to EarthRuntime. Bypasses the Worker and
  // its daily cap — and the Worker's token ledger, so usage for these calls
  // shows on EarthRuntime's own dashboard, not /stats.
  async _sendDirect(text, key, context, loadout) {
    const messages = [{ role: 'system', content: AiSchema.systemPrompt() }];
    if (context) messages.push({ role: 'system', content: 'Game data for this question (from the app\'s own data files — your only source of numbers):\n' + context });
    if (loadout) messages.push({ role: 'system', content: 'The user\'s open build right now:\n' + JSON.stringify(loadout) });
    messages.push(...this.history, { role: 'user', content: text });
    let res;
    try {
      res = await this._fetchJson(AiSchema.EARTHRUNTIME_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({ model: AiSchema.MODEL, messages, temperature: 0.2, max_tokens: 1200 }),
      });
    } catch (e) {
      return { error: 'Could not reach EarthRuntime. Check signal and try again.' };
    }
    let data = {};
    try { data = await res.json(); } catch (e) { data = {}; }
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) return { error: 'That personal key was rejected. Check it in Settings.' };
      return { error: 'EarthRuntime error (' + res.status + '). Try again.' };
    }
    const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    const parsed = AiSchema.parseReply(content);
    if (!parsed) return { error: 'The AI reply was not valid JSON. Try again.' };
    return { actions: parsed.actions, reply: parsed.reply, usage: data.usage || null };
  },

  // One chat turn: send, run the actions, hand the drawer everything it
  // needs to render (reply + Calc numbers + compare deltas + failures).
  // Returns { reply, result, usage } or { error, result? }.
  async send(message) {
    const text = String(message || '').trim();
    if (!text) return { error: 'Say something first.' };
    if (typeof fetch === 'undefined') return { error: 'This WebView cannot reach the network.' };
    const settings = this.settings();
    const context = this._contextFor(text);
    const loadout = this._slimLoadout();
    let out;
    if (settings.byokKey) out = await this._sendDirect(text, settings.byokKey, context, loadout);
    else out = await this._sendWorker(text, settings, context, loadout);
    if (out.error) {
      // Offline safety net (ai-fallback.js, plan step 5): if it can answer
      // from local data, use it — otherwise surface the plain error.
      try {
        if (typeof AiFallback !== 'undefined' && AiFallback.answer) {
          const fb = AiFallback.answer(text);
          if (fb) return fb;
        }
      } catch (e) { /* fall through to the error */ }
      return { error: out.error };
    }
    const result = AiAdapter.execute(out.actions);
    this.history.push({ role: 'user', content: text }, { role: 'assistant', content: out.reply });
    if (this.history.length > 20) this.history = this.history.slice(-20);
    return { reply: out.reply, result, usage: out.usage || null };
  },

  resetHistory() { this.history = []; },
};

if (typeof window !== 'undefined') {
  window.AiSchema = AiSchema;
  window.AiAdapter = AiAdapter;
  window.AiClient = AiClient;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { AiSchema, AiAdapter, AiClient };
}
