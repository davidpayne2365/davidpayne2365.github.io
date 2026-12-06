// HUD: hotbar, touch joystick, action buttons, status pill, toasts and menu.
import { HOTBAR } from './blocks.js';
import { iconUrl } from './textures.js';

const WEATHER_ICON = { clear: '☀', rain: '☂', storm: '⚡', snow: '❄' };
const pad = (n) => String(n).padStart(2, '0');

export class HUD {
  constructor(opts) {
    this.o = opts;
    this.input = { forward: 0, strafe: 0, jump: false, sprint: false, sneak: false };
    this.slots = [];
    this.selected = 0;
    this.menuOpen = false;
    this.coordsOn = false;
    this.flyOn = false;
    this.soundOn = true;
    this.resetArmed = false;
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
      closeMenu: document.getElementById('closeMenu'),
      soundBtn: document.getElementById('soundBtn'),
      soundBtn2: document.getElementById('soundBtn2'),
      worldSeg: document.getElementById('worldSeg'),
      skySeg: document.getElementById('skySeg'),
      nightSeg: document.getElementById('nightSeg'),
      weatherSeg: document.getElementById('weatherSeg'),
      flyBtn: document.getElementById('flyBtn'),
      coordsBtn: document.getElementById('coordsBtn'),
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
    this.bindHotbarKeys();
    this.bindJoystick();
    this.bindActions();
    this.bindMenu();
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
    HOTBAR.forEach((block, i) => {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'slot';
      slot.dataset.index = String(i);
      slot.title = block.name;
      slot.setAttribute('aria-label', `${block.name}, slot ${i + 1}`);
      slot.innerHTML = `
        <img class="icon" src="${iconUrl(block.icon)}" alt="" draggable="false" decoding="async">
        <span class="num">${i + 1}</span>
        <span class="count">0</span>`;
      slot.addEventListener('click', (e) => {
        e.stopPropagation();
        this.o.onSelect?.(i);
      });
      this.el.hotbar.appendChild(slot);
      this.slots.push(slot);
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
    HOTBAR.forEach((block, i) => {
      const count = inv[block.id] ?? 0;
      const slot = this.slots[i];
      slot.querySelector('.count').textContent = count > 999 ? '999+' : String(count);
      slot.classList.toggle('empty', count <= 0);
    });
  }

  setSelected(i) {
    this.selected = i;
    this.slots.forEach((slot, n) => slot.classList.toggle('selected', n === i));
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
