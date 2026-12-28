import { createCosmos } from './scene.js?v=2';
import { createAstrolabe } from './astrolabe.js?v=2';
import { createAudio } from './audio.js?v=2';
import { createYearReveal } from './year-reveal.js?v=2';
import { setupFarewell } from './farewell.js?v=2';

// Read by js/boot.js: every module has been found and understood.
document.documentElement.classList.add('is-live');

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

// The four wishes, clockwise from the north, in the order of the buttons and of
// the flying stars in index.html. The scenes receive them from here: a colour or
// a bearing is written nowhere else.
const WISHES = {
  joie: { title: 'JOIE', azimuth: 0, color: '#ffbf3f', description: 'Des éclats de rire et des bonheurs minuscules, souvent et sans raison.', line: 'Je te souhaite une année qui déborde de joie.' },
  amour: { title: 'AMOUR', azimuth: 90, color: '#ff5266', description: 'Des liens qui grandissent, des présences qui réchauffent et des élans partagés.', line: 'Je te souhaite une année pleine d’amour et de belles rencontres.' },
  serenite: { title: 'SÉRÉNITÉ', azimuth: 180, color: '#4fb4ff', description: 'Du calme au bon moment, de l’espace pour respirer et la confiance d’avancer.', line: 'Je te souhaite une année douce, paisible et lumineuse.' },
  aventure: { title: 'AVENTURE', azimuth: 270, color: '#52d99a', description: 'Des chemins nouveaux, des projets qui prennent vie et quelques détours merveilleux.', line: 'Je te souhaite une année riche en découvertes et en aventures.' }
};
const WISH_ORDER = Object.keys(WISHES);

// What the link and the visitor decide. Only readLink(), chooseWish() and
// setupMotion() write here; the rest of the page reads it. Without a wish, every
// scene keeps the light it was drawn with.
const ANYONE = 'toi';
const appState = {
  recipient: ANYONE,
  sender: 'Quelqu’un qui pense à toi',
  selectedWish: null,
  wishColor: null,
  still: false
};

// Without the marks that would break a line or reverse the text around the name.
// Spread first: cutting the string itself could leave half an emoji.
function safeName(value, fallback) {
  const name = (value ?? '')
    .replace(/[<>`\p{Bidi_Control}]/gu, '')
    .replace(/\p{Cc}+/gu, ' ')
    .replace(/'/g, '’')
    .trim();
  return [...name].slice(0, 60).join('') || fallback;
}

let lastToast = '';
function showToast(message) {
  const toast = $('#toast');
  // Some screen readers keep quiet when the same sentence comes twice in a row.
  lastToast = message === lastToast ? `${message}\u00A0` : message;
  toast.textContent = lastToast;
  toast.classList.add('is-visible');
  window.clearTimeout(showToast.timeoutId);
  showToast.timeoutId = window.setTimeout(() => {
    toast.classList.remove('is-visible');
    showToast.timeoutId = window.setTimeout(() => { toast.textContent = ''; }, 300);
  }, 4000);
}

// For those who listen to the page while an animation plays.
function say(message) {
  $('#announcer').textContent = message;
}

// index.html holds the texts of a letter nobody has touched: they are read once,
// and put back by the restart.
function keepTexts(...elements) {
  const texts = elements.map((element) => element.textContent);
  return () => elements.forEach((element, index) => { element.textContent = texts[index]; });
}

function readLink() {
  const params = new URLSearchParams(window.location.search);
  appState.recipient = safeName(params.get('to'), appState.recipient);
  appState.sender = safeName(params.get('from'), appState.sender);
}

function showNames() {
  const displayRecipient = appState.recipient.toLocaleUpperCase('fr-FR');
  $('#recipient-preview').textContent = displayRecipient;
  $('#letter-card').classList.toggle('has-long-name', displayRecipient.length > 30);
  $('#arrival-recipient').textContent = displayRecipient;
  $('#arrival-destination').textContent = displayRecipient;
  $('#recipient-name').textContent = displayRecipient;
  $('#sender-name').textContent = appState.sender;
}

// The way to the next act keeps a slow pace of its own: a browser covers any
// distance in less than a second. Act IV is reached at the pace of the stars,
// down to where the year is written, or they would land after the visitor.
const GLIDES = {
  '#voeux': { edge: 'top', duration: 2.5 },
  '#annee': { edge: 'bottom', duration: 6 },
  '#lettre': { edge: 'top', duration: 2 }
};

// Smooth scrolling is asked for here, never through CSS: with a global
// scroll-behavior, ScrollTrigger measures every trigger from the wrong origin
// each time it refreshes (window resize, fonts ready, restart).
function setupAnchors(reducedMotion) {
  $$('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const target = $(link.hash);
      target.focus({ preventScroll: true });
      if (GLIDES[link.hash] && window.gsap && !reducedMotion) {
        glideTo(target, GLIDES[link.hash]);
        return;
      }
      target.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'start' });
    });
  });
}

// Any gesture of the visitor takes over at once.
function glideTo(section, { edge, duration }) {
  const trip = { y: window.scrollY };
  const takeOver = new AbortController();
  const flight = gsap.to(trip, {
    y: () => {
      const { top, bottom } = section.getBoundingClientRect();
      return window.scrollY + (edge === 'top' ? top : bottom - window.innerHeight);
    },
    duration,
    ease: 'sine.inOut',
    onUpdate: () => window.scrollTo({ top: trip.y, behavior: 'instant' }),
    onComplete: () => takeOver.abort()
  });
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((type) => {
    window.addEventListener(type, () => {
      flight.kill();
      takeOver.abort();
    }, { signal: takeOver.signal, passive: true });
  });
}

function setupAudio(audio) {
  const button = $('#sound-toggle');
  if (!audio.isSupported()) {
    button.disabled = true;
    button.title = 'La lecture audio n’est pas prise en charge par ce navigateur.';
    $('.sound-toggle__label', button).textContent = 'AUDIO N/A';
    return;
  }

  button.addEventListener('click', () => {
    const enabled = audio.toggle();
    button.setAttribute('aria-pressed', String(enabled));
    $('#sound-state').textContent = enabled ? 'ON' : 'OFF';
    if (enabled) audio.dispatch();
  });
}

// Stops everything that moves by itself. What the visitor sets off, by scrolling or
// opening a letter, still plays.
function setupMotion(scenes, reducedMotion) {
  const button = $('#motion-toggle');
  button.hidden = reducedMotion;
  button.addEventListener('click', () => {
    const still = !appState.still;
    appState.still = still;
    document.documentElement.classList.toggle('is-still', still);
    window.gsap?.getById('float')?.paused(still);
    scenes.forEach((scene) => scene.setStill(still));
    $('.motion-toggle__label', button).textContent = still ? 'REPRENDRE' : 'PAUSE';
    button.setAttribute('aria-label', still ? 'Reprendre les animations' : 'Pause des animations');
  });
}

// The act that crosses the middle of the screen gives its colour to the sound of
// the sky, and says at the top of the page where the letter is.
function followActs(audio) {
  const acts = $$('.chapter');
  const status = $('#dispatch-status');
  const observer = new IntersectionObserver((entries) => {
    // A busy page can receive several moves at once: only the latest one counts.
    const current = entries.sort((a, b) => a.time - b.time).findLast((entry) => entry.isIntersecting)?.target;
    if (!current) return;
    audio.travel(acts.indexOf(current));
    status.textContent = current.dataset.status;
  }, { rootMargin: '-50% 0px' });
  acts.forEach((act) => observer.observe(act));
}

function floatEnvelope() {
  gsap.to('.envelope-wrap', { id: 'float', paused: appState.still, y: -7, duration: 4.6, repeat: -1, yoyo: true, ease: 'sine.inOut', overwrite: true });
}

// Moving towards a sheet of paper at a steady pace: its size grows as one over
// the distance left, slowly at first, then all at once.
const DIVE_SCALE = 16;
const approach = (progress) => (1 / (1 - progress * (1 - 1 / DIVE_SCALE)) - 1) / (DIVE_SCALE - 1);

// Where each chip of wax goes: sideways, up, then down, with its rotation.
const CHIP_PATHS = [
  [46, -26, 92, 210], [-38, -20, 78, -170], [22, -34, 104, 150],
  [-58, -12, 66, -240], [64, -10, 74, 120], [-16, -30, 98, -130]
];

// The seal gives way under the thumb: a press, a crack, chips that fall. The
// upper half is glued to the flap in the markup and leaves with it.
function breakSeal(timeline, scope, audio) {
  const lower = $('[class*="seal--lower"]', scope);
  const discs = $$('[class*="seal__disc"], [class*="envelope__disc"]', scope);
  const chips = $$('.wax-chip', scope);
  timeline
    .to(discs, { scale: 0.93, duration: 0.2, ease: 'power2.in' })
    .addLabel('crack')
    .add(audio.crack, 'crack')
    .to(discs, { scale: 1, duration: 0.16, ease: 'back.out(3)' }, 'crack')
    .to(lower, { y: '+=3', rotation: '+=5', duration: 0.3, ease: 'back.out(2)' }, 'crack')
    .set(chips, { autoAlpha: 1 }, 'crack');
  chips.forEach((chip, index) => {
    const [x, up, down, rotation] = CHIP_PATHS[index];
    const at = (delay) => `crack+=${index * 0.012 + delay}`;
    timeline
      .to(chip, { x, rotation, duration: 0.86, ease: 'power1.out' }, at(0))
      .to(chip, { y: up, duration: 0.26, ease: 'power2.out' }, at(0))
      .to(chip, { y: down, duration: 0.6, ease: 'power2.in' }, at(0.26))
      .to(chip, { autoAlpha: 0, duration: 0.2, ease: 'none' }, at(0.66));
  });
}

// The star of the old charts, four long rays and four short ones, as a CSS
// polygon. `waist` is the inner radius: 0.2 for the star printed on the letter
// (same points as the SVG), 0.6 for a wide opening.
function starPolygon(x, y, radius, waist, turn) {
  const points = Array.from({ length: 16 }, (_, index) => {
    const ray = index % 4 ? Math.max(0.66, waist * 1.25) : 1;
    const reach = radius * (index % 2 ? waist : ray);
    const angle = turn + index * Math.PI / 8;
    return `${(x + Math.sin(angle) * reach).toFixed(1)}px ${(y - Math.cos(angle) * reach).toFixed(1)}px`;
  });
  return `polygon(${points.join(',')})`;
}

// What is left of the light of the sky while the letter comes closer.
const DUSK = 0.45;

// The printed star becomes an opening in the paper, and the visitor goes
// through it. The sky seen in the star is the one that stays on screen
// afterwards; behind the letter there is only a dimmed picture of it.
function createStarCrossing(star, cosmos) {
  const sky = $('#cosmos');
  const still = $('#sky-still');
  const rim = $('#star-rim');
  const state = { open: 0, night: 0, turn: 0 };
  let fullRadius = 0;
  return {
    state,
    // False when the visitor has scrolled the star out of sight.
    begin() {
      const { left, top, width, height } = star.getBoundingClientRect();
      const x = left + width / 2;
      const y = top + height / 2;
      if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return false;
      fullRadius = Math.hypot(window.innerWidth, window.innerHeight);
      cosmos.copyTo(still);
      document.body.classList.add('is-crossing');
      this.draw();
      return true;
    },
    draw() {
      if (!document.body.classList.contains('is-crossing')) return;
      const { left, top, width, height } = star.getBoundingClientRect();
      // Glued to the paper at first, then to the centre of the screen: scrolling
      // during the dive cannot carry the opening away.
      const pull = Math.min(1, state.open * 2.5);
      const x = gsap.utils.interpolate(left + width / 2, window.innerWidth / 2, pull);
      const y = gsap.utils.interpolate(top + height / 2, window.innerHeight / 2, pull);
      // It opens faster than the paper comes closer.
      const radius = width / 2 + fullRadius * state.open;
      const waist = 0.2 + 0.42 * Math.min(1, state.open * 1.6);
      rim.style.clipPath = starPolygon(x, y, radius, waist, state.turn);
      sky.style.clipPath = starPolygon(x, y, radius * state.night, waist, state.turn);
    },
    end() {
      document.body.classList.remove('is-crossing');
      still.width = 0; // gives its memory back
      [sky, rim].forEach((element) => element.style.removeProperty('clip-path'));
      Object.assign(state, { open: 0, night: 0, turn: 0 });
    }
  };
}

function setupEnvelope(audio, cosmos, reducedMotion) {
  const button = $('#launch-button');
  const buttonLabel = $('span:last-child', button);
  const wrap = $('#envelope-wrap');
  const assembly = $('#envelope-assembly');
  const stage = $('.hero__art');
  const voyage = $('#voyage');
  const page = $('#main-content');
  const crossing = createStarCrossing($('.letter-card__star'), cosmos);
  const status = $('#dispatch-status');
  const resetLabel = keepTexts(buttonLabel);
  let launched = false;
  let landed = false;
  let deskVisible = true;
  let dispatchTimeline = null;
  const flight = { progress: 0 };
  const dive = { x: 0, y: 0 };

  // The envelope leans where the pointer presses, its shadow slides the other
  // way and the light changes on the paper. Mouse only: a finger would hide it.
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const moveEnvelope = (event) => {
    if (launched) return;
    const rect = stage.getBoundingClientRect();
    wrap.style.setProperty('--lean-x', ((event.clientX - rect.left) / rect.width * 2 - 1).toFixed(3));
    wrap.style.setProperty('--lean-y', ((event.clientY - rect.top) / rect.height * 2 - 1).toFixed(3));
    wrap.classList.add('is-leaning');
  };
  const resetTilt = () => {
    wrap.style.setProperty('--lean-x', '0');
    wrap.style.setProperty('--lean-y', '0');
    wrap.classList.remove('is-leaning');
  };
  if (finePointer && !reducedMotion) {
    stage.addEventListener('pointermove', moveEnvelope, { passive: true });
    stage.addEventListener('pointerleave', resetTilt, { passive: true });
  }

  const resetDesk = () => {
    launched = false;
    landed = false;
    if (dispatchTimeline) {
      dispatchTimeline.kill();
      dispatchTimeline = null;
    }
    button.removeAttribute('aria-disabled');
    resetLabel();
    say('');
    stage.classList.remove('is-dispatching');
    document.body.classList.remove('is-in-flight');
    wrap.classList.remove('is-open');
    crossing.end();
    resetTilt();
    if (window.gsap) {
      gsap.killTweensOf(wrap);
      gsap.set([
        '.envelope-wrap', '.envelope', '.envelope__flap', '.letter-card', '.hero .wax-seal--lower', '.hero .wax-seal__disc',
        '.hero .wax-chip', '.dispatch-spark', '.art-light-pool', '.envelope-shadow', '.envelope-light-reflection',
        '.hero__copy > *', '.art-caption', '.orbit', '.orbit-dot', '.art-celestial-grid',
        '.hero__scroll-hint', '.hero .chapter-index', '.page-vignette'
      ], { clearProps: 'all' });
      if (!reducedMotion) floatEnvelope();
    }
  };

  // Once the desk is out of sight, seal the letter again: a visitor who scrolls
  // back up must find a letter to open, not an empty stage.
  const tidyDesk = () => {
    if (landed && !deskVisible) resetDesk();
  };
  new IntersectionObserver((entries) => {
    deskVisible = entries.at(-1).isIntersecting;
    tidyDesk();
  }, { rootMargin: '-2px 0px' }).observe($('#accueil'));

  const land = ({ crossed = false } = {}) => {
    voyage.focus({ preventScroll: true });
    // Only ever carry the visitor forward: someone who scrolled on during the
    // flight must not be pulled back.
    if (voyage.getBoundingClientRect().top > 0) {
      voyage.scrollIntoView({ behavior: crossed || reducedMotion ? 'instant' : 'smooth', block: 'start' });
    }
    landed = true;
    tidyDesk();
  };

  // On the other side: the page is swapped while the star covers it, then the
  // chart rises out of the night.
  const arrive = () => {
    crossing.end();
    gsap.set(page, { opacity: 0 });
    land({ crossed: true });
    gsap.to(page, { opacity: 1, duration: 1.1, delay: 0.3, ease: 'sine.inOut', clearProps: 'opacity' });
  };

  // A shortcut for the hand that reaches for the paper; the button remains the way
  // for the keyboard and screen readers. Not before the envelope can be seen.
  assembly.addEventListener('click', () => {
    if (Number(getComputedStyle(wrap).opacity) > 0.5) button.click();
  });

  button.addEventListener('click', () => {
    if (launched) return;
    launched = true;
    // Not `disabled`: the keyboard would lose its place until the letter has arrived.
    button.setAttribute('aria-disabled', 'true');
    buttonLabel.textContent = 'COURRIER EN DISTRIBUTION';
    say('Ton courrier est en route.');
    stage.classList.add('is-dispatching');
    document.body.classList.add('is-in-flight');
    status.textContent = 'COURRIER EN ROUTE';
    resetTilt();
    audio.dispatch();

    if (window.gsap && !reducedMotion) {
      gsap.killTweensOf(wrap);
      // On a phone the envelope lies below the button: bring it into view.
      const { top, bottom, height } = assembly.getBoundingClientRect();
      if (bottom > window.innerHeight || top < height * 0.5) stage.scrollIntoView({ behavior: 'smooth', block: 'center' });
      dispatchTimeline = gsap.timeline({ defaults: { ease: 'power2.inOut' } });
      const tl = dispatchTimeline;

      // 1. The envelope is picked up and opened.
      // autoAlpha: an early click can interrupt the intro before the envelope is visible.
      tl.to(wrap, { autoAlpha: 1, rotate: -1.5, scale: 1.035, y: -8, duration: 0.55, ease: 'power2.out' });
      breakSeal(tl, wrap, audio);
      tl.add(audio.unfold, 'crack+=0.24')
        .to('.envelope__flap', { rotateX: 180, duration: 0.95, ease: 'power2.inOut' }, 'crack+=0.2')
        // Only past the vertical, or the flap would cut through the front.
        .to('.envelope__flap', { z: -7, duration: 0.3, ease: 'none' }, 'crack+=0.75')
        .to('.envelope', { '--flap-shadow': 0, duration: 0.4, ease: 'none' }, 'crack+=0.2')
        .to('.art-light-pool', { opacity: 1, scaleX: 1.22, scaleY: 1.14, duration: 0.9, ease: 'sine.out' }, 'crack+=0.7')
        .to('.art-caption', { autoAlpha: 0, duration: 0.4, ease: 'sine.inOut' }, 'crack+=0.4')
        // The letter slides out of the pocket while the envelope sinks a little.
        .to('.letter-card', { y: '-62%', duration: 1.2, ease: 'power2.inOut' }, 'crack+=0.92')
        .to(wrap, { rotate: 0, scale: 1, y: 34, duration: 1.2, ease: 'power2.inOut' }, 'crack+=0.92')
        .to('.dispatch-spark', { autoAlpha: 0.9, scale: 1, duration: 0.25, stagger: 0.07, ease: 'back.out(2)' }, 'crack+=1.5')
        .to('.dispatch-spark', { autoAlpha: 0, scale: 0.1, duration: 0.42, stagger: 0.04, ease: 'power2.in' }, 'crack+=1.9');

      // 2. The night deepens; only the star of the letter stays lit.
      tl.addLabel('dusk', 'crack+=2.05')
        .to('#cosmos, #sky-still', { opacity: DUSK, duration: 1, ease: 'sine.inOut' }, 'dusk-=0.4')
        // Pushed out of frame and back rather than faded, which is cheaper to draw.
        .to('.page-vignette', { scale: 3, duration: 0.6, ease: 'sine.inOut' }, 'dusk')
        .to('.orbit, .orbit-dot, .art-celestial-grid, .hero__scroll-hint, .hero .chapter-index', { autoAlpha: 0, duration: 0.55, ease: 'sine.inOut' }, 'dusk')
        .to('.letter-card', { '--lit': 1, duration: 0.7, ease: 'sine.inOut' }, 'dusk+=0.3');

      // 3. The star opens, the camera dives into the paper and through it.
      const { state } = crossing;
      tl.addLabel('crossing', 'dusk+=0.6')
        .add(() => {
          if (!crossing.begin()) {
            tl.pause();
            gsap.set('#cosmos, .page-vignette', { clearProps: 'opacity,transform' });
            cosmos.setDispatch(1);
            land();
            return;
          }
          // The sky is dark at this point: a second departure starts from the
          // same distance as the first.
          cosmos.resetDispatch();
          flight.progress = 0;
          gsap.set('#cosmos', { opacity: 1 });
          const paper = wrap.getBoundingClientRect();
          const mark = $('.letter-card__star').getBoundingClientRect();
          const ratio = paper.width / wrap.offsetWidth;
          const x = mark.left + mark.width / 2;
          const y = mark.top + mark.height / 2;
          gsap.set(wrap, { transformOrigin: `${(x - paper.left) / ratio}px ${(y - paper.top) / ratio}px` });
          dive.x = (window.innerWidth / 2 - x) / ratio;
          dive.y = 34 + (window.innerHeight / 2 - y) / ratio;
        }, 'crossing')
        .fromTo('#star-rim', { backgroundColor: '#a84f43' }, { backgroundColor: '#ffe0a6', duration: 0.5, ease: 'sine.inOut' }, 'crossing')
        .to('.hero__copy > *', { x: -70, opacity: 0, duration: 0.8, stagger: 0.03, ease: 'power2.in' }, 'crossing+=0.1')
        .to(wrap, { x: () => dive.x, y: () => dive.y, duration: 1.45, ease: 'power2.inOut' }, 'crossing+=0.3')
        .to(wrap, { scale: DIVE_SCALE, duration: 1.7, ease: approach }, 'crossing+=0.3')
        .to(state, { turn: Math.PI / 8, duration: 1.7, ease: 'power2.in' }, 'crossing+=0.3')
        .to(state, { open: 1.35, duration: 1.6, ease: 'power4.in' }, 'crossing+=0.4')
        .to(state, { night: 0.968, duration: 1.05, ease: 'sine.inOut' }, 'crossing+=0.6')
        .to('.page-vignette', { scale: 1, duration: 0.7, ease: 'sine.out' }, 'crossing+=1.4')
        .to(flight, { progress: 1, duration: 1.7, ease: 'power1.inOut', onUpdate: () => cosmos.setDispatch(flight.progress) }, 'crossing+=0.5')
        .add(arrive, 'crossing+=2.05');
      // After every tween of the frame, so the opening stays glued to the paper.
      tl.eventCallback('onUpdate', () => crossing.draw());
    } else {
      wrap.classList.add('is-open');
      cosmos.setDispatch(1);
      cosmos.setVoyage(0);
      window.setTimeout(land, 420);
    }
  });

  return () => {
    resetDesk();
    cosmos.resetDispatch();
    flight.progress = 0;
    if (window.gsap) {
      gsap.killTweensOf(page);
      gsap.set([page, '#cosmos', '#star-rim'], { clearProps: 'all' });
    }
  };
}

// The readout counts the degrees while the needle turns, then locks.
function showAim(degrees, locked) {
  const azimuth = `AZIMUT ${String(degrees).padStart(3, '0')}°`;
  $('#astrolabe-azimuth').textContent = locked ? `${azimuth} / 2027` : azimuth;
  if (!locked) return;
  $('#astrolabe-status').textContent = `AZIMUT VERROUILLÉ · ${WISHES[appState.selectedWish].title}`;
  $('#astrolabe-instruction').textContent = 'Ton cap est réglé. La route continue vers 2027.';
}

function setupWishes(audio, astrolabe, yearReveal) {
  const buttons = $$('.wish-point');
  const title = $('#selected-wish-title');
  const description = $('#selected-wish-description');
  const finalLine = $('#final-wish-line');
  const status = $('#astrolabe-status');
  const instruction = $('#astrolabe-instruction');
  const resetTexts = keepTexts(title, description, finalLine, status, instruction, $('#astrolabe-azimuth'));

  // The one way in and out of a wish: the state first, then all that shows it.
  // Without a key, everything goes back to the way it was before any choice.
  const chooseWish = (key = null) => {
    const wish = WISHES[key];
    appState.selectedWish = key;
    appState.wishColor = wish?.color ?? null;
    buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.wish === key)));
    // Null removes the property, and with it the tint of the page.
    document.documentElement.style.setProperty('--wish-accent', appState.wishColor);
    yearReveal.setAccent(appState.wishColor, WISH_ORDER.indexOf(key));
    if (!wish) {
      resetTexts();
      astrolabe.reset();
      return;
    }
    title.textContent = wish.title;
    description.textContent = wish.description;
    finalLine.textContent = wish.line;
    status.textContent = 'RÉGLAGE EN COURS';
    instruction.textContent = 'L’aiguille se cale sur ton étoile.';
    astrolabe.select(key);
  };

  buttons.forEach((button) => {
    const key = button.dataset.wish;
    button.style.setProperty('--wish', WISHES[key].color);
    ['pointerenter', 'focus'].forEach((type) => button.addEventListener(type, () => astrolabe.hover(key)));
    ['pointerleave', 'blur'].forEach((type) => button.addEventListener(type, () => astrolabe.hover(null)));
    button.addEventListener('click', () => {
      chooseWish(key);
      audio.select(WISH_ORDER.indexOf(key));
      if (window.gsap) {
        gsap.fromTo('.selected-wish', { x: -7, opacity: 0.55 }, { x: 0, opacity: 1, duration: 0.45, ease: 'power2.out' });
      }
    });
  });

  return () => chooseWish();
}

// The four stars leave the astrolabe for the rings of act IV, the chosen one
// first. Between the two canvases they are plain elements, measured at both ends
// and placed in the page itself, so that they scroll with it.
const IGNITION = 0.07;

function setupStarFlight(astrolabe, yearReveal) {
  if (!yearReveal.locateStar) return () => {};
  const layer = $('#star-flight');
  const stars = $$('svg', layer);
  const origins = $$('.wish-point__star');
  stars.forEach((star, index) => { star.style.color = WISHES[WISH_ORDER[index]].color; });
  const { interpolate, clamp } = gsap.utils;
  return (progress) => {
    const flying = progress > IGNITION && progress < 1;
    astrolabe.setStarsAway(progress > IGNITION);
    yearReveal.setStarsHere(progress === 1);
    layer.classList.toggle('is-flying', flying);
    if (!flying) return;

    const page = layer.getBoundingClientRect();
    const first = Math.max(0, WISH_ORDER.indexOf(appState.selectedWish));
    const legs = stars.map((_, index) => {
      const { left, top, width } = origins[index].getBoundingClientRect();
      const rank = (index - first + 4) % 4;
      return {
        from: { x: left + width / 2, y: top + width / 2, size: width },
        to: yearReveal.locateStar(index),
        time: clamp(0, 1, (progress - IGNITION - rank * 0.045) / (1 - IGNITION - 0.135))
      };
    });
    stars.forEach((star, index) => {
      const { from, to, time } = legs[index];
      // Sideways first, then down: the way out of an orbit is a curve.
      const x = interpolate(from.x, to.x, 1 - (1 - time) ** 2) - page.left;
      const y = interpolate(from.y, to.y, time * time * (1.7 - 0.7 * time)) - page.top;
      const size = interpolate(from.size, to.size, time) * (1 + Math.sin(time * Math.PI) * 0.35);
      star.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(time * 180).toFixed(1)}deg) scale(${(size / 100).toFixed(4)})`;
    });
  };
}

// The two names and nothing else: no hash, or the letter would open on its last
// page, and none of the tracking codes that social networks add to a link.
function letterLink() {
  const url = new URL(window.location.href);
  const names = ['to', 'from'].filter((key) => url.searchParams.has(key)).map((key) => [key, url.searchParams.get(key)]);
  url.search = new URLSearchParams(names);
  url.hash = '';
  return url.href;
}

function setupShare() {
  const shareButton = $('#share-button');
  // Most desktop browsers have no share sheet: copying is then the only way.
  shareButton.hidden = !navigator.share;
  shareButton.addEventListener('click', async () => {
    try {
      await navigator.share({
        title: 'Poste Céleste, une lettre pour 2027',
        text: 'Je t’envoie une petite lettre venue de loin pour te souhaiter une belle année 2027.',
        url: letterLink()
      });
    } catch (error) {
      if (error?.name !== 'AbortError') showToast('Le partage n’a pas pu s’ouvrir. Tu peux copier le lien.');
    }
  });
  $('#copy-button').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(letterLink());
      showToast('Le lien de la lettre est copié.');
    } catch {
      // Refused, or no clipboard at all on a page served without HTTPS.
      showToast('Copie le lien depuis la barre d’adresse de ton navigateur.');
    }
  });
}

function setupFinalLetter(audio, reducedMotion) {
  const button = $('#final-open-button');
  const envelope = $('#arrival-envelope');
  const arrival = $('#finale-arrival');
  const arrivalCopy = $('.finale__arrival-copy');
  const caption = $('.arrival-envelope-stage__caption');
  const openRow = $('.finale__open-row');
  const flap = $('#arrival-flap');
  const paper = $('#arrival-paper');
  const article = $('#final-letter');
  const buttonLabel = $('span:last-child', button);
  const resetLabel = keepTexts(buttonLabel);
  let opened = false;
  let openingTimeline = null;

  envelope.addEventListener('click', () => button.click());

  button.addEventListener('click', () => {
    if (opened) return;
    opened = true;
    button.setAttribute('aria-disabled', 'true');
    button.setAttribute('aria-expanded', 'true');
    buttonLabel.textContent = 'LETTRE DÉPLOYÉE';
    say('Ta lettre s’ouvre.');

    // The letter takes the place of the envelope, so it opens where the visitor
    // is looking instead of below an empty stage. The focus follows at once: the
    // button leaves with the envelope.
    const swapEnvelopeForLetter = () => {
      arrival.hidden = true;
      article.hidden = false;
      article.focus({ preventScroll: true });
      $('.finale__meta').scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'start' });
    };

    const finish = () => {
      say('');
      audio.finish();
      if (window.ScrollTrigger) ScrollTrigger.refresh();
    };

    if (!window.gsap || reducedMotion) {
      swapEnvelopeForLetter();
      article.style.opacity = '1';
      article.style.visibility = 'visible';
      article.style.transform = 'none';
      article.style.clipPath = 'none';
      finish();
      return;
    }

    gsap.set(article, {
      y: 44,
      opacity: 0,
      rotate: -0.25,
      clipPath: 'inset(0 0 96% 0)',
      transformOrigin: '50% 0%'
    });

    openingTimeline = gsap.timeline({ onComplete: finish });
    breakSeal(openingTimeline, envelope, audio);
    openingTimeline
      .add(audio.unfold, 'crack+=0.24')
      // Past 180° the open flap leans away from the viewer, behind the paper.
      .to(flap, { rotateX: 184, duration: 0.85, ease: 'power2.inOut', transformOrigin: '50% 0%' }, 'crack+=0.2')
      .to(envelope, { '--flap-shadow': 0, duration: 0.4, ease: 'none' }, 'crack+=0.2')
      .set(flap, { zIndex: 1 })
      .to(arrivalCopy, { autoAlpha: 0, duration: 0.4, ease: 'power1.out' }, '-=0.3')
      .to(paper, { yPercent: -46, duration: 0.95, ease: 'power3.out' }, '-=0.1')
      .to(envelope, { y: -26, rotate: -2.6, scale: 0.97, autoAlpha: 0, duration: 0.7, ease: 'power2.in' }, '-=0.18')
      .to(caption, { autoAlpha: 0, duration: 0.24 }, '<')
      .to(openRow, { y: -10, opacity: 0, duration: 0.28, ease: 'power1.in' }, '<')
      .add(swapEnvelopeForLetter)
      .to(article, {
        y: 0,
        opacity: 1,
        clipPath: 'inset(0 0 0% 0)',
        duration: 1.08,
        ease: 'power3.out'
      });
  });

  return () => {
    opened = false;
    if (openingTimeline) {
      openingTimeline.kill();
      openingTimeline = null;
    }
    button.removeAttribute('aria-disabled');
    button.setAttribute('aria-expanded', 'false');
    resetLabel();
    article.hidden = true;
    arrival.hidden = false;
    if (window.gsap) {
      gsap.set([
        envelope, flap, paper, article, arrivalCopy, caption, openRow,
        ...$$('.arrival-envelope__seal--lower, .arrival-envelope__disc, .wax-chip', envelope)
      ], { clearProps: 'all' });
    }
    article.style.removeProperty('opacity');
    article.style.removeProperty('visibility');
    article.style.removeProperty('transform');
    article.style.removeProperty('clip-path');
  };
}

// The names stay: they belong to the link, not to the journey.
function setupRestart(resetEnvelope, resetFinalLetter, resetFarewell, resetWish, yearReveal, animations) {
  $('#restart-button').addEventListener('click', () => {
    resetEnvelope();
    resetFarewell();
    resetFinalLetter();
    resetWish();
    yearReveal.reset();
    animations?.reset?.();
    // Last on purpose: ScrollTrigger.refresh() restores the position it recorded.
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    $('#launch-button').focus({ preventScroll: true });
  });
}

// The part of the scroll during which the scene of act II stays on screen: the
// whole section on a wide screen, the track holding the chart on a small one.
// Without a sticky scene (low screens), the time the chart takes to go by.
function voyageRange() {
  const section = $('#voyage');
  const track = $('.voyage__track');
  const box = track.offsetHeight ? track : section;
  const bar = box === track ? parseFloat(getComputedStyle($('.voyage__scene')).top) || 0 : 0;
  const top = box.getBoundingClientRect().top + window.scrollY - bar;
  const length = box.offsetHeight - (window.innerHeight - bar);
  if (length > window.innerHeight * 0.5) return { start: top, end: top + length };
  const map = $('#star-map').getBoundingClientRect();
  const end = map.top + window.scrollY + map.height * 0.5 - window.innerHeight * 0.3;
  return { start: end - window.innerHeight * 0.5, end };
}

function setupVoyage(cosmos, audio, reducedMotion) {
  const map = $('#star-map');
  const frame = $('.star-map__body');
  const route = $('#delivery-route-progress');
  const marker = $('#courier-marker');
  const fill = $('#map-progress-fill');
  const coordinates = $('#map-coordinates');
  const constellations = $$('.constellation');
  const steps = $$('[data-route-step]', $('.voyage-log'));
  const wayOut = $('.voyage__continue');
  const routeLength = route.getTotalLength();
  route.style.strokeDasharray = routeLength;

  // Same conic projection as the chart in index.html: the pole is above the
  // frame, 12 units make one degree, hours run from right to left.
  const pole = { x: 380, y: -700 };
  const readCoordinates = ({ x, y }) => {
    const hours = 12.5167 - (Math.atan2(x - pole.x, y - pole.y) + 0.2632) * 20.0033;
    const degrees = 90 - Math.hypot(x - pole.x, y - pole.y) / 12;
    const pair = (value, unit) => {
      const minutes = Math.round(Math.abs(value) * 60);
      return `${Math.floor(minutes / 60)}${unit}${String(minutes % 60).padStart(2, '0')}`;
    };
    return `${pair(hours, ' h ')}, ${degrees < 0 ? '−' : '+'}${pair(degrees, '° ')}′`;
  };

  // The chart keeps a scale at which its names can be read. When the frame is
  // smaller than the chart, it follows the letter, and the names written below.
  const view = { width: 0, height: 0, scale: 1 };
  let letter = route.getPointAtLength(0);
  const aimChart = () => {
    const slide = (size, length, position) => Math.min(0, Math.max(size - length * view.scale, size / 2 - position * view.scale));
    map.style.setProperty('--chart-x', `${slide(view.width, 760, letter.x).toFixed(1)}px`);
    map.style.setProperty('--chart-y', `${slide(view.height, 540, letter.y + 45).toFixed(1)}px`);
  };
  new ResizeObserver(([entry]) => {
    view.width = entry.contentRect.width;
    view.height = entry.contentRect.height;
    view.scale = Math.max(view.width / 760, view.height / 540, 0.92) * 1.04;
    map.style.setProperty('--chart-width', `${760 * view.scale}px`);
    aimChart();
  }).observe(frame);

  const movePlanes = (event) => {
    const rect = map.getBoundingClientRect();
    map.style.setProperty('--map-pointer-x', `${(((event.clientX - rect.left) / rect.width - 0.5) * -18).toFixed(1)}px`);
    map.style.setProperty('--map-pointer-y', `${(((event.clientY - rect.top) / rect.height - 0.5) * -14).toFixed(1)}px`);
  };
  const resetPlanes = () => {
    map.style.setProperty('--map-pointer-x', '0px');
    map.style.setProperty('--map-pointer-y', '0px');
  };
  if (!reducedMotion && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    map.addEventListener('pointermove', movePlanes, { passive: true });
    map.addEventListener('pointerleave', resetPlanes, { passive: true });
  }

  let lastStep = -1;
  const update = (progress) => {
    // A moment at rest on both ends: time to look at the chart, then at the port.
    let travelled = Math.max(0, Math.min(1, (progress - 0.05) / 0.86));
    const step = travelled < 0.36 ? 0 : (travelled < 0.77 ? 1 : 2);
    if (reducedMotion) travelled = [0, 0.51, 1][step];

    route.style.strokeDashoffset = routeLength * (1 - travelled);
    letter = route.getPointAtLength(routeLength * travelled);
    const before = route.getPointAtLength(Math.max(0, routeLength * travelled - 1));
    const after = route.getPointAtLength(routeLength * travelled + 1);
    const angle = Math.atan2(after.y - before.y, after.x - before.x) * (180 / Math.PI);
    marker.setAttribute('transform', `translate(${letter.x.toFixed(1)} ${letter.y.toFixed(1)}) rotate(${angle.toFixed(1)})`);
    aimChart();
    coordinates.textContent = readCoordinates(letter);
    fill.style.transform = `scaleX(${travelled.toFixed(4)})`;
    wayOut.classList.toggle('is-open', travelled === 1);
    cosmos.setVoyage(progress);

    if (step === lastStep) return;
    map.dataset.routeStep = step;
    constellations.forEach((item, index) => item.classList.toggle('is-drawn', index <= step));
    steps.forEach((item, index) => {
      item.classList.toggle('is-active', index === step);
      item.classList.toggle('is-passed', index < step);
      if (index === step) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
    if (step > lastStep && step > 0 && audio.isEnabled()) audio.select(step === 1 ? 1 : 3);
    lastStep = step;
  };

  update(0);
  return {
    update,
    reset() {
      update(0);
      resetPlanes();
    },
    destroy() {
      map.removeEventListener('pointermove', movePlanes);
      map.removeEventListener('pointerleave', resetPlanes);
    }
  };
}

function setupAnimations(cosmos, audio, reducedMotion, yearReveal, astrolabe) {
  const progressFill = $('#progress-fill');
  const chapters = $$('.chapter');
  const voyage = setupVoyage(cosmos, audio, reducedMotion);

  if (!window.gsap || !window.ScrollTrigger || reducedMotion) {
    const updateProgress = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      progressFill.style.width = `${total > 0 ? (window.scrollY / total) * 100 : 0}%`;
      const progress = total > 0 ? window.scrollY / total : 0;
      cosmos.update(progress);
      const range = voyageRange();
      voyage.update(Math.max(0, Math.min(1, (window.scrollY - range.start) / (range.end - range.start))));
      const yearSection = $('#annee');
      if (yearSection) {
        const rect = yearSection.getBoundingClientRect();
        yearReveal.setProgress((window.innerHeight - rect.top) / rect.height);
      }
    };
    window.addEventListener('scroll', updateProgress, { passive: true });
    updateProgress();
    return {
      reset() {
        voyage.reset();
        updateProgress();
      },
      destroy() {
        window.removeEventListener('scroll', updateProgress);
        voyage.destroy();
      }
    };
  }

  gsap.registerPlugin(ScrollTrigger);
  const desk = $('.hero__inner');
  if (Number(getComputedStyle(desk).opacity) > 0.01) {
    // The scripts came late and the visitor is already reading: nothing may
    // vanish in order to enter again.
    floatEnvelope();
  } else {
    gsap.set('.hero__eyebrow, .hero__title, .hero__intro, .launch-button, .hero__bottomline', { autoAlpha: 0, y: 18 });
    // Never quite hidden: the graphics card would only discover it in the middle of
    // the entrance, and stop everything for a fifth of a second.
    gsap.set('.envelope-wrap', { opacity: 0.001, y: 22, rotate: -11, scale: 0.965 });
    gsap.set('.hero__art .art-caption, .orbit, .orbit-dot, .art-celestial-grid', { autoAlpha: 0 });
    desk.style.animation = 'none';
    const intro = gsap.timeline({ defaults: { ease: 'power3.out' }, paused: true });
    intro.to('.hero__eyebrow', { autoAlpha: 1, y: 0, duration: 0.7 })
      .to('.hero__title', { autoAlpha: 1, y: 0, duration: 1.05 }, '-=0.35')
      .to('.hero__intro', { autoAlpha: 1, y: 0, duration: 0.7 }, '-=0.55')
      .to('.launch-button', { autoAlpha: 1, y: 0, duration: 0.65 }, '-=0.35')
      .to('.hero__bottomline', { autoAlpha: 1, y: 0, duration: 0.6 }, '-=0.35')
      .to('.art-celestial-grid', { autoAlpha: 0.72, duration: 1.1 }, '-=0.8')
      .to('.orbit--one', { autoAlpha: 1, duration: 0.8 }, '-=0.78')
      .to('.orbit--two', { autoAlpha: 1, duration: 0.8 }, '-=0.62')
      .to('.orbit-dot', { autoAlpha: 1, duration: 0.35, stagger: 0.12 }, '-=0.6')
      .to('.art-caption', { autoAlpha: 1, duration: 0.65, stagger: 0.08 }, '-=0.6')
      .to('.envelope-wrap', { autoAlpha: 1, y: 0, rotate: -7, scale: 1, duration: 1.25, ease: 'power2.out' }, '-=1.0')
      .add(() => {
        if (!document.body.classList.contains('is-in-flight')) floatEnvelope();
      });
    whenSteady(() => intro.play());
  }

  // Opacity alone, never visibility: a hidden button is skipped by the Tab key,
  // and reaching it is what scrolls its chapter into view.
  chapters.slice(1).forEach((chapter) => {
    gsap.fromTo(chapter.querySelectorAll('.eyebrow, .section-overline, .section-title, .body-copy, .selected-wish, .astrolabe, .year__message, .finale__meta, .finale__arrival-copy, .arrival-envelope-stage, .finale__open-row'),
      { opacity: 0, y: 28 },
      { opacity: 1, y: 0, duration: 0.85, stagger: 0.08, ease: 'power2.out',
        scrollTrigger: { trigger: chapter, start: 'top 72%', once: true } }
    );
  });

  // Act II: scrolling carries the letter along the route while the scene stays.
  gsap.fromTo('.star-map',
    { autoAlpha: 0, y: 34, rotateY: -4, transformPerspective: 1100 },
    { autoAlpha: 1, y: 0, rotateY: 0, duration: 1.2, ease: 'power3.out',
      scrollTrigger: { trigger: '.star-map', start: 'top 88%', once: true } }
  );
  gsap.fromTo('.voyage-log__item',
    { x: -14 },
    { x: 0, duration: 0.72, stagger: 0.12, ease: 'power2.out',
      scrollTrigger: { trigger: '.voyage-log', start: 'top 90%', once: true } }
  );
  const journey = { progress: 0 };
  gsap.to(journey, {
    progress: 1, ease: 'none', onUpdate: () => voyage.update(journey.progress),
    scrollTrigger: {
      start: () => voyageRange().start,
      end: () => voyageRange().end,
      scrub: 0.5
    }
  });

  // Act I -> II: the desk recedes as the visitor enters the star chart.
  // This also works when the visitor chooses to scroll without opening the letter.
  gsap.timeline({
    scrollTrigger: { trigger: '#accueil', start: 'top top', end: 'bottom top', scrub: 1 }
  })
    .to('.hero__copy', { y: -52, autoAlpha: 0.2, ease: 'none' }, 0)
    .to('.hero__art', { y: -34, scale: 0.965, ease: 'none' }, 0)
    .to('.art-celestial-grid', { rotation: 8, scale: 1.08, ease: 'none' }, 0);

  // Elements that also have an entrance need explicit exit start values:
  // ScrollTrigger renders a scrubbed to() on creation, while the entrance is
  // still holding them at opacity 0, and that 0 would become the start value.
  const exitStart = { autoAlpha: 1, y: 0, scale: 1, rotate: 0 };

  // Act II -> III: the route-map lifts away and yields the frame to the astrolabe.
  gsap.fromTo('.star-map', exitStart, {
    y: -56, scale: 0.94, rotate: 1.2, autoAlpha: 0.34, ease: 'none', immediateRender: false,
    scrollTrigger: { trigger: '#voeux', start: 'top 88%', end: 'top 24%', scrub: 1 }
  });
  gsap.to('.voyage__copy, .voyage__steps', {
    y: -32, autoAlpha: 0.42, ease: 'none',
    scrollTrigger: { trigger: '#voeux', start: 'top 90%', end: 'top 30%', scrub: 1 }
  });

  // Act III: the instrument is assembled in front of the visitor. On the way to
  // act IV it comes apart again and lets its four stars go. Measured on the
  // instrument itself: on a phone the next act shows up while it is still in use.
  const pieces = { entering: 1, leaving: 0 };
  const assemble = () => astrolabe.setApart(Math.max(pieces.entering, pieces.leaving));
  assemble();
  gsap.to(pieces, {
    entering: 0, duration: 2.2, ease: 'power3.inOut', onUpdate: assemble,
    scrollTrigger: { trigger: '.astrolabe-stage', start: 'top 74%', once: true }
  });
  gsap.to(pieces, {
    leaving: 1, ease: 'none', onUpdate: assemble,
    scrollTrigger: { trigger: '.astrolabe-stage', start: 'center 36%', end: 'center -2%', scrub: 0.6 }
  });
  gsap.fromTo('.astrolabe', { opacity: 1 }, {
    opacity: 0, ease: 'none', immediateRender: false,
    scrollTrigger: { trigger: '.astrolabe-stage', start: 'center 14%', end: 'center -14%', scrub: true }
  });
  const flyStars = setupStarFlight(astrolabe, yearReveal);
  ScrollTrigger.create({
    trigger: '.astrolabe-stage',
    start: 'center 36%',
    endTrigger: '#annee',
    end: 'top 22%',
    onUpdate(self) { flyStars(self.progress); },
    onRefresh(self) { flyStars(self.progress); }
  });
  gsap.to('.voeux__heading', {
    y: -28, autoAlpha: 0.42, ease: 'none',
    scrollTrigger: { trigger: '#annee', start: 'top 90%', end: 'top 28%', scrub: 1 }
  });

  // Act IV -> V: the monumental year mark withdraws; the intimate letter takes
  // its place. The two movements overlap rather than cutting between screens.
  gsap.to('.year-number-wrap', {
    y: -78, scale: 0.84, autoAlpha: 0.32, ease: 'none',
    scrollTrigger: { trigger: '#lettre', start: 'top 92%', end: 'top 25%', scrub: 1 }
  });
  gsap.fromTo('.year__message', { autoAlpha: 1, y: 0 }, {
    y: -34, autoAlpha: 0.28, ease: 'none', immediateRender: false,
    scrollTrigger: { trigger: '#lettre', start: 'top 92%', end: 'top 28%', scrub: 1 }
  });
  gsap.to('.year__constellation, .year__continue', {
    y: -34, autoAlpha: 0.28, ease: 'none', stagger: 0.04,
    scrollTrigger: { trigger: '#lettre', start: 'top 92%', end: 'top 28%', scrub: 1 }
  });

  // Act IV: four selected stars leave their armillary bearings, converge at
  // the centre, then assemble the year from a sampled Instrument Serif glyph.
  // Ends with the hold, so the year is complete before the section moves away.
  ScrollTrigger.create({
    trigger: '#annee',
    start: 'top bottom',
    end: 'bottom bottom',
    onUpdate(self) { yearReveal.setProgress(self.progress); }
  });
  gsap.fromTo('.year__constellation span', { scale: 0 }, { scale: 1, duration: 0.45, stagger: 0.12, ease: 'back.out(3)', scrollTrigger: { trigger: '#annee', start: 'top 45%', once: true } });

  ScrollTrigger.create({
    trigger: document.body,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate(self) {
      progressFill.style.width = `${self.progress * 100}%`;
      cosmos.update(self.progress);
    }
  });

  // Font loading can change line wrapping and section heights. Refresh once
  // the editorial families are ready so the chapter hand-offs stay aligned.
  document.fonts?.ready?.then(() => ScrollTrigger.refresh());
  // ScrollTrigger skips every other rotation of a touch screen and would keep the
  // old measures. The rule is kept here without that flaw: on touch, a small
  // change of height is only the address bar and must not disturb the scroll.
  ScrollTrigger.config({ autoRefreshEvents: 'visibilitychange,DOMContentLoaded,load' });
  const measured = { width: window.innerWidth, height: window.innerHeight };
  const measureAgain = gsap.delayedCall(0.2, () => {
    measured.width = window.innerWidth;
    measured.height = window.innerHeight;
    ScrollTrigger.refresh();
  }).pause();
  const onResize = () => {
    const addressBar = ScrollTrigger.isTouch && window.innerWidth === measured.width
      && Math.abs(window.innerHeight - measured.height) < measured.height * 0.25;
    if (!addressBar) measureAgain.restart(true);
  };
  window.addEventListener('resize', onResize);

  return {
    reset() {
      voyage.reset();
      progressFill.style.width = '0%';
      ScrollTrigger.refresh();
      ScrollTrigger.update();
    },
    destroy() {
      window.removeEventListener('resize', onResize);
      voyage.destroy();
      ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
    }
  };
}

// One visit for each loading of the page, once it is really on screen: a tab opened
// in the background waits. Without PHP on the server, the footer stays as it was.
async function countVisit() {
  if (document.hidden) {
    document.addEventListener('visibilitychange', countVisit, { once: true });
    return;
  }
  try {
    const response = await fetch('./views.php', { method: 'POST' });
    const total = await response.text();
    if (!response.ok || !/^\d+$/.test(total)) return;
    const label = $('#view-count');
    label.textContent = Number(total).toLocaleString('fr-FR');
    label.hidden = false;
  } catch {
    // Offline or opened as a file: there is nothing to count.
  }
}

// Now and then a shooting star crosses the sky, seen and, with the sound on, heard.
function setupShootingStars(cosmos, audio) {
  const pass = () => {
    if (!document.hidden && !appState.still && !cosmos.farewell?.isPlaying()) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const length = 1.5 + Math.random() * 0.9;
      // The light is gone before its sound has died away.
      cosmos.shoot(side, length * 0.6);
      audio.shoot(side, length);
    }
    window.setTimeout(pass, 18000 + Math.random() * 22000);
  };
  window.setTimeout(pass, 9000 + Math.random() * 6000);
}

function main() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cosmos = createCosmos();
  const astrolabe = createAstrolabe({ wishes: WISHES, onAim: showAim });
  const audio = createAudio();
  const yearReveal = createYearReveal({ wishes: WISHES, onConverge: audio.converge, onForm: audio.reveal });
  readLink();
  showNames();
  setupAnchors(reducedMotion);
  setupAudio(audio);
  setupMotion([cosmos, astrolabe, yearReveal], reducedMotion);
  followActs(audio);
  setupShootingStars(cosmos, audio);
  countVisit();
  const resetEnvelope = setupEnvelope(audio, cosmos, reducedMotion);
  const resetFinalLetter = setupFinalLetter(audio, reducedMotion);
  const resetFarewell = setupFarewell({
    cosmos,
    audio,
    reducedMotion,
    readName: () => (appState.recipient === ANYONE ? '' : appState.recipient),
    readColor: () => appState.wishColor ?? '#dfc798'
  });
  const resetWish = setupWishes(audio, astrolabe, yearReveal);
  setupShare();
  const animations = setupAnimations(cosmos, audio, reducedMotion, yearReveal, astrolabe);
  setupRestart(resetEnvelope, resetFinalLetter, resetFarewell, resetWish, yearReveal, animations);
}

// The first images of a page are the slow ones: the graphics card meets the paper
// and the wax, and whatever asks it a question meanwhile has to wait. The scenes,
// then the entrance, start on an even rhythm, or after one second at most.
function whenSteady(task) {
  let last = performance.now();
  let calm = 0;
  const deadline = last + 1000;
  const watch = () => {
    const now = performance.now();
    calm = now - last < 40 ? calm + 1 : 0;
    last = now;
    if (calm > 2 || now > deadline) task();
    else requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
}

// From the top, the desk is painted before anything else. Opened in the middle, by a
// reload, the back button or a link to an act, the page must have its full height
// and its texts from the first image, or the visitor would land somewhere else.
const arrival = performance.getEntriesByType('navigation')[0]?.type;
if (window.location.hash || arrival === 'reload' || arrival === 'back_forward') main();
else whenSteady(main);
