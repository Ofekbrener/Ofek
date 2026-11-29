// HUD and menus, animated with GSAP. Health drains with a white ghost bar,
// the score counts up, the combo punches in, ability buttons show their cooldown.
import { gsap } from 'gsap';
import { sfx } from './audio.js';
import { ICONS } from './icons.js';
import { SKILLS } from './hero.js';
import { ELEMENTS } from './elements.js';

const $ = id => document.getElementById(id);
const CIRC = 144.5;

export function createUI() {
  const hpFill = $('hp-fill'), hpGhost = $('hp-ghost'), hpText = $('hp-text');
  const scoreEl = $('score'), comboEl = $('combo'), comboN = $('combo-n'), banner = $('banner'), waveEl = $('wave');
  const shown = { score: 0 };
  const slots = [$('b-skill1'), $('b-skill2')], slotState = [{}, {}];
  let lastHp = 1;

  return {
    intro() {
      gsap.from('#logo span', { y: -80, opacity: 0, scale: 1.4, duration: 0.7, ease: 'back.out(2)', stagger: 0.15 });
      gsap.from('#title .sub, #title .cta, #title .hint, #title .best', { y: 20, opacity: 0, duration: 0.5, delay: 0.5, stagger: 0.08 });
      gsap.to('#play', { scale: 1.05, duration: 0.8, yoyo: true, repeat: -1, ease: 'sine.inOut', delay: 1.2 });
    },
    hide(id) { const el = $(id); return gsap.to(el, { opacity: 0, duration: 0.25, onComplete: () => { el.hidden = true; el.style.opacity = ''; } }); },
    show(id) { const el = $(id); el.hidden = false; gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.3 }); },

    hp(hp, max) {
      const k = Math.max(0, hp / max);
      hpText.textContent = `${Math.ceil(hp)} / ${max}`;
      gsap.to(hpFill, { scaleX: k, duration: 0.12, ease: 'power2.out', overwrite: true });
      if (k < lastHp) {
        gsap.to(hpGhost, { scaleX: k, duration: 0.5, delay: 0.35, ease: 'power2.in', overwrite: true });
        gsap.fromTo('.hp', { x: -6 }, { x: 0, duration: 0.35, ease: 'elastic.out(1, 0.3)' });
      } else gsap.set(hpGhost, { scaleX: k });
      lastHp = k;
    },
    score(n) {
      gsap.to(shown, { score: n, duration: 0.5, ease: 'power1.out', overwrite: true, onUpdate: () => { scoreEl.textContent = Math.round(shown.score).toLocaleString('en-US'); } });
      gsap.fromTo(scoreEl, { scale: 1.25 }, { scale: 1, duration: 0.3, ease: 'back.out(3)', overwrite: 'auto' });
    },
    combo(n) {
      if (n < 2) { gsap.to(comboEl, { opacity: 0, x: 20, duration: 0.3, overwrite: true }); return; }
      comboN.textContent = n;
      const big = n % 10 === 0;
      gsap.set(comboEl, { opacity: 1, x: 0 });
      gsap.fromTo(comboN, { scale: big ? 2 : 1.5, rotation: big ? -8 : -3 }, { scale: 1, rotation: 0, duration: 0.35, ease: 'back.out(3)', overwrite: true });
    },
    wave(n) { waveEl.textContent = `Wave ${n}`; gsap.fromTo(waveEl, { scale: 1.6 }, { scale: 1, duration: 0.5, ease: 'back.out(2)' }); },
    banner(text, sub = '') {
      banner.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`;
      return gsap.timeline()
        .fromTo(banner, { opacity: 0, scale: 2.4, letterSpacing: '0.3em' }, { opacity: 1, scale: 1, letterSpacing: '0.02em', duration: 0.4, ease: 'power3.out' })
        .to(banner, { opacity: 0, y: -30, duration: 0.4, ease: 'power1.in' }, '+=0.9')
        .set(banner, { y: 0 });
    },
    gear(weaponName, element, level) {
      const w = $('gear-weapon'), e = $('gear-element');
      w.textContent = weaponName;
      e.textContent = element === 'steel' ? 'Steel' : `${ELEMENTS[element].name} ${'I'.repeat(level)}`;
      e.dataset.el = element;
      gsap.fromTo([w, e], { scale: 1.3 }, { scale: 1, duration: 0.4, ease: 'back.out(3)' });
    },
    /** Ability buttons: icon, cooldown pie, glow when ready. */
    skills(hero) {
      hero.skills.forEach((s, i) => {
        const b = slots[i], st = slotState[i];
        if (!s) { b.hidden = true; return; }
        if (b.hidden) { b.hidden = false; gsap.fromTo(b, { scale: 0 }, { scale: 1, duration: 0.5, ease: 'back.out(2)' }); }
        if (st.id !== s.id) { st.id = s.id; b.querySelector('i').innerHTML = ICONS[SKILLS[s.id].icon]; }
        const max = SKILLS[s.id].cd * (1 - 0.1 * (s.lv - 1)), k = s.cd / max;
        b.querySelector('.cd circle').style.strokeDashoffset = String(CIRC * (1 - k));
        const ready = s.cd <= 0;
        b.classList.toggle('ready', ready);
        if (ready && st.ready === false) gsap.fromTo(b, { scale: 1.25 }, { scale: 1, duration: 0.4, ease: 'elastic.out(1, 0.4)' });
        st.ready = ready;
        b.style.setProperty('--glow', hero.element === 'steel' ? '#ffd76b' : `#${ELEMENTS[hero.element].slash.toString(16).padStart(6, '0')}`);
      });
    },
    roll(cool) { $('b-roll').classList.toggle('cool', cool); },

    /** Shows three cards and resolves with the picked one. Card: { kind, icon, name, text, lv } */
    pick(options) {
      const wrap = $('cards');
      wrap.replaceChildren();
      gsap.killTweensOf(banner); gsap.set(banner, { opacity: 0 });
      $('upgrade').hidden = false;
      gsap.fromTo('#upgrade', { opacity: 0 }, { opacity: 1, duration: 0.25 });
      gsap.from('#upgrade h2', { y: -30, opacity: 0, duration: 0.4, ease: 'back.out(2)' });
      const KIND = { weapon: 'Forge', armor: 'Armor', skill: 'Power', fire: 'Element', frost: 'Element', storm: 'Element', heal: 'Rest' };
      return new Promise(resolve => {
        options.forEach((o, i) => {
          const b = document.createElement('button');
          b.className = 'card'; b.dataset.kind = o.kind;
          b.innerHTML = `<div class="ico">${ICONS[o.icon]}</div><div class="txt"><span class="kind">${KIND[o.kind]}</span><b>${o.name}</b><p>${o.text}</p>${o.lv ? `<span class="lv">${o.lv}</span>` : ''}</div>`;
          b.addEventListener('pointerenter', () => sfx.tick());
          b.addEventListener('click', () => {
            sfx.click();
            const others = [...wrap.children].filter(c => c !== b);
            gsap.to(others, { opacity: 0, scale: 0.8, duration: 0.2 });
            gsap.timeline({ onComplete: () => { $('upgrade').hidden = true; resolve(o); } })
              .to(b, { scale: 1.12, duration: 0.15, ease: 'power2.out' })
              .to(b, { scale: 0, opacity: 0, rotation: 8, duration: 0.3, ease: 'back.in(2)' }, '+=0.2');
          }, { once: true });
          wrap.appendChild(b);
          gsap.from(b, { y: 80, opacity: 0, rotation: (i - 1) * 6, duration: 0.5, delay: 0.15 + i * 0.1, ease: 'back.out(1.6)', onStart: () => sfx.card() });
        });
      });
    },
  };
}
