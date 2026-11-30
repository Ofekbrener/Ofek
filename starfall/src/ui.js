// HUD, build sheet and turret sheet, animated with GSAP.
// Credits count up, coins fly from a kill to the counter, the shield shakes when hit.
import { gsap } from 'gsap';
import { TOWERS, TOWER_ORDER } from './towers.js';
import { sfx } from './audio.js';

const $ = id => document.getElementById(id);
const svg = body => `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
export const TOWER_ICONS = {
  blaster: svg('<path d="M14 52 h36 l-4 -10 h-28 z" fill="currentColor" fill-opacity=".2"/><rect x="20" y="26" width="24" height="16" rx="3"/><path d="M44 30 h14 M44 38 h14"/>'),
  mortar: svg('<path d="M14 52 h36 l-4 -10 h-28 z" fill="currentColor" fill-opacity=".2"/><path d="M22 42 a10 10 0 0 1 20 0"/><path d="M30 34 l12 -20 l8 5 l-12 19" fill="currentColor" fill-opacity=".25"/>'),
  tesla: svg('<path d="M22 54 h20 M28 54 v-30 M36 54 v-30"/><path d="M22 44 h20 M24 36 h16 M26 28 h12"/><circle cx="32" cy="14" r="7" fill="currentColor" fill-opacity=".35"/>'),
  cryo: svg('<path d="M14 52 h36 l-4 -10 h-28 z" fill="currentColor" fill-opacity=".2"/><path d="M32 8 l8 12 l-8 12 l-8 -12 z" fill="currentColor" fill-opacity=".3"/><path d="M20 40 c4 -6 20 -6 24 0"/>'),
  rail: svg('<path d="M14 52 h28 l-4 -10 h-20 z" fill="currentColor" fill-opacity=".2"/><path d="M20 38 l34 -24 M24 42 l34 -24"/><circle cx="34" cy="28" r="4"/><circle cx="44" cy="21" r="4"/>'),
};

export function createUI() {
  const shown = { credits: 0 };
  const creditsEl = $('credits'), livesEl = $('lives'), waveEl = $('wave'), banner = $('banner');

  const ui = {
    intro() {
      gsap.from('#logo span', { y: -50, opacity: 0, duration: 0.8, ease: 'power3.out', stagger: 0.18 });
      gsap.from('#title .sub, #title .cta, #title .hint, #title .best', { y: 18, opacity: 0, duration: 0.5, delay: 0.5, stagger: 0.08 });
      gsap.to('#logo span:first-child', { textShadow: '0 0 34px #5affe8, 0 0 70px rgba(90,255,232,.7)', duration: 1.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    },
    show(id) { const el = $(id); el.hidden = false; gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.3 }); },
    hide(id) { const el = $(id); gsap.to(el, { opacity: 0, duration: 0.25, onComplete: () => { el.hidden = true; el.style.opacity = ''; } }); },

    credits(n) {
      gsap.to(shown, { credits: n, duration: 0.4, ease: 'power1.out', overwrite: true, onUpdate: () => { creditsEl.textContent = Math.round(shown.credits); } });
    },
    bumpCredits() { gsap.fromTo('#credits-box', { scale: 1.15 }, { scale: 1, duration: 0.3, ease: 'back.out(3)', overwrite: 'auto' }); },
    denyCredits() { gsap.fromTo('#credits-box', { x: -8 }, { x: 0, duration: 0.45, ease: 'elastic.out(1, 0.3)' }); gsap.fromTo('#credits', { color: '#ff4ad8' }, { color: '#e8f6ff', duration: 0.6 }); },
    lives(n, max) {
      livesEl.textContent = n;
      document.querySelector('.stat.shield').classList.toggle('low', n <= max * 0.3);
      gsap.fromTo('.stat.shield', { scale: 1.25, x: -5 }, { scale: 1, x: 0, duration: 0.5, ease: 'elastic.out(1, 0.35)' });
    },
    wave(n) { waveEl.textContent = `Wave ${n}`; gsap.fromTo('.stat.wave', { scale: 1.3 }, { scale: 1, duration: 0.5, ease: 'back.out(2)' }); },
    banner(text, sub = '', alert = false) {
      banner.className = 'banner' + (alert ? ' alert' : '');
      banner.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`;
      gsap.killTweensOf(banner);
      return gsap.timeline()
        .fromTo(banner, { opacity: 0, scaleY: 0.1, letterSpacing: '0.5em' }, { opacity: 1, scaleY: 1, letterSpacing: '0.06em', duration: 0.35, ease: 'power3.out' })
        .to(banner, { opacity: 0, duration: 0.15, repeat: 1, yoyo: true }, '+=0.1') // a hologram flicker
        .to(banner, { opacity: 0, scaleY: 0.1, duration: 0.3, ease: 'power2.in' }, '+=0.9');
    },
    launch(enabled, info) {
      const b = $('launch'); b.disabled = !enabled; $('next-info').textContent = info;
      if (enabled) gsap.fromTo(b, { scale: 1.08 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.4)' });
    },

    /** A coin that flies from a screen point to the credits counter. */
    coin(x, y) {
      const layer = $('coin-layer'), el = document.createElement('div'); el.className = 'coin'; layer.appendChild(el);
      const to = $('credits-box').getBoundingClientRect();
      gsap.set(el, { x: x - 7, y: y - 7, scale: 0.4 });
      gsap.timeline({ onComplete: () => { el.remove(); ui.bumpCredits(); sfx.coin(); } })
        .to(el, { y: y - 40, scale: 1.1, duration: 0.25, ease: 'power2.out' })
        .to(el, { x: to.left + 10, y: to.top + to.height / 2 - 7, scale: 0.7, duration: 0.5, ease: 'power2.in' });
    },
    number(x, y, text, kind = '') {
      const layer = $('damage-layer'), el = document.createElement('div'); el.className = 'dmg ' + kind; el.textContent = text; layer.appendChild(el);
      gsap.set(el, { x, y, xPercent: -50, yPercent: -50, scale: 0.3 });
      gsap.timeline({ onComplete: () => el.remove() }).to(el, { scale: 1.2, duration: 0.12, ease: 'back.out(3)' }).to(el, { y: y - 46, opacity: 0, duration: 0.6, ease: 'power1.in' }, 0.12);
    },

    // ------------------------------------------------------------ sheets
    openBuild(credits, onPick, onClose) {
      ui.closeSheets();
      const grid = $('tower-grid'); grid.replaceChildren();
      for (const id of TOWER_ORDER) {
        const T = TOWERS[id], b = document.createElement('button');
        b.className = 'tower-btn' + (credits < T.cost[0] ? ' poor' : ''); b.style.setProperty('--c', '#' + T.color.toString(16).padStart(6, '0'));
        b.innerHTML = `${TOWER_ICONS[id]}<b>${T.name}</b><span class="cost"><i class="ico-coin"></i>${T.cost[0]}</span>`;
        b.addEventListener('pointerenter', () => { sfx.hover(); onPick(id, true); });
        b.addEventListener('click', () => onPick(id, false));
        grid.appendChild(b);
      }
      if (!grid.nextElementSibling) { const tip = document.createElement('p'); tip.className = 'tower-tip'; tip.id = 'tower-tip'; grid.after(tip); }
      $('tower-tip').textContent = 'Tap a turret to build it here.';
      ui.openSheet('build-sheet', onClose);
      gsap.from('#tower-grid .tower-btn', { y: 30, opacity: 0, duration: 0.35, stagger: 0.04, ease: 'back.out(2)' });
    },
    tip(text) { const t = $('tower-tip'); if (t) t.textContent = text; },
    openTower(tower, credits, actions) {
      ui.closeSheets();
      ui.fillTower(tower, credits);
      $('ts-upgrade').onclick = actions.upgrade; $('ts-sell').onclick = actions.sell;
      for (const b of document.querySelectorAll('#ts-modes button')) b.onclick = () => { actions.mode(b.dataset.mode); ui.fillTower(tower, credits); sfx.click(); };
      ui.openSheet('tower-sheet', actions.close);
    },
    fillTower(t, credits) {
      const T = t.T, lv = t.level;
      $('ts-name').textContent = T.name; $('ts-name').style.color = '#' + T.color.toString(16).padStart(6, '0');
      $('ts-stars').innerHTML = [0, 1, 2].map(i => `<i class="${i <= lv ? 'on' : ''}"></i>`).join('');
      const extra = T.splash ? ` · splash <b>${T.splash[lv]} m</b>` : T.chain ? ` · chains <b>${T.chain[lv]}</b>` : T.slow ? ` · slow <b>${Math.round(T.slow[lv] * 100)}%</b>` : '';
      $('ts-stats').innerHTML = `Damage <b>${T.dmg[lv]}</b> · range <b>${T.range[lv]} m</b> · <b>${T.rate[lv]}</b>/s${extra}<br>${T.text} Kills: <b>${t.kills}</b>`;
      const up = $('ts-upgrade'), cost = t.upgradeCost;
      up.textContent = cost == null ? 'Max level' : `Upgrade · ${cost}`; up.disabled = cost == null || credits < cost;
      $('ts-sell').textContent = `Sell · ${t.sellValue}`;
      $('ts-modes').hidden = t.type === 'cryo';
      for (const b of document.querySelectorAll('#ts-modes button')) b.classList.toggle('on', b.dataset.mode === t.mode);
    },
    openSheet(id, onClose) {
      const el = $(id); el.hidden = false;
      gsap.fromTo(el, { y: 60, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, ease: 'back.out(1.6)' });
      el.querySelector('[data-close]').onclick = () => { sfx.click(); onClose?.(); };
    },
    closeSheets() { for (const id of ['build-sheet', 'tower-sheet']) $(id).hidden = true; },
  };
  return ui;
}
