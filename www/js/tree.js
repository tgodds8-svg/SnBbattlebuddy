/* Interactive seasonal mastery tree — Y3S2 (Offline-Safe & Live-Synced).
 * Reads directly from DB.masteryTree (with fetch fallback) so Android WebViews
 * and local file:// launches load the 565-node map reliably without CORS errors.
 */
'use strict';

const MasteryTree = {
  PRESET_COUNTS: {
    'Hardened Munitions': 1, 'Volatile Arsenal': 1, 'Adaptive Arsenal': 1,
    'Impetus Order': 1, 'Vital Strike': 1, 'Fire And Steel': 1,
    'Deadeye': 12, 'Enhanced Damage': 12, 'Ready Fire': 8, 'Swift Strikes': 4,
    'Reactive Compounds': 10,
    'Persistent Compounds': 5, 'Enhanced Payload': 5, 'Concentrated Payload': 5,
    'Heavy Shot Lg': 7, 'Precision Shot': 3, 'Carved Shot Lg': 2, 'Long Gun Drills': 1
  },

  selected: new Set(),
  nodes: [],
  byKey: {},
  // Center picks are NODE KEYS (e.g. 'SPBF'), not the nodes' `id` fields —
  // byKey is keyed by `key`, so an id here never resolves and the tier lines
  // show "none". (The old defaults held ids: 'batteringForce' etc.)
  center: { '10': 'SPBF', '30': 'SPWF', '50': 'SPSO' },
  zoom: 1,
  searchQuery: '',
  // View state for pinch/pan: null = centered on the map. Gestures and the
  // +/−/Reset buttons all read/write the same zoom + view, so they stay in sync.
  view: null,
  _bounds: null,
  _pointers: null,
  _dragging: false,
  _pinched: false,
  _suppressClick: false,

  clusterColor(name) {
    if (name === 'Reactive Compounds') return '#ff8c42';
    if (name === 'Persistent Compounds' || name === 'Enhanced Payload' || name === 'Concentrated Payload') return '#b388ff';
    if (name === 'Heavy Shot Lg' || name === 'Precision Shot' || name === 'Carved Shot Lg' || name === 'Long Gun Drills') return '#4dd0e1';
    return '#f5d76e';
  },

  selectedKeys() {
    return Array.from(this.selected);
  },

  save() {
    try {
      localStorage.setItem('snb-tree', JSON.stringify({
        sel: Array.from(this.selected),
        center: this.center
      }));
    } catch (e) {}
  },

  loadSaved() {
    try {
      const raw = JSON.parse(localStorage.getItem('snb-tree') || 'null');
      if (raw && Array.isArray(raw.sel)) {
        raw.sel.forEach(k => this.selected.add(k));
      }
      if (raw && raw.center) {
        // Stored raw — resolved to node keys in applyTreeData, once the
        // nodes exist (old saves hold node `id`s like 'batteringForce';
        // current saves hold keys like 'SPBF').
        this.center = { ...this.center, ...raw.center };
      }
    } catch (e) {}
  },

  // A center value may be a node key ('SPBF') or a legacy node id
  // ('batteringForce'). Returns the key, or null when it matches nothing.
  _resolveCenterKey(v) {
    if (!v) return null;
    if (this.byKey[v]) return v;
    const hit = this.nodes.find(n => n.id === v);
    return hit ? hit.key : null;
  },

  presetKeys() {
    const counts = {};
    const out = [];
    this.nodes.forEach(n => {
      const want = this.PRESET_COUNTS[n.name];
      if (!want) return;
      counts[n.name] = (counts[n.name] || 0) + 1;
      if (counts[n.name] <= want) out.push(n.key);
    });
    return out;
  },

  parsePct(effect) {
    const m = /^(Weapon Damage|Weapon Weakpoint \(Critical\) Damage|Weapon Reload Time|Weapon Projectile Speed) ([+-]?\d+)%/.exec(effect || '');
    return m ? { label: m[1], value: parseInt(m[2], 10) } : null;
  },

  // Current viewBox from zoom + pan center (map center when view is null).
  _viewBox() {
    const b = this._bounds;
    if (!b) return null;
    const w = b.baseW / this.zoom;
    const h = b.baseH / this.zoom;
    const cx = this.view ? this.view.cx : b.cx;
    const cy = this.view ? this.view.cy : b.cy;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  },

  // Apply zoom/pan to the SVG without rebuilding the nodes (cheap, used
  // during gestures and by the zoom buttons).
  applyView() {
    const svg = document.getElementById('tree-svg');
    const vb = this._viewBox();
    if (!svg || !vb) return;
    svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  },

  resetView() {
    this.zoom = 1;
    this.view = null;
    this.applyView();
  },

  // Screen point -> SVG coords under the current viewBox.
  _screenToSvg(clientX, clientY) {
    const svg = document.getElementById('tree-svg');
    const vb = this._viewBox();
    if (!svg || !vb) return null;
    const r = svg.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return {
      x: vb.x + (clientX - r.left) * vb.w / r.width,
      y: vb.y + (clientY - r.top) * vb.h / r.height,
      rect: r
    };
  },

  _clampView() {
    const b = this._bounds;
    if (!b || !this.view) return;
    this.view.cx = Math.min(b.cx + b.baseW, Math.max(b.cx - b.baseW, this.view.cx));
    this.view.cy = Math.min(b.cy + b.baseH, Math.max(b.cy - b.baseH, this.view.cy));
  },

  // Pinch to zoom (toward the pinch center) + drag to pan, with tap
  // detection so node taps still select. Pointer Events cover touch + mouse.
  bindGestures() {
    const svg = document.getElementById('tree-svg');
    if (!svg || svg._gesturesBound) return;
    svg._gesturesBound = true;
    const TAP_PX = 8;
    const self = this;
    let pointers = new Map(); // pointerId -> {x, y}
    let downPos = null; // {x, y} of the single-pointer start
    let pinch = null; // {startDist, startMid, startZoom, startView}

    const midOf = () => {
      const pts = Array.from(pointers.values());
      return { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    };
    const distOf = () => {
      const pts = Array.from(pointers.values());
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    };
    const armClickGuard = () => {
      self._suppressClick = true;
      setTimeout(() => { self._suppressClick = false; }, 350);
    };

    svg.addEventListener('pointerdown', e => {
      if (!self._bounds || !self.nodes.length) return;
      try { svg.setPointerCapture(e.pointerId); } catch (_) {}
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        // Second finger down: switch from pan to pinch.
        const mid = midOf();
        pinch = {
          startDist: Math.max(distOf(), 1),
          startMid: mid,
          startZoom: self.zoom,
          startView: self.view ? { ...self.view } : { cx: self._bounds.cx, cy: self._bounds.cy }
        };
        self._dragging = false;
        downPos = null;
      } else if (pointers.size === 1) {
        downPos = { x: e.clientX, y: e.clientY };
        self._dragging = false;
      }
    });

    svg.addEventListener('pointermove', e => {
      if (!pointers.has(e.pointerId) || !self._bounds) return;
      const prev = pointers.get(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2 && pinch) {
        self._pinched = true;
        const mid = midOf();
        const d = Math.max(distOf(), 1);
        // SVG point under the pinch midpoint, under the OLD viewBox.
        const p = self._screenToSvg(mid.x, mid.y);
        if (!p) return;
        const newZoom = Math.min(3.5, Math.max(0.75, +(pinch.startZoom * d / pinch.startDist).toFixed(3)));
        self.zoom = newZoom;
        // Keep p under the same screen point at the new zoom.
        const w2 = self._bounds.baseW / newZoom;
        const h2 = self._bounds.baseH / newZoom;
        const r = p.rect;
        const cx2 = p.x - (mid.x - r.left - r.width / 2) * (w2 / r.width);
        const cy2 = p.y - (mid.y - r.top - r.height / 2) * (h2 / r.height);
        self.view = { cx: cx2, cy: cy2 };
        self._clampView();
        self.applyView();
      } else if (pointers.size === 1 && downPos) {
        const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
        if (moved > TAP_PX) self._dragging = true;
        if (self._dragging) {
          const vb = self._viewBox();
          const r = svg.getBoundingClientRect();
          if (!vb || !r.width) return;
          const dxSvg = (e.clientX - prev.x) * vb.w / r.width;
          const dySvg = (e.clientY - prev.y) * vb.h / r.height;
          const cur = self.view ? { ...self.view } : { cx: self._bounds.cx, cy: self._bounds.cy };
          self.view = { cx: cur.cx - dxSvg, cy: cur.cy - dySvg };
          self._clampView();
          self.applyView();
        }
      }
    });

    const endPointer = e => {
      if (!pointers.has(e.pointerId)) return;
      const wasPinch = pointers.size === 2;
      pointers.delete(e.pointerId);
      if (wasPinch) {
        // Pinch over: the lifted finger's click must not select a node.
        armClickGuard();
        pinch = null;
        self._pinched = false;
        // Remaining finger becomes a fresh pan baseline (no jump).
        const rest = Array.from(pointers.values())[0];
        if (rest) downPos = { x: rest.x, y: rest.y };
        self._dragging = false;
      } else if (pointers.size === 0) {
        if (self._dragging) armClickGuard();
        downPos = null;
        self._dragging = false;
      }
    };
    svg.addEventListener('pointerup', endPointer);
    svg.addEventListener('pointercancel', e => {
      pointers.delete(e.pointerId);
      pinch = null;
      downPos = null;
      self._dragging = false;
      self._pinched = false;
    });

    // Capture-phase click guard: a pointerup that ended a drag/pinch must not
    // toggle a node. Runs before the nodes' own click handlers.
    svg.addEventListener('click', e => {
      if (self._suppressClick) {
        e.stopPropagation();
        e.preventDefault();
        self._suppressClick = false;
      }
    }, true);
  },

  render() {
    const svg = document.getElementById('tree-svg');
    if (!svg || !this.nodes.length) return;

    const xs = this.nodes.map(n => n.position.x);
    const ys = this.nodes.map(n => n.position.y);
    const minX = Math.min(...xs) - 50;
    const maxX = Math.max(...xs) + 50;
    const minY = Math.min(...ys) - 50;
    const maxY = Math.max(...ys) + 50;

    const baseW = maxX - minX;
    const baseH = maxY - minY;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    this._bounds = { minX, maxX, minY, maxY, baseW, baseH, cx, cy };

    this.applyView();

    const q = this.searchQuery.trim().toLowerCase();
    const parts = [];

    // Astrolabe hub — the golden heart of the constellation (decorative,
    // pointer-events off so it never blocks node taps).
    parts.push(`<g pointer-events="none" opacity="0.9">` +
      `<circle cx="${cx}" cy="${cy}" r="150" fill="none" stroke="#E8A825" stroke-width="1.5" opacity="0.5"/>` +
      `<circle cx="${cx}" cy="${cy}" r="110" fill="none" stroke="#E8A825" stroke-width="1" opacity="0.35"/>` +
      `<circle cx="${cx}" cy="${cy}" r="70" fill="rgba(232,168,37,0.08)" stroke="#E8A825" stroke-width="2"/>` +
      `<path d="M ${cx} ${cy - 90} L ${cx + 14} ${cy - 14} L ${cx + 90} ${cy} L ${cx + 14} ${cy + 14} L ${cx} ${cy + 90} L ${cx - 14} ${cy + 14} L ${cx - 90} ${cy} L ${cx - 14} ${cy - 14} Z" fill="none" stroke="#E8A825" stroke-width="1.5" opacity="0.7"/>` +
      `</g>`);

    // Draw prerequisite edges subtly for visual clarity
    this.nodes.forEach(n => {
      (n.requisite || []).forEach(reqKey => {
        const parent = this.byKey[reqKey];
        if (!parent) return;
        const activeEdge = this.selected.has(n.key) && this.selected.has(parent.key);
        parts.push(`<line x1="${parent.position.x}" y1="${parent.position.y}" x2="${n.position.x}" y2="${n.position.y}" stroke="${activeEdge ? '#E8A825' : '#1a2c44'}" stroke-width="${activeEdge ? 3 : 1.5}" />`);
      });
    });

    // Draw nodes
    this.nodes.forEach(n => {
      const isSel = this.selected.has(n.key);
      const isCenter = n.role === 'seasonalPerk';
      const isKey = n.role === 'keyBuff';
      const isMatch = q && (n.name.toLowerCase().includes(q) || (n.effect || '').toLowerCase().includes(q));

      const r = isCenter ? 24 : (isKey ? 17 : 11);
      const fill = isSel ? this.clusterColor(n.name) : (isMatch ? '#3fd0c9' : '#16202e');
      const stroke = isMatch ? '#3fd0c9' : (isSel ? '#E8A825' : '#6c7c94');
      const sw = isMatch ? 4 : 2;
      const tip = `${n.name} — ${n.effect || ''}`.replace(/"/g, '&quot;');

      if (isSel && !isCenter) {
        parts.push(`<circle cx="${n.position.x}" cy="${n.position.y}" r="${r + 6}" fill="none" stroke="#E8A825" stroke-width="1.5" opacity="0.55" pointer-events="none" />`);
      }
      if (isCenter) {
        const x = n.position.x, y = n.position.y;
        parts.push(`<polygon points="${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" data-key="${n.key}"><title>${tip}</title></polygon>`);
      } else {
        parts.push(`<circle cx="${n.position.x}" cy="${n.position.y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" data-key="${n.key}"><title>${tip}</title></circle>`);
      }
    });

    svg.innerHTML = parts.join('');
    svg.querySelectorAll('[data-key]').forEach(el => {
      el.addEventListener('click', () => {
        const k = el.getAttribute('data-key');
        const added = !this.selected.has(k);
        if (added) this.selected.add(k);
        else this.selected.delete(k);
        // Tapping a center-perk node on the map makes it that tier's pick —
        // the dropdown and the DPS both follow. (Tapping it off leaves the
        // tier's pick as-is: a tier always has one.)
        if (added) {
          const n = this.byKey[k];
          if (n && n.role === 'seasonalPerk' && ['10', '30', '50'].includes(String(n.group))) {
            this.center[String(n.group)] = k;
            const sel = document.getElementById('center-' + n.group);
            if (sel) sel.value = k;
          }
        }
        this.save();
        this.render();
        this.showNodeCard(k);
        if (typeof refreshNumbers === 'function') refreshNumbers();
      });
    });

    this.updatePanel();
  },

  showNodeCard(key) {
    const n = this.byKey[key];
    const card = document.getElementById('tree-node-card');
    if (!card || !n) return;
    const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    set('tree-node-name', n.name || key);
    set('tree-node-effect', n.effect || '');
    const sel = this.selected.has(key);
    set('tree-node-meta', `${sel ? '● Selected' : '○ Not selected'} · Cost ${n.cost || 1} pt${(n.cost || 1) > 1 ? 's' : ''} · ${n.role === 'seasonalPerk' ? 'Seasonal Perk' : n.role === 'keyBuff' ? 'Key Buff' : 'Node'}${n.group ? ' · Group ' + n.group : ''}`);
    card.hidden = false;
  },

  updatePanel() {
    const countEl = document.getElementById('tree-count');
    if (countEl) {
      const over = this.selected.size > 90 ? ' ⚠ over 90 cap' : '';
      countEl.textContent = `${this.selected.size} / 80 preset · / 90 max${over}`;
    }

    const groups = {};
    this.selected.forEach(k => {
      const n = this.byKey[k];
      if (!n) return;
      groups[n.name] = (groups[n.name] || 0) + 1;
    });
    const names = Object.keys(groups).sort();
    const listEl = document.getElementById('tree-selected-list');
    if (listEl) {
      listEl.innerHTML = names.length
        ? names.map(nm => `<div class="tree-chip">${nm} <b>×${groups[nm]}</b></div>`).join('')
        : '<p class="hint">Tap nodes on the map to select, or load the preset allocation.</p>';
    }

    const sums = {};
    this.selected.forEach(k => {
      const n = this.byKey[k];
      if (!n) return;
      const p = this.parsePct(n.effect);
      if (p) sums[p.label] = (sums[p.label] || 0) + p.value;
    });
    const mathEl = document.getElementById('tree-math');
    if (mathEl) {
      const lines = Object.keys(sums).map(lb => {
        const v = sums[lb];
        return `<div>${lb}: <strong>${v > 0 ? '+' : ''}${v}%</strong> <span class="hint">(sum of node texts)</span></div>`;
      });
      mathEl.innerHTML = (lines.length ? lines.join('') : '<p class="hint">No simple % stat nodes selected yet.</p>') +
        '<p class="hint">Stacking mode (additive vs multiplicative) is configurable in the Tune tab.</p>';
    }

    const cEl = document.getElementById('tree-center');
    if (cEl) {
      cEl.innerHTML = ['10', '30', '50'].map(tier => {
        const n = this.byKey[this.center[tier]];
        return `<div><strong>Tier ${tier}:</strong> ${n ? `${n.name} — ${n.effect}` : 'none'}</div>`;
      }).join('');
    }
    const noteEl = document.getElementById('tree-unstoppable-note');
    if (noteEl) noteEl.hidden = this.center['10'] !== 'SPUF';
  },

  buildCenterSelects() {
    ['10', '30', '50'].forEach(tier => {
      const sel = document.getElementById('center-' + tier);
      if (!sel) return;
      sel.innerHTML = '';
      this.nodes
        .filter(n => n.role === 'seasonalPerk' && String(n.group) === tier)
        .forEach(n => {
          const o = document.createElement('option');
          o.value = n.key;
          o.textContent = n.name;
          sel.appendChild(o);
        });
      sel.value = this.center[tier];
      sel.addEventListener('change', () => {
        this.center[tier] = sel.value;
        this.save();
        this.updatePanel();
        // A center pick feeds the DPS (buildCtx merges the center keys), so
        // the numbers must refresh — the old handler never did.
        if (typeof refreshNumbers === 'function') refreshNumbers();
      });
    });
  },

  bindControls() {
    const btnOpt = document.getElementById('btn-tree-optimum');
    const btnClear = document.getElementById('btn-tree-clear');
    const btnZoomIn = document.getElementById('btn-tree-zoom-in');
    const btnZoomOut = document.getElementById('btn-tree-zoom-out');
    const btnZoomReset = document.getElementById('btn-tree-reset');
    const searchInp = document.getElementById('tree-search');
    const syncChk = document.getElementById('tree-apply-dps');
    const nodeClose = document.getElementById('tree-node-close');

    if (nodeClose) nodeClose.addEventListener('click', () => {
      const card = document.getElementById('tree-node-card');
      if (card) card.hidden = true;
    });

    if (btnOpt) btnOpt.addEventListener('click', () => {
      this.selected = new Set(this.presetKeys());
      this.save();
      this.render();
      if (typeof refreshNumbers === 'function') refreshNumbers();
    });
    if (btnClear) btnClear.addEventListener('click', () => {
      this.selected = new Set();
      this.save();
      this.render();
      if (typeof refreshNumbers === 'function') refreshNumbers();
    });
    if (btnZoomIn) btnZoomIn.addEventListener('click', () => {
      this.zoom = Math.min(3.5, +(this.zoom + 0.35).toFixed(2));
      // Cheap view change only — a full render() rebuilds all 565 nodes
      // and rebinds every click handler for a zoom step.
      this.applyView();
    });
    if (btnZoomOut) btnZoomOut.addEventListener('click', () => {
      this.zoom = Math.max(0.75, +(this.zoom - 0.35).toFixed(2));
      this.applyView();
    });
    if (btnZoomReset) btnZoomReset.addEventListener('click', () => {
      this.resetView();
    });
    if (searchInp) searchInp.addEventListener('input', e => {
      // Debounced: a full 565-node rebuild on every keystroke is janky.
      clearTimeout(this._searchTimer);
      this._searchTimer = setTimeout(() => {
        this.searchQuery = e.target.value;
        this.render();
      }, 150);
    });
    if (syncChk) syncChk.addEventListener('change', () => {
      if (typeof refreshNumbers === 'function') refreshNumbers();
    });
  },

  async init() {
    this.bindControls();
    this.bindGestures();
    this.loadSaved();

    const applyTreeData = (d) => {
      this.nodes = (d && d.nodes) || [];
      this.byKey = {};
      this.nodes.forEach(n => { this.byKey[n.key] = n; });
      // Resolve center picks to node keys now that the nodes exist.
      const resolved = {};
      Object.entries(this.center).forEach(([tier, v]) => {
        const key = this._resolveCenterKey(v);
        if (key) resolved[tier] = key;
      });
      this.center = { ...this.center, ...resolved };
      const errEl = document.getElementById('tree-error');
      if (errEl) errEl.hidden = this.nodes.length > 0;
      if (this.nodes.length) {
        this.buildCenterSelects();
        this.render();
      }
    };

    // Reuse DB.masteryTree if already loaded by data.js
    if (typeof DB !== 'undefined' && DB.masteryTree && Array.isArray(DB.masteryTree.nodes) && DB.masteryTree.nodes.length) {
      applyTreeData(DB.masteryTree);
      return;
    }

    try {
      const res = await fetch('data/mastery_tree_y3s2.json');
      const data = await res.json();
      applyTreeData(data);
    } catch (e) {
      const errEl = document.getElementById('tree-error');
      if (errEl) errEl.hidden = false;
    }
  }
};

window.MasteryTree = MasteryTree;
