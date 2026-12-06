// HUD: hotbar, touch joystick, action buttons, status pill, toasts and menu.
import { HOTBAR, PALETTE, BLOCKS } from './blocks.js';
import { iconUrl } from './textures.js';

const WEATHER_ICON = { clear: '☀', rain: '☂', storm: '⚡', snow: '❄' };
const pad = (n) => String(n).padStart(2, '0');

export class HUD {
  constructor(opts) {
    this.o = opts;
    this.input = { forward: 0, strafe: 0, jump: false, sprint: false, sneak: false };
    this.slots = [];
    this.loadout = HOTBAR.map((b) => b.id);
    this.inv = {};
    this.blockIcons = {};
    this.selected = 0;
    this.menuOpen = false;
    this.coordsOn = false;
    this.autoStepOn = true;
    this.fogDistance = 120;
    this.ghostOn = true;
    this.rayTraceOn = true;
    this.grassOn = true;
    this.flyOn = false;
    this.soundOn = true;
    this.resetArmed = false;
    this.panelOpen = false;
    this.bpCategory = null;
    this.panelFocus = 0;
    this.dragPress = null;
    this.ghost = null;
    this._resetTimer = 0;
    this._statusClock = 0;
    this._lastCoords = '';
    this._toastTimer = 0;

    this.el = {
      hud: document.getElementById('hud'),
      loading: document.getElementById('loading'),
      enter: document.getElementById('enterBtn'),
      fill: document.getElementById('loadFill'),
      status: document.getElementById('loadStatus'),
      hotbar: document.getElementById('hotbar'),
      clock: document.getElementById('clock'),
      weather: document.getElementById('weatherLabel'),
      skyIcon: document.getElementById('skyIcon'),
      toast: document.getElementById('toast'),
      mineMeter: document.getElementById('mineMeter'),
      coords: document.getElementById('coords'),
      menu: document.getElementById('menu'),
      menuBtn: document.getElementById('menuBtn'),
      blocksBtn: document.getElementById('blocksBtn'),
      blockPanel: document.getElementById('blockPanel'),
      blockCats: document.getElementById('blockCats'),
      blockGrid: document.getElementById('blockGrid'),
      closeBlockPanel: document.getElementById('closeBlockPanel'),
      closeMenu: document.getElementById('closeMenu'),
      soundBtn: document.getElementById('soundBtn'),
      soundBtn2: document.getElementById('soundBtn2'),
      worldSeg: document.getElementById('worldSeg'),
      skySeg: document.getElementById('skySeg'),
      nightSeg: document.getElementById('nightSeg'),
      weatherSeg: document.getElementById('weatherSeg'),
      flyBtn: document.getElementById('flyBtn'),
      autoStepBtn: document.getElementById('autoStepBtn'),
      ghostBtn: document.getElementById('ghostBtn'),
      rayTraceBtn: document.getElementById('rayTraceBtn'),
      grassBtn: document.getElementById('grassBtn'),
      fps: document.getElementById('fps'),
      fogRange: document.getElementById('fogRange'),
      fogValue: document.getElementById('fogValue'),
      coordsBtn: document.getElementById('coordsBtn'),
      fovRange: document.getElementById('fovRange'),
      fovValue: document.getElementById('fovValue'),
      resetBtn: document.getElementById('resetBtn'),
      respawnBtn: document.getElementById('respawnBtn'),
      statPos: document.getElementById('statPos'),
      statBlocks: document.getElementById('statBlocks'),
      statTime: document.getElementById('statTime'),
      joystick: document.getElementById('joystick'),
      stick: document.getElementById('stick'),
      mineBtn: document.getElementById('mineBtn'),
      placeBtn: document.getElementById('placeBtn'),
      jumpBtn: document.getElementById('jumpBtn'),
      downBtn: document.getElementById('downBtn'),
    };

    this.buildHotbar();
    this.buildBlockPanel();
    this.bindDrag();
    this.bindHotbarKeys();
    this.bindJoystick();
    this.bindActions();
    this.bindMenu();
    this.bindBlockPanel();
    this.bindLoading();
  }

  /* ───────── loading ───────── */
  bindLoading() {
    this.el.enter.addEventListener('click', (e) => {
      e.stopPropagation();
      this.o.onEnter?.();
    });
  }

  setProgress(p, label) {
    this.el.fill.style.width = `${Math.round(Math.min(1, p) * 100)}%`;
    if (label) this.el.status.textContent = label;
  }

  setReady() {
    this.el.fill.style.width = '100%';
    this.el.status.textContent = 'World ready · your flatlands await';
    this.el.enter.classList.remove('hidden');
  }

  showError(message) {
    this.el.status.textContent = message;
    this.el.status.style.color = '#ffb0a0';
    this.el.enter.classList.add('hidden');
  }

  hideLoading() {
    this.el.loading.classList.add('out');
    this.el.hud.classList.remove('hidden');
    setTimeout(() => { this.el.loading.style.display = 'none'; }, 800);
  }

  /* ───────── hotbar ───────── */
  buildHotbar() {
    for (let i = 0; i < 10; i++) {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'slot';
      slot.dataset.index = String(i);
      slot.innerHTML = `
        <img class="icon hidden" alt="" draggable="false" decoding="async">
        <span class="num">${i + 1}</span>
        <span class="count"></span>`;
      slot.addEventListener('pointerdown', (e) => this.startPress(e, {
        type: 'hotbar', slot: i, id: this.loadout[i],
      }, () => this.o.onSelect?.(i)));
      this.el.hotbar.appendChild(slot);
      this.slots.push(slot);
    }
    this.renderHotbar();
  }

  setHotbar(loadout) {
    const valid = new Set(PALETTE.map((b) => b.id));
    const next = Array.isArray(loadout)
      ? loadout.slice(0, 10).map((id) => (valid.has(Number(id)) ? Number(id) : 0))
      : [];
    while (next.length < 10) next.push(0);
    this.loadout = next;
    this.renderHotbar();
  }

  renderHotbar() {
    this.slots.forEach((slot, i) => {
      const id = this.loadout[i] || 0;
      const block = BLOCKS[id];
      const img = slot.querySelector('.icon');
      const count = slot.querySelector('.count');
      if (block) {
        const src = this.iconFor(block);
        if (img.getAttribute('src') !== src) img.src = src;
        img.classList.remove('hidden');
        count.textContent = '∞';
        slot.title = block.name;
        slot.setAttribute('aria-label', `${block.name}, slot ${i + 1}`);
      } else {
        img.classList.add('hidden');
        img.removeAttribute('src');
        count.textContent = '';
        slot.title = 'Empty slot — drag a block here';
        slot.setAttribute('aria-label', `Empty slot ${i + 1}`);
      }
      slot.classList.toggle('empty', !block);
      slot.classList.toggle('selected', i === this.selected);
    });
  }

  bindHotbarKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.key >= '1' && e.key <= '9') this.o.onSelect?.(Number(e.key) - 1);
      else if (e.key === '0') this.o.onSelect?.(9);
    });
  }

  setInventory(inv) {
    this.inv = inv;
    this.renderHotbar();
    this.renderPanelCounts();
  }

  setSelected(i) {
    this.selected = i;
    this.slots.forEach((slot, n) => slot.classList.toggle('selected', n === i));
  }

  /* ───────── block palette ───────── */
  buildBlockPanel() {
    const order = ['Ground', 'Stone', 'Wood', 'Brick', 'Roof', 'Metal', 'Objects', 'Decor', 'Crystal', 'Water'];
    const cats = [...new Set(PALETTE.map((b) => b.category))];
    cats.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
    this.bpCategories = cats;
    this.bpCategory = cats[0];
    cats.forEach((cat) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bp-cat';
      b.dataset.cat = cat;
      b.textContent = cat;
      b.addEventListener('click', () => {
        this.bpCategory = cat;
        this.el.blockCats.querySelectorAll('.bp-cat').forEach((x) => x.classList.toggle('on', x.dataset.cat === cat));
        this.renderPanel();
      });
      this.el.blockCats.appendChild(b);
    });
    this.renderPanel();
  }

  renderPanel() {
    if (!this.el.blockGrid) return;
    this.el.blockGrid.innerHTML = '';
    for (const block of PALETTE) {
      if (block.category !== this.bpCategory) continue;
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'bp-item';
      tile.dataset.block = String(block.id);
      tile.title = block.name;
      tile.innerHTML = `
        <img src="${this.iconFor(block)}" alt="" draggable="false" decoding="async">
        <span class="bp-name">${block.name}</span>
        <span class="bp-count">0</span>`;
      tile.addEventListener('pointerdown', (e) => this.startPress(e, {
        type: 'panel', id: block.id,
      }, () => this.assignToSelected(block.id)));
      this.el.blockGrid.appendChild(tile);
    }
    this.renderPanelCounts();
  }

  renderPanelCounts() {
    if (!this.el.blockGrid) return;
    this.el.blockGrid.querySelectorAll('.bp-item').forEach((tile) => {
      const id = Number(tile.dataset.block);
      tile.querySelector('.bp-count').textContent = '∞';
      tile.classList.remove('empty');
    });
  }

  assignToSelected(id) {
    this.loadout[this.selected] = id;
    this.renderHotbar();
    this.o.onHotbarChange?.([...this.loadout]);
    this.toast(`${BLOCKS[id].name} → slot ${this.selected + 1}`, 1100);
  }

  setPanelOpen(open) {
    this.panelOpen = open;
    this.el.blockPanel.classList.toggle('hidden', !open);
    this.el.blocksBtn.classList.toggle('active', open);
    if (open) { this.renderPanel(); this.panelFocus = 0; this.markPanelFocus(); }
    else { this.cancelDrag(); this.clearPanelFocus(); }
  }

  clearPanelFocus() {
    this.el.blockGrid.querySelectorAll('.pad-focus').forEach((x) => x.classList.remove('pad-focus'));
    this.panelFocus = -1;
  }

  markPanelFocus() {
    const tiles = [...this.el.blockGrid.querySelectorAll('.bp-item')];
    if (!tiles.length) return;
    if (this.panelFocus < 0) this.panelFocus = 0;
    this.panelFocus = Math.max(0, Math.min(tiles.length - 1, this.panelFocus));
    tiles.forEach((t, i) => t.classList.toggle('pad-focus', i === this.panelFocus));
    tiles[this.panelFocus].scrollIntoView({ block: 'nearest' });
  }

  movePanelFocus(dx, dy) {
    const tiles = [...this.el.blockGrid.querySelectorAll('.bp-item')];
    if (!tiles.length) return;
    let cols = 5;
    try { cols = getComputedStyle(this.el.blockGrid).gridTemplateColumns.split(' ').length || 5; } catch { /* ignore */ }
    let i = this.panelFocus < 0 ? 0 : this.panelFocus + dx + dy * cols;
    i = Math.max(0, Math.min(tiles.length - 1, i));
    this.panelFocus = i;
    this.markPanelFocus();
  }

  panelCategory(dir) {
    const cats = this.bpCategories || [];
    if (!cats.length) return;
    const at = cats.indexOf(this.bpCategory);
    this.bpCategory = cats[(at + dir + cats.length) % cats.length];
    this.el.blockCats.querySelectorAll('.bp-cat').forEach((x) => x.classList.toggle('on', x.dataset.cat === this.bpCategory));
    this.renderPanel();
    this.panelFocus = 0;
    this.markPanelFocus();
  }

  activatePanelFocus() {
    const tiles = [...this.el.blockGrid.querySelectorAll('.bp-item')];
    const tile = tiles[this.panelFocus];
    if (tile) this.assignToSelected(Number(tile.dataset.block));
  }

  bindBlockPanel() {
    this.el.blocksBtn.addEventListener('click', () => this.setPanelOpen(!this.panelOpen));
    this.el.closeBlockPanel.addEventListener('click', () => this.setPanelOpen(false));
  }

  /* ───────── drag to/from hotbar ───────── */
  bindDrag() {
    const move = (e) => {
      const p = this.dragPress;
      if (!p || e.pointerId !== p.id) return;
      if (!p.dragging) {
        if (Math.hypot(e.clientX - p.x, e.clientY - p.y) <= 8) return;
        if (p.payload.type === 'hotbar' && !p.payload.id) return;
        p.dragging = true;
        const block = BLOCKS[p.payload.id];
        this.ghost = document.createElement('div');
        this.ghost.className = 'drag-ghost';
        this.ghost.innerHTML = `<img src="${this.iconFor(block)}" alt="">`;
        document.body.appendChild(this.ghost);
      }
      if (this.ghost) {
        this.ghost.style.left = e.clientX + 'px';
        this.ghost.style.top = e.clientY + 'px';
      }
      e.preventDefault();
    };

    const up = (e) => {
      const p = this.dragPress;
      if (!p || e.pointerId !== p.id) return;
      this.dragPress = null;
      if (p.dragging) this.drop(e.clientX, e.clientY, p);
      else p.onTap?.();
      this.removeGhost();
    };
    const cancel = (e) => {
      if (!this.dragPress || e.pointerId !== this.dragPress.id) return;
      this.dragPress = null;
      this.removeGhost();
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
  }

  startPress(e, payload, onTap) {
    if (this.dragPress) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.dragPress = { id: e.pointerId, x: e.clientX, y: e.clientY, payload, onTap, dragging: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    e.preventDefault();
    e.stopPropagation();
  }

  removeGhost() {
    if (this.ghost) { this.ghost.remove(); this.ghost = null; }
  }

  cancelDrag() {
    this.dragPress = null;
    this.removeGhost();
  }

  drop(x, y, p) {
    const under = document.elementFromPoint(x, y);
    const slotEl = under ? under.closest('.slot') : null;
    const panelEl = under ? under.closest('#blockPanel') : null;
    const slot = slotEl ? Number(slotEl.dataset.index) : -1;

    if (p.payload.type === 'panel') {
      if (slot >= 0) {
        this.loadout[slot] = p.payload.id;
        this.committedHotbar(`${BLOCKS[p.payload.id].name} → slot ${slot + 1}`);
      }
      return;
    }

    if (slot >= 0 && slot !== p.payload.slot) {
      const old = this.loadout[slot];
      this.loadout[slot] = p.payload.id;
      this.loadout[p.payload.slot] = old;
      this.committedHotbar('Hotbar reordered');
    } else if (panelEl) {
      this.loadout[p.payload.slot] = 0;
      this.committedHotbar(`Removed ${BLOCKS[p.payload.id].name}`);
    }
  }

  committedHotbar(message) {
    this.renderHotbar();
    this.o.onHotbarChange?.([...this.loadout]);
    if (message) this.toast(message, 1100);
  }

  /* ───────── touch controls ───────── */
  bindJoystick() {
    const el = this.el.joystick;
    let rect = null;
    let cx = 0, cy = 0, radius = 1;
    let activeId = null;

    const setStick = (dx, dy) => {
      this.el.stick.style.transform = `translate(-50%, -50%) translate(${dx}px, ${dy}px)`;
    };
    const move = (e) => {
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const len = Math.hypot(dx, dy);
      const max = radius;
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      setStick(dx, dy);
      let nx = dx / max;
      let ny = -dy / max;
      const mag = Math.hypot(nx, ny);
      const dead = 0.14;
      if (mag < dead) { nx = 0; ny = 0; }
      else {
        const scale = Math.min(1, (mag - dead) / (1 - dead)) / mag;
        nx *= scale; ny *= scale;
      }
      this.input.strafe = nx;
      this.input.forward = ny;
      this.input.sprint = Math.hypot(nx, ny) > 0.94;
    };
    const down = (e) => {
      if (activeId !== null) return;
      activeId = e.pointerId;
      rect = el.getBoundingClientRect();
      cx = rect.left + rect.width / 2;
      cy = rect.top + rect.height / 2;
      radius = rect.width * 0.33;
      el.classList.add('active');
      el.setPointerCapture?.(e.pointerId);
      move(e);
      e.preventDefault();
    };
    const up = (e) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      el.classList.remove('active');
      setStick(0, 0);
      this.input.forward = 0;
      this.input.strafe = 0;
      this.input.sprint = false;
    };
    const cancel = () => {
      activeId = null;
      el.classList.remove('active');
      setStick(0, 0);
      this.input.forward = 0;
      this.input.strafe = 0;
      this.input.sprint = false;
    };

    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', (e) => { if (e.pointerId === activeId) move(e); });
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('lostpointercapture', cancel);
  }

  bindActions() {
    const mine = this.el.mineBtn;
    const place = this.el.placeBtn;
    const jump = this.el.jumpBtn;
    let mining = false;

    const startMine = (e) => {
      e.preventDefault();
      e.stopPropagation();
      mining = true;
      mine.classList.add('held');
      mine.setPointerCapture?.(e.pointerId);
      this.o.onMineStart?.();
    };
    const endMine = (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      if (!mining) return;
      mining = false;
      mine.classList.remove('held');
      this.o.onMineEnd?.();
    };
    mine.addEventListener('pointerdown', startMine);
    mine.addEventListener('pointerup', endMine);
    mine.addEventListener('pointercancel', endMine);
    mine.addEventListener('lostpointercapture', endMine);

    const endPlace = (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      place.classList.remove('held');
      this.o.onPlaceEnd?.();
    };
    place.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      place.classList.add('held');
      place.setPointerCapture?.(e.pointerId);
      this.o.onPlaceStart?.();
      this.o.onPlace?.();
    });
    place.addEventListener('pointerup', endPlace);
    place.addEventListener('pointercancel', endPlace);
    place.addEventListener('lostpointercapture', endPlace);

    const jumpDown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.input.jump = true;
      this.o.onJump?.(true);
      jump.classList.add('held');
      jump.setPointerCapture?.(e.pointerId);
    };
    const jumpUp = (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      this.input.jump = false;
      this.o.onJump?.(false);
      jump.classList.remove('held');
    };
    jump.addEventListener('pointerdown', jumpDown);
    jump.addEventListener('pointerup', jumpUp);
    jump.addEventListener('pointercancel', jumpUp);
    jump.addEventListener('lostpointercapture', jumpUp);

    const down = this.el.downBtn;
    const downStart = (e) => {
      e.preventDefault();
      e.stopPropagation();
      down.classList.add('held');
      down.setPointerCapture?.(e.pointerId);
      this.input.sneak = true;
      this.o.onDescend?.(true);
    };
    const downEnd = (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      down.classList.remove('held');
      this.input.sneak = false;
      this.o.onDescend?.(false);
    };
    down.addEventListener('pointerdown', downStart);
    down.addEventListener('pointerup', downEnd);
    down.addEventListener('pointercancel', downEnd);
    down.addEventListener('lostpointercapture', downEnd);

    this.releaseAll = () => {
      endMine();
      endPlace();
      jumpUp();
      downEnd();
      this.input.forward = 0; this.input.strafe = 0; this.input.sprint = false; this.input.jump = false; this.input.sneak = false;
      this.el.joystick.classList.remove('active');
      this.el.stick.style.transform = 'translate(-50%, -50%)';
    };
  }

  /* ───────── menu ───────── */
  bindMenu() {
    const open = () => this.setMenuOpen(true);
    const close = () => this.setMenuOpen(false);
    this.el.menuBtn.addEventListener('click', open);
    this.el.closeMenu.addEventListener('click', close);
    this.el.menu.addEventListener('click', (e) => { if (e.target === this.el.menu) close(); });

    this.el.worldSeg.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-value]');
      if (!b) return;
      this.setSeg(this.el.worldSeg, b.dataset.value);
      this.o.onWorld?.(b.dataset.value);
    });
    this.el.skySeg.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-value]');
      if (!b) return;
      this.setSeg(this.el.skySeg, b.dataset.value);
      this.o.onSky?.(b.dataset.value);
    });
    this.el.weatherSeg.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-value]');
      if (!b) return;
      this.setSeg(this.el.weatherSeg, b.dataset.value);
      this.o.onWeather?.(b.dataset.value);
    });
    this.el.nightSeg.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-value]');
      if (!b) return;
      this.setSeg(this.el.nightSeg, b.dataset.value);
      this.o.onNight?.(Number(b.dataset.value));
    });

    this.el.flyBtn.addEventListener('click', () => {
      this.flyOn = !this.flyOn;
      this.el.flyBtn.setAttribute('aria-pressed', String(this.flyOn));
      this.o.onFly?.(this.flyOn);
    });
    this.el.fovRange.addEventListener('input', () => {
      const v = Number(this.el.fovRange.value);
      this.el.fovValue.textContent = v + '°';
      this.o.onFov?.(v);
    });
    this.el.autoStepBtn.addEventListener('click', () => {
      this.autoStepOn = !this.autoStepOn;
      this.el.autoStepBtn.setAttribute('aria-pressed', String(this.autoStepOn));
      this.o.onAutoStep?.(this.autoStepOn);
    });
    this.el.ghostBtn.addEventListener('click', () => {
      this.ghostOn = !this.ghostOn;
      this.el.ghostBtn.setAttribute('aria-pressed', String(this.ghostOn));
      this.o.onGhostPreview?.(this.ghostOn);
    });
    this.el.rayTraceBtn.addEventListener('click', () => {
      this.rayTraceOn = !this.rayTraceOn;
      this.el.rayTraceBtn.setAttribute('aria-pressed', String(this.rayTraceOn));
      this.o.onRayTrace?.(this.rayTraceOn);
    });
    this.el.grassBtn.addEventListener('click', () => {
      this.grassOn = !this.grassOn;
      this.el.grassBtn.setAttribute('aria-pressed', String(this.grassOn));
      this.o.onGrass?.(this.grassOn);
    });
    this.el.fogRange.addEventListener('input', () => {
      const v = Number(this.el.fogRange.value);
      this.fogDistance = v;
      this.el.fogValue.textContent = v >= 120 ? 'Off' : `${v} blocks`;
      this.o.onFogDistance?.(v);
    });
    this.el.coordsBtn.addEventListener('click', () => {
      this.coordsOn = !this.coordsOn;
      this.el.coordsBtn.setAttribute('aria-pressed', String(this.coordsOn));
      this.el.coords.classList.toggle('hidden', !this.coordsOn);
      this.o.onCoords?.(this.coordsOn);
    });
    this.el.soundBtn.addEventListener('click', () => this.o.onSound?.());
    this.el.soundBtn2.addEventListener('click', () => this.o.onSound?.());
    this.el.respawnBtn.addEventListener('click', () => { this.o.onRespawn?.(); close(); });
    this.el.resetBtn.addEventListener('click', () => {
      if (!this.resetArmed) {
        this.resetArmed = true;
        this.el.resetBtn.textContent = 'Tap again to reset';
        clearTimeout(this._resetTimer);
        this._resetTimer = setTimeout(() => {
          this.resetArmed = false;
          this.el.resetBtn.textContent = 'Reset world';
        }, 3200);
        return;
      }
      this.resetArmed = false;
      this.el.resetBtn.textContent = 'Reset world';
      this.o.onReset?.();
      close();
    });
  }

  setSeg(seg, value) {
    seg.dataset.value = value;
    seg.querySelectorAll('button[data-value]').forEach((b) => {
      b.classList.toggle('on', b.dataset.value === value);
    });
  }

  setMenuOpen(open) {
    this.menuOpen = open;
    if (open) this.setPanelOpen(false);
    this.el.menu.classList.toggle('hidden', !open);
    if (open) {
      this.releaseAll?.();
      this.o.onMenu?.(true);
    } else {
      this.o.onMenu?.(false);
    }
  }

  setFly(on) {
    this.flyOn = on;
    this.el.flyBtn.setAttribute('aria-pressed', String(on));
    this.el.downBtn.classList.toggle('hidden', !on);
    if (!on) this.input.sneak = false;
  }

  iconFor(block) {
    return this.blockIcons?.[block.id] || iconUrl(block.icon);
  }

  setBlockIcons(icons) {
    this.blockIcons = icons || {};
    this.renderHotbar();
    if (this.el.blockGrid) this.renderPanel();
  }

  setFov(v) {
    this.el.fovRange.value = String(v);
    this.el.fovValue.textContent = v + '°';
  }

  setAutoStep(on) {
    this.autoStepOn = on;
    this.el.autoStepBtn.setAttribute('aria-pressed', String(on));
  }

  setGhostPreview(on) {
    this.ghostOn = on;
    this.el.ghostBtn.setAttribute('aria-pressed', String(on));
  }

  setRayTrace(on) {
    this.rayTraceOn = on;
    this.el.rayTraceBtn.setAttribute('aria-pressed', String(on));
  }

  setGrass(on) {
    this.grassOn = on;
    this.el.grassBtn.setAttribute('aria-pressed', String(on));
  }

  setFps(v) {
    if (!this.el.fps) return;
    this.el.fps.textContent = v + ' FPS';
    this.el.fps.classList.toggle('low', v < 35);
  }

  setFogDistance(v) {
    this.fogDistance = v;
    this.el.fogRange.value = String(v);
    this.el.fogValue.textContent = v >= 120 ? 'Off' : `${v} blocks`;
  }

  setCoords(on) {
    this.coordsOn = on;
    this.el.coordsBtn.setAttribute('aria-pressed', String(on));
    this.el.coords.classList.toggle('hidden', !on);
  }

  setSound(on) {
    this.soundOn = on;
    this.el.soundBtn.classList.toggle('muted', !on);
    this.el.soundBtn2.setAttribute('aria-pressed', String(on));
  }

  setWorld(value) { this.setSeg(this.el.worldSeg, value); }
  setSkyMode(value) { this.setSeg(this.el.skySeg, value); }
  setNightVariant(value) { this.setSeg(this.el.nightSeg, String(value)); }
  setWeatherMode(value) { this.setSeg(this.el.weatherSeg, value); }

  /* ───────── live status ───────── */
  setStatus({ timeOfDay, weather, night, pos, blocks, force = false }) {
    const now = performance.now();
    if (!force && now - this._statusClock < 160) return;
    this._statusClock = now;

    const total = Math.floor(timeOfDay * 60);
    const clock = `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`;
    this.el.clock.textContent = clock;
    this.el.statTime.textContent = clock;
    this.el.weather.textContent = weather.label;
    const icon = weather.storm > 0.5 ? WEATHER_ICON.storm
      : weather.snow > 0.25 ? WEATHER_ICON.snow
        : weather.rain > 0.18 ? WEATHER_ICON.rain
          : night ? '☾' : WEATHER_ICON.clear;
    if (this.el.skyIcon.textContent !== icon) this.el.skyIcon.textContent = icon;

    if (pos) {
      this.el.statPos.textContent = `${Math.round(pos.x)}, ${Math.round(pos.y)}, ${Math.round(pos.z)}`;
      const c = `${Math.floor(pos.x)} ${Math.floor(pos.y)} ${Math.floor(pos.z)}`;
      if (c !== this._lastCoords) {
        this._lastCoords = c;
        this.el.coords.textContent = `XYZ  ${c}`;
      }
    }
    if (typeof blocks === 'number') this.el.statBlocks.textContent = String(blocks);
  }

  toast(text, ms = 1900) {
    this.el.toast.textContent = text;
    this.el.toast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.el.toast.classList.remove('show'), ms);
  }

  setMineProgress(p) {
    const v = Math.max(0, Math.min(1, p));
    this.el.mineMeter.classList.toggle('on', v > 0.01 && v < 0.999);
    this.el.mineMeter.firstElementChild.style.width = `${(v * 100).toFixed(1)}%`;
  }
}
