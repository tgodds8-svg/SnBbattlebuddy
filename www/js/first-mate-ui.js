/* Shipbuilder First Mate — drawer UI (www/js/first-mate-ui.js).
 *
 * The slide-up bottom sheet the First Mate lives in. Accessible from every
 * tab via the floating button; the bot can switch tabs and the drawer
 * collapses so the change is visible underneath.
 *
 * What it does:
 * - Sends chat through AiClient (Worker by default, BYOK when a personal key
 *   is set) and renders the reply, the before/after Calc numbers, What-If
 *   diff cards, failures and warnings — all from the adapter's result, so
 *   nothing shown here is invented.
 * - Quick-action chips per tab (Build / Optimize / Tree / Tune).
 * - Tree node highlighting: when the bot picks mastery nodes, the picked
 *   nodes get a gold outline on the Tree tab. The highlight survives
 *   MasteryTree.render() (it re-renders the whole SVG) by re-applying after
 *   every render.
 * - First Mate Settings (Tune tab): Worker URL, Buddy Code, personal
 *   EarthRuntime key (BYOK). Stored by AiClient in localStorage; the key
 *   fields are password inputs and are never displayed back.
 * - Owner tab (its own bottom-nav tab): every owner tool lives there —
 *   the owner secret, the code-mint button, and the access requests list.
 *   The tab is locked until the owner secret is typed once (saved on this
 *   phone only); unlocking proves the secret against the Worker before
 *   the tools show.
 * - Buddy access flow: with no code saved, the drawer shows a name +
 *   "Request access" panel instead of chat. The request goes to the
 *   Worker, Luke approves it from his app, and the code lands in the
 *   buddy's app by itself — First Mate then greets them once by name.
 *
 * It never saves a loadout, never calls the provider directly, and never
 * touches the app's data — it only drives AiClient + the app's own render
 * functions. Every global is typeof-guarded so a missing piece degrades to
 * a plain message, never a crash.
 */
'use strict';

const FirstMateUI = {
  // Quick-action chips per tab (plan §3). Tapping one sends it as a message.
  CHIPS: {
    build: ['Fix my weak spots', 'Max DPS for this ship', 'Explain my current synergy'],
    optimize: ['Optimize for the Kraken', 'Tune for La Peste', 'Help me survive'],
    tree: ['Auto-pick nodes for my weapons', 'Why these nodes?'],
    advanced: ['Compare this to a saved build', 'Give me the share code'],
    /* ADMIN:BEGIN */ admin: [], /* ADMIN:END */
  },

  _el(id) { return document.getElementById(id); },
  _currentTab: 'build',
  _highlightedKeys: [],
  _busy: false,

  _statusText() {
    try {
      if (typeof AiClient === 'undefined') return 'First Mate code not loaded.';
      const s = AiClient.settings();
      if (s.byokKey) return 'BYOK key set — direct to EarthRuntime, Worker cap skipped.';
      if (s.workerUrl && s.buddyCode) return 'Worker ready — buddy code set.';
      if (s.workerUrl) return 'No invite code yet — request access in the First Mate chat.';
      return 'Not set up yet — the Worker URL comes pre-filled; request access in the First Mate chat.';
    } catch (e) {
      return 'Settings unavailable.';
    }
  },

  _refreshStatus() {
    const el = this._el('fm-status');
    if (el) el.textContent = this._statusText();
    const settingsStatus = this._el('fm-settings-status');
    if (settingsStatus) settingsStatus.textContent = this._statusText();
  },

  _prefillSettings() {
    try {
      if (typeof AiClient === 'undefined') return;
      const s = AiClient.settings();
      const url = this._el('fm-worker-url');
      const code = this._el('fm-buddy-code');
      const key = this._el('fm-byok-key');
      /* ADMIN:BEGIN */ const admin = this._el('fm-admin-key'); /* ADMIN:END */
      if (url) url.value = s.workerUrl || '';
      if (code) code.value = s.buddyCode || '';
      // Never display the stored keys back — leave the fields blank unless
      // the user types a new one. A blank key field on save keeps the stored
      // key.
      if (key) key.value = '';
      /* ADMIN:BEGIN */ if (admin) admin.value = ''; /* ADMIN:END */
    } catch (e) { /* settings just don't prefill */ }
  },

  _saveSettings() {
    try {
      if (typeof AiClient === 'undefined') return;
      const patch = {};
      const url = this._el('fm-worker-url');
      const code = this._el('fm-buddy-code');
      const key = this._el('fm-byok-key');
      /* ADMIN:BEGIN */ const admin = this._el('fm-admin-key'); /* ADMIN:END */
      if (url) patch.workerUrl = url.value.trim();
      if (code) patch.buddyCode = code.value.trim();
      // Blank key fields = keep whatever is stored (see _prefillSettings).
      if (key && key.value.trim()) patch.byokKey = key.value.trim();
      /* ADMIN:BEGIN */ if (admin && admin.value.trim()) patch.adminKey = admin.value.trim(); /* ADMIN:END */
      AiClient.configure(patch);
      if (key) key.value = '';
      /* ADMIN:BEGIN */ if (admin) admin.value = ''; /* ADMIN:END */
      this._refreshStatus();
      const status = this._el('fm-settings-status');
      if (status) status.textContent = 'Saved. ' + this._statusText();
    } catch (e) {
      const status = this._el('fm-settings-status');
      if (status) status.textContent = 'Could not save settings.';
    }
  },

  /* ADMIN:BEGIN */
  /* -- Admin tab: locked until the admin secret is typed once -- */

  // Show the tools when a secret is already saved on this phone (typed
  // once); otherwise show the lock form. The tools verify the secret on
  // use and surface a wrong one plainly, so a stale secret can't silently
  // pass.
  _refreshAdminLock() {
    const lock = this._el('fm-admin-lock');
    const tools = this._el('fm-admin-tools');
    if (!lock && !tools) return;
    let unlocked = false;
    try {
      if (typeof AiClient !== 'undefined') unlocked = Boolean(AiClient.settings().adminKey);
    } catch (e) { unlocked = false; }
    if (lock) lock.hidden = unlocked;
    if (tools) tools.hidden = !unlocked;
    if (unlocked) this._refreshRequests();
  },

  // Unlock: save the typed secret, then prove it against the Worker
  // (listPendingRequests) before the tools show. A wrong secret is cleared
  // again so it can't linger; a network failure keeps it saved and stays
  // locked with a plain message.
  async _unlockAdmin() {
    const lock = this._el('fm-admin-lock');
    const tools = this._el('fm-admin-tools');
    const status = this._el('fm-admin-lock-status');
    const input = this._el('fm-admin-key');
    const btn = this._el('fm-admin-unlock');
    if (typeof AiClient === 'undefined') {
      if (status) status.textContent = 'First Mate code is not loaded.';
      return;
    }
    const secret = input ? input.value.trim() : '';
    if (!secret) {
      if (status) status.textContent = 'Type the admin secret first.';
      return;
    }
    if (btn) btn.disabled = true;
    if (status) status.textContent = 'Checking…';
    AiClient.configure({ adminKey: secret });
    if (input) input.value = '';
    let out;
    try { out = await AiClient.listPendingRequests(); }
    catch (e) { out = { error: 'Could not reach the Worker. Check signal and try again.' }; }
    if (btn) btn.disabled = false;
    if (out.error) {
      if (/Unknown admin key|Wrong admin secret/i.test(out.error)) {
        AiClient.configure({ adminKey: '' });
        if (status) status.textContent = 'Wrong admin secret.';
      } else if (status) {
        status.textContent = out.error;
      }
      return;
    }
    if (lock) lock.hidden = true;
    if (tools) tools.hidden = false;
    if (status) status.textContent = '';
    this._renderAdminRequests(out.pending || []);
  },

  // Shared renderer for the pending list — used by unlock (already has
  // the list) and by _refreshRequests (fetches it).
  _renderAdminRequests(pending) {
    const list = this._el('fm-requests-list');
    const status = this._el('fm-requests-status');
    if (!list) return;
    list.innerHTML = '';
    if (!pending.length) {
      const empty = document.createElement('div');
      empty.className = 'hint';
      empty.textContent = 'No requests waiting.';
      list.appendChild(empty);
      if (status) status.textContent = '';
      return;
    }
    pending.forEach(req => {
      const row = document.createElement('div');
      row.className = 'fm-request-row';
      const who = document.createElement('span');
      who.className = 'fm-request-name';
      let when = '';
      try { when = req.requestedAt ? new Date(req.requestedAt).toLocaleString() : ''; } catch (e) { when = ''; }
      who.textContent = (req.name || 'Unknown') + (when ? ' · ' + when : '');
      const approve = document.createElement('button');
      approve.type = 'button';
      approve.className = 'btn btn-sm';
      approve.textContent = 'Approve';
      approve.addEventListener('click', () => this._approveRequest(req.deviceId, row, approve));
      row.append(who, approve);
      list.appendChild(row);
    });
    if (status) status.textContent = pending.length + ' waiting.';
  },

  // "Generate buddy code" button: asks the Worker for a fresh invite code.
  // A secret typed in the field counts — it is saved, then used. With no
  // secret anywhere, the plain message says so.
  async _generateCode() {
    const status = this._el('fm-code-status');
    const row = this._el('fm-code-row');
    const codeEl = this._el('fm-new-code');
    const btn = this._el('fm-generate-code');
    if (typeof AiClient === 'undefined') {
      if (status) status.textContent = 'First Mate code is not loaded.';
      return;
    }
    try {
      const admin = this._el('fm-admin-key');
      if (admin && admin.value.trim()) {
        AiClient.configure({ adminKey: admin.value.trim() });
        admin.value = '';
      }
      if (btn) btn.disabled = true;
      if (status) status.textContent = 'Making a code…';
      const out = await AiClient.generateBuddyCode();
      if (out.error) {
        if (row) row.hidden = true;
        if (status) status.textContent = out.error;
        return;
      }
      if (codeEl) codeEl.textContent = out.code;
      if (row) row.hidden = false;
      if (status) status.textContent = 'New buddy code — share it with one person.';
    } catch (e) {
      if (row) row.hidden = true;
      if (status) status.textContent = 'Could not make a code. Try again.';
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  _copyCode() {
    const codeEl = this._el('fm-new-code');
    const status = this._el('fm-code-status');
    const code = codeEl ? codeEl.textContent.trim() : '';
    if (!code) return;
    // Only claim "Copied." when the write actually succeeded — the old
    // code said it unconditionally while the write failed silently.
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code)
          .then(() => { if (status) status.textContent = 'Copied.'; })
          .catch(() => { if (status) status.textContent = 'Copy failed — long-press the code to copy it.'; });
      } else if (status) {
        status.textContent = 'Long-press the code to copy it.';
      }
    } catch (e) {
      if (status) status.textContent = 'Copy failed — long-press the code to copy it.';
    }
  },
  /* ADMIN:END */

  /* -- access requests: buddy asks, Luke approves, code lands by itself -- */

  // First-start greeting, once, after a code lands. Fires on drawer open
  // and right after an approval is picked up — whichever comes first.
  _maybeGreet() {
    try {
      if (typeof AiClient === 'undefined' || !AiClient.consumeGreeting) return;
      const text = AiClient.consumeGreeting();
      if (text) this._bubble(text, 'mate');
    } catch (e) { /* greeting is best-effort */ }
  },

  // Show the request panel only when this phone has no code (and no BYOK
  // key — BYOK users skip the whole flow). If a request is already out,
  // check it once so an approval lands without the buddy doing anything.
  _refreshAccess() {
    const panel = this._el('fm-access');
    if (!panel) return;
    let hasCode = false;
    let requested = false;
    try {
      if (typeof AiClient !== 'undefined') {
        const s = AiClient.settings();
        hasCode = Boolean(s.buddyCode || s.byokKey);
        requested = Boolean(s.accessRequested);
      }
    } catch (e) { hasCode = false; requested = false; }
    panel.hidden = hasCode;
    if (hasCode) { this._maybeGreet(); return; }
    if (requested) {
      const status = this._el('fm-access-status');
      if (status) status.textContent = 'Request sent — waiting for Luke to approve. Tap “Check my request” to see if it landed.';
      this._checkAccess(true);
    }
  },

  async _requestAccess() {
    const status = this._el('fm-access-status');
    const nameEl = this._el('fm-access-name');
    const btn = this._el('fm-request-access');
    if (typeof AiClient === 'undefined') {
      if (status) status.textContent = 'First Mate code is not loaded.';
      return;
    }
    const name = nameEl ? nameEl.value.trim() : '';
    if (btn) btn.disabled = true;
    if (status) status.textContent = 'Sending your request…';
    let out;
    try { out = await AiClient.requestAccess(name); }
    catch (e) { out = { error: 'Could not send the request. Try again.' }; }
    if (btn) btn.disabled = false;
    if (out.error) {
      if (status) status.textContent = out.error;
      return;
    }
    if (out.status === 'approved') {
      if (status) status.textContent = 'Approved — your code is in.';
      this._refreshAccess();
      this._refreshStatus();
      return;
    }
    if (status) status.textContent = 'Request sent — waiting for Luke to approve. Tap “Check my request” to see if it landed.';
  },

  async _checkAccess(silent) {
    const status = this._el('fm-access-status');
    if (typeof AiClient === 'undefined') return;
    let out;
    try { out = await AiClient.checkAccess(); }
    catch (e) { out = { error: 'Could not check. Try again.' }; }
    if (out.error) {
      if (status && !silent) status.textContent = out.error;
      return;
    }
    if (out.status === 'approved') {
      if (status) status.textContent = 'Approved — your code is in.';
      this._refreshAccess();
      this._refreshStatus();
      return;
    }
    if (out.status === 'none') {
      if (status) status.textContent = 'No request found — send one above.';
      return;
    }
    if (status && !silent) status.textContent = "Still waiting — Luke hasn't approved it yet.";
  },

  /* ADMIN:BEGIN */
  // Luke's side: list the waiting requests with an Approve button each.
  async _refreshRequests() {
    const list = this._el('fm-requests-list');
    const status = this._el('fm-requests-status');
    const btn = this._el('fm-check-requests');
    if (typeof AiClient === 'undefined') {
      if (status) status.textContent = 'First Mate code is not loaded.';
      return;
    }
    try {
      const admin = this._el('fm-admin-key');
      if (admin && admin.value.trim()) {
        AiClient.configure({ adminKey: admin.value.trim() });
        admin.value = '';
      }
      if (btn) btn.disabled = true;
      if (status) status.textContent = 'Checking…';
      const out = await AiClient.listPendingRequests();
      if (out.error) {
        if (list) list.innerHTML = '';
        if (status) status.textContent = out.error;
        return;
      }
      this._renderAdminRequests(out.pending || []);
    } catch (e) {
      if (status) status.textContent = 'Could not check requests. Try again.';
    } finally {
      if (btn) btn.disabled = false;
    }
  },
  /* ADMIN:END */

  /* ADMIN:BEGIN */
  // Approve one request: the Worker mints the code and it lands in the
  // buddy's app by itself. Show the code next to the name so Luke can see
  // what went out.
  async _approveRequest(deviceId, row, btn) {
    const status = this._el('fm-requests-status');
    if (typeof AiClient === 'undefined') return;
    if (btn) btn.disabled = true;
    let out;
    try { out = await AiClient.approveRequest(deviceId); }
    catch (e) { out = { error: 'Could not approve. Try again.' }; }
    if (out.error) {
      if (status) status.textContent = out.error;
      if (btn) btn.disabled = false;
      return;
    }
    if (row) {
      const code = document.createElement('strong');
      code.className = 'fm-code';
      code.textContent = out.code;
      const approveBtn = row.querySelector('button');
      if (approveBtn) approveBtn.remove();
      row.appendChild(code);
    }
    if (status) status.textContent = 'Approved — the code went to their app by itself.';
  },
  /* ADMIN:END */

  /* -- chips -- */

  _renderChips() {
    const wrap = this._el('fm-chips');
    if (!wrap) return;
    const chips = this.CHIPS[this._currentTab] || this.CHIPS.build;
    wrap.innerHTML = '';
    chips.forEach(text => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fm-chip';
      b.textContent = text;
      b.addEventListener('click', () => this.send(text));
      wrap.appendChild(b);
    });
  },

  _setTab(tab) {
    this._currentTab = tab || 'build';
    this._renderChips();
    /* ADMIN:BEGIN */ if (tab === 'admin') this._refreshAdminLock(); /* ADMIN:END */
  },

  /* -- tree highlighting -- */

  highlightNodes(keys) {
    this._highlightedKeys = Array.isArray(keys) ? [...keys] : [];
    const svg = this._el('tree-svg');
    if (!svg) return;
    svg.querySelectorAll('[data-key]').forEach(el => el.classList.remove('fm-picked'));
    if (!this._highlightedKeys.length) return;
    const wanted = new Set(this._highlightedKeys);
    svg.querySelectorAll('[data-key]').forEach(el => {
      if (wanted.has(el.getAttribute('data-key'))) el.classList.add('fm-picked');
    });
  },

  // Re-apply the highlight after the tree re-renders (render() rebuilds the
  // whole SVG, which wipes element classes).
  _wrapTreeRender() {
    try {
      if (typeof MasteryTree === 'undefined' || !MasteryTree.render || MasteryTree.render._fmWrapped) return;
      const original = MasteryTree.render.bind(MasteryTree);
      const self = this;
      const wrapped = function () {
        const out = original();
        self.highlightNodes(self._highlightedKeys);
        return out;
      };
      wrapped._fmWrapped = true;
      MasteryTree.render = wrapped;
    } catch (e) { /* highlighting just won't survive re-renders */ }
  },

  // Keep the chips in sync when the app changes tab (bottom nav taps, the
  // bot's switchTab, or any other caller).
  _wrapSwitchTab() {
    try {
      if (typeof switchTab !== 'function' || switchTab._fmWrapped) return;
      const original = switchTab;
      const self = this;
      const wrapped = function (name) {
        const out = original(name);
        self._setTab(name);
        return out;
      };
      wrapped._fmWrapped = true;
      window.switchTab = wrapped;
    } catch (e) { /* chips just won't follow tab changes */ }
  },

  /* -- messages -- */

  _bubble(text, cls) {
    const wrap = this._el('fm-messages');
    if (!wrap) return null;
    const div = document.createElement('div');
    div.className = 'fm-msg ' + (cls || 'mate');
    div.textContent = text;
    wrap.appendChild(div);
    wrap.scrollTop = wrap.scrollHeight;
    return div;
  },

  _fmt(n) {
    if (typeof n !== 'number' || !isFinite(n)) return '—';
    return Math.round(n).toLocaleString('en-US');
  },

  _renderResult(result) {
    if (!result) return;
    const wrap = this._el('fm-messages');
    if (!wrap) return;
    const nums = result.numbers || {};
    if (nums.before && nums.after) {
      const before = nums.before.sustainedDps;
      const after = nums.after.sustainedDps;
      if (typeof before === 'number' && typeof after === 'number' && before !== after) {
        const delta = after - before;
        const sign = delta >= 0 ? '+' : '−';
        this._bubble(
          'DPS ' + this._fmt(before) + ' → ' + this._fmt(after) + ' (' + sign + this._fmt(Math.abs(delta)) + ') · Alpha ' +
          this._fmt(nums.before.broadsideAlpha) + ' → ' + this._fmt(nums.after.broadsideAlpha),
          'num'
        );
      }
    }
    if (result.savedDiff) this._renderDiffCard(result.savedDiff);
    // Share code: show it in the chat so a failed clipboard write still
    // leaves the user with the code (the reply text alone claims "copied").
    (result.applied || []).forEach(a => {
      if (a.action === 'copyShareCode' && a.code) this._bubble(a.code, 'num');
    });
    (result.failed || []).forEach(f => {
      this._bubble("Couldn't do: " + (f.action || '?') + ' — ' + (f.error || 'failed'), 'err');
    });
    (result.warnings || []).forEach(w => this._bubble(w, 'warn'));
  },

  _renderDiffCard(cmp) {
    const wrap = this._el('fm-messages');
    if (!wrap || !cmp) return;
    const card = document.createElement('div');
    card.className = 'fm-diff';
    const a = cmp.a || {};
    const b = cmp.b || {};
    const pct = (v) => (typeof v === 'number' ? (v >= 0 ? '+' : '') + v.toFixed(1) + '%' : '—');
    const title = document.createElement('div');
    title.className = 'fm-diff-title';
    title.textContent = 'What-If: ' + (a.name || 'open build') + ' vs ' + (b.name || 'saved');
    card.appendChild(title);
    const rows = [
      ['Sustained DPS', this._fmt(a.sustainedDps), this._fmt(b.sustainedDps), pct(cmp.sustainedDeltaPct)],
      ['Broadside Alpha', this._fmt(a.broadsideAlpha), this._fmt(b.broadsideAlpha), pct(cmp.alphaDeltaPct)],
    ];
    rows.forEach(([label, av, bv, d]) => {
      const row = document.createElement('div');
      row.className = 'fm-diff-row';
      row.innerHTML = '';
      const l = document.createElement('span'); l.textContent = label;
      const v = document.createElement('span'); v.textContent = av + ' → ' + bv;
      const dd = document.createElement('strong'); dd.textContent = d;
      row.append(l, v, dd);
      card.appendChild(row);
    });
    wrap.appendChild(card);
    wrap.scrollTop = wrap.scrollHeight;
  },

  /* -- drawer open/close -- */

  open() {
    const d = this._el('fm-drawer');
    if (d) {
      if (d._closeTimer) { clearTimeout(d._closeTimer); d._closeTimer = null; }
      d.classList.remove('is-closing');
      d.hidden = false;
    }
    this._refreshAccess();
    const input = this._el('fm-input');
    if (input) input.focus();
  },

  close() {
    const d = this._el('fm-drawer');
    if (!d || d.hidden) return;
    if (d._closeTimer) { clearTimeout(d._closeTimer); d._closeTimer = null; }
    d.classList.add('is-closing');
    d._closeTimer = setTimeout(() => { d.hidden = true; d.classList.remove('is-closing'); d._closeTimer = null; }, 140);
  },

  toggle() {
    const d = this._el('fm-drawer');
    if (!d) return;
    if (d.hidden) this.open();
    else this.close();
  },

  /* -- send -- */

  async send(text) {
    const raw = String(text || '').trim();
    if (!raw || this._busy) return;
    if (typeof AiClient === 'undefined') {
      this._bubble('First Mate code is not loaded — the AI scripts did not load. Close and reopen the app.', 'err');
      return;
    }
    this.open();
    // No code yet and no BYOK key: the chat can't run — point at the
    // request panel instead of sending into a wall. The typed message stays
    // in the box for after the code lands.
    if (typeof AiClient !== 'undefined') {
      try {
        const s = AiClient.settings();
        if (!s.buddyCode && !s.byokKey) {
          this._bubble('No invite code yet — type your name above and tap “Request access”. Luke approves it and your code lands here by itself.', 'mate');
          return;
        }
      } catch (e) { /* fall through and let send() surface its own error */ }
    }
    this._busy = true;
    const input = this._el('fm-input');
    const sendBtn = this._el('fm-send');
    if (input) input.value = '';
    if (sendBtn) sendBtn.disabled = true;
    this._bubble(raw, 'user');
    const thinking = this._bubble('…', 'mate thinking');
    let out;
    try {
      out = await AiClient.send(raw);
    } catch (e) {
      out = { error: 'Something went wrong sending that. Try again.' };
    }
    if (thinking) thinking.remove();
    if (out.error) {
      this._bubble(out.error + ' (Offline answers still work for optimizer, swaps and numbers.)', 'err');
      if (out.result) this._renderResult(out.result);
    } else {
      this._bubble(out.reply || '(No reply.)', 'mate');
      if (out.result) {
        this._renderResult(out.result);
        // The bot picked mastery nodes: outline them on the Tree tab.
        const picked = (out.result.applied || []).some(a => a.action === 'setMasteryNodes');
        if (picked && typeof MasteryTree !== 'undefined' && MasteryTree.selectedKeys) {
          try { this.highlightNodes(MasteryTree.selectedKeys()); } catch (e) { /* highlighting is best-effort */ }
        }
        // The bot switched tab: collapse the drawer so the change is visible.
        const switched = (out.result.applied || []).some(a => a.action === 'switchTab');
        if (switched) setTimeout(() => this.close(), 450);
      }
    }
    this._busy = false;
    if (sendBtn) sendBtn.disabled = false;
    if (input) input.focus();
  },

  /* -- init -- */

  init() {
    const fab = this._el('fm-fab');
    if (fab) fab.addEventListener('click', () => this.toggle());
    const closeBtn = this._el('fm-close');
    if (closeBtn) closeBtn.addEventListener('click', () => this.close());
    const sendBtn = this._el('fm-send');
    if (sendBtn) sendBtn.addEventListener('click', () => {
      const input = this._el('fm-input');
      if (input) this.send(input.value);
    });
    const input = this._el('fm-input');
    if (input) {
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); this.send(input.value); }
      });
    }
    const newChat = this._el('fm-new-chat');
    if (newChat) newChat.addEventListener('click', () => {
      try { if (typeof AiClient !== 'undefined') AiClient.resetHistory(); } catch (e) { /* ignore */ }
      const wrap = this._el('fm-messages');
      if (wrap) wrap.innerHTML = '';
      this._bubble('Fresh chat — history is in-memory only, so this starts clean.', 'mate');
    });
    const saveBtn = this._el('fm-save-settings');
    if (saveBtn) saveBtn.addEventListener('click', () => this._saveSettings());
    /* ADMIN:BEGIN */
    const genBtn = this._el('fm-generate-code');
    if (genBtn) genBtn.addEventListener('click', () => this._generateCode());
    const copyBtn = this._el('fm-copy-code');
    if (copyBtn) copyBtn.addEventListener('click', () => this._copyCode());
    /* ADMIN:END */
    const reqBtn = this._el('fm-request-access');
    if (reqBtn) reqBtn.addEventListener('click', () => this._requestAccess());
    const chkBtn = this._el('fm-check-access');
    if (chkBtn) chkBtn.addEventListener('click', () => this._checkAccess(false));
    /* ADMIN:BEGIN */
    const reqsBtn = this._el('fm-check-requests');
    if (reqsBtn) reqsBtn.addEventListener('click', () => this._refreshRequests());
    const unlockBtn = this._el('fm-admin-unlock');
    if (unlockBtn) unlockBtn.addEventListener('click', () => this._unlockAdmin());
    /* ADMIN:END */
    // Bottom-nav taps also change the tab — chips follow.
    document.querySelectorAll('.btab[data-tab]').forEach(b => {
      b.addEventListener('click', () => this._setTab(b.getAttribute('data-tab')));
    });
    this._wrapSwitchTab();
    this._wrapTreeRender();
    this._prefillSettings();
    this._refreshStatus();
    this._refreshAccess();
    this._renderChips();
    this._bubble('First Mate here. Tell me what to build, or tap a chip — I drive the app, and the numbers are always the app\'s own math.', 'mate');
  },
};

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => FirstMateUI.init());
  } else {
    FirstMateUI.init();
  }
}
if (typeof window !== 'undefined') window.FirstMateUI = FirstMateUI;
if (typeof module !== 'undefined' && module.exports) module.exports = { FirstMateUI };
