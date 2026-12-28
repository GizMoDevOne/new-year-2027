import { createCosmos } from './scene.js';
import { createAstrolabe } from './astrolabe.js';
import { createAudio } from './audio.js';
import { createYearReveal } from './year-reveal.js';

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

const wishData = {
  joie: { title: 'JOIE', description: 'Des éclats de rire et des bonheurs minuscules, souvent et sans raison.', line: 'Je te souhaite une année qui déborde de joie.', color: '#dfc798', azimuth: '000°' },
  amour: { title: 'AMOUR', description: 'Des liens qui grandissent, des présences qui réchauffent et des élans partagés.', line: 'Je te souhaite une année pleine d’amour et de belles rencontres.', color: '#c98380', azimuth: '090°' },
  serenite: { title: 'SÉRÉNITÉ', description: 'Du calme au bon moment, de l’espace pour respirer et la confiance d’avancer.', line: 'Je te souhaite une année douce, paisible et lumineuse.', color: '#8ea7b5', azimuth: '180°' },
  aventure: { title: 'AVENTURE', description: 'Des chemins nouveaux, des projets qui prennent vie et quelques détours merveilleux.', line: 'Je te souhaite une année riche en découvertes et en aventures.', color: '#a4b489', azimuth: '270°' }
};

function safeName(value, fallback) {
  if (!value) return fallback;
  return value.trim().replace(/[<>`]/g, '').replace(/'/g, '’').slice(0, 36) || fallback;
}

function showToast(message) {
  const toast = $('#toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(showToast.timeoutId);
  showToast.timeoutId = window.setTimeout(() => toast.classList.remove('is-visible'), 2600);
}

function setupPersonalization() {
  const params = new URLSearchParams(window.location.search);
  const recipient = safeName(params.get('to'), 'toi');
  const sender = safeName(params.get('from'), 'Quelqu’un qui pense à toi');
  const displayRecipient = recipient.toLocaleUpperCase('fr-FR');
  $('#recipient-preview').textContent = displayRecipient;
  $('#arrival-recipient').textContent = displayRecipient;
  $('#arrival-destination').textContent = displayRecipient;
  $('#recipient-name').textContent = displayRecipient;
  $('#sender-name').textContent = sender;
}

// Smooth scrolling is asked for here, never through CSS: with a global
// scroll-behavior, ScrollTrigger measures every trigger from the wrong origin
// each time it refreshes (window resize, fonts ready, restart).
function setupAnchors(reducedMotion) {
  $$('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const target = $(link.hash);
      target.focus({ preventScroll: true });
      target.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'start' });
    });
  });
}

function setupAudio(audio) {
  const button = $('#sound-toggle');
  const label = $('.sound-toggle__label', button);
  if (!audio.isSupported()) {
    button.disabled = true;
    button.title = 'La lecture audio n’est pas prise en charge par ce navigateur.';
    button.setAttribute('aria-label', 'Audio indisponible dans ce navigateur');
    label.textContent = 'AUDIO N/A';
    return;
  }

  button.addEventListener('click', () => {
    const enabled = audio.toggle();
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', enabled ? 'Désactiver l’ambiance sonore' : 'Activer l’ambiance sonore');
    label.textContent = enabled ? 'SON ON' : 'SON OFF';
    if (enabled) audio.dispatch();
  });
}

function floatEnvelope() {
  gsap.to('.envelope-wrap', { y: -7, duration: 4.6, repeat: -1, yoyo: true, ease: 'sine.inOut', overwrite: true });
}

function setupEnvelope(audio, cosmos, reducedMotion) {
  const button = $('#launch-button');
  const wrap = $('#envelope-wrap');
  const assembly = $('#envelope-assembly');
  const stage = $('.hero__art');
  const voyage = $('#voyage');
  const iris = $('#dispatch-iris');
  const status = $('.dispatch-status');
  let launched = false;
  let landed = false;
  let deskVisible = true;
  let dispatchTimeline = null;

  // A very small optical tilt makes the paper feel like an object on the desk,
  // not a card that follows the cursor. It is intentionally desktop-only.
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const moveEnvelope = (event) => {
    if (!finePointer || reducedMotion || launched || !assembly) return;
    const rect = stage.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    assembly.style.setProperty('--tilt-x', `${(-ny * 3.2).toFixed(2)}deg`);
    assembly.style.setProperty('--tilt-y', `${(nx * 4.3).toFixed(2)}deg`);
  };
  const resetTilt = () => {
    if (!assembly) return;
    assembly.style.setProperty('--tilt-x', '0deg');
    assembly.style.setProperty('--tilt-y', '0deg');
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
    button.disabled = false;
    button.removeAttribute('aria-disabled');
    button.querySelector('span:last-child').textContent = 'Retirer mon courrier';
    stage.classList.remove('is-dispatching');
    document.body.classList.remove('is-in-flight');
    wrap.classList.remove('is-open');
    resetTilt();
    if (window.gsap) {
      gsap.killTweensOf(wrap);
      gsap.set([
        '.envelope-wrap', '.envelope-assembly', '.envelope__flap', '.letter-card', '.letter-card__star', '.wax-seal',
        '.wax-seal__fragment', '.dispatch-spark', '.art-light-pool', '.envelope-shadow', '.envelope-light-reflection',
        '.hero__copy > *', '.art-caption', '.art-coordinate', '.registration', '.orbit', '.orbit-dot', '.art-celestial-grid',
        '.hero__scroll-hint', '.hero .chapter-index'
      ], { clearProps: 'all' });
      gsap.set(iris, { clearProps: 'all', autoAlpha: 0 });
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

  const land = () => {
    if (status) status.innerHTML = '<i></i> POSITION : ORBITE 02';
    voyage.focus({ preventScroll: true });
    // Only ever carry the visitor forward: someone who scrolled on during the
    // flight must not be pulled back.
    if (voyage.getBoundingClientRect().top > 0) {
      voyage.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'start' });
    }
    landed = true;
    tidyDesk();
  };

  button.addEventListener('click', () => {
    if (launched) return;
    launched = true;
    button.disabled = true;
    button.setAttribute('aria-disabled', 'true');
    button.querySelector('span:last-child').textContent = 'COURRIER EN DISTRIBUTION';
    stage.classList.add('is-dispatching');
    document.body.classList.add('is-in-flight');
    if (status) status.innerHTML = '<i></i> COURRIER EN ROUTE';
    resetTilt();
    audio.dispatch();

    if (window.gsap && !reducedMotion) {
      gsap.killTweensOf(wrap);
      const star = $('.letter-card__star');
      const irisScale = Math.ceil(Math.hypot(window.innerWidth, window.innerHeight) / 30) * 1.35;
      const flight = { progress: 0 };

      // The centre is set at the hand-off label, after the paper has been
      // extracted. That keeps the aperture attached to the printed star.
      gsap.set(iris, { xPercent: -50, yPercent: -50, scale: 0.025, autoAlpha: 0 });

      dispatchTimeline = gsap.timeline({ defaults: { ease: 'power2.inOut' } });
      const tl = dispatchTimeline;

      // 1 — tactile preparation: lift the envelope, break the wax, open the flap.
      // autoAlpha: an early click can interrupt the intro before the envelope is visible.
      tl.to(wrap, { autoAlpha: 1, rotate: -1.5, scale: 1.035, y: -8, duration: 0.52, ease: 'power2.out' })
        .to('.wax-seal', { scale: 1.12, rotate: -2, duration: 0.17, ease: 'power2.in' }, '-=0.08')
        .to('.wax-seal', { scale: 0.72, opacity: 0, rotate: 18, duration: 0.23, ease: 'back.in(1.7)' })
        .to('.wax-seal__fragment--one', { x: 17, y: -17, rotation: 54, autoAlpha: 1, duration: 0.42, ease: 'power2.out' }, '<')
        .to('.wax-seal__fragment--two', { x: -13, y: 12, rotation: -42, autoAlpha: 1, duration: 0.38, ease: 'power2.out' }, '<')
        .to('.wax-seal__fragment--three', { x: -15, y: -9, rotation: 34, autoAlpha: 1, duration: 0.34, ease: 'power2.out' }, '<')
        .to('.envelope__flap', { rotateX: 180, duration: 0.88, transformOrigin: '50% 0%', ease: 'power3.inOut' }, '-=0.03')
        .to('.letter-card', { y: '-47%', z: 76, rotateZ: -0.55, duration: 1.05, ease: 'power3.out' }, '-=0.28')
        .to('.art-light-pool', { opacity: 1, scaleX: 1.22, scaleY: 1.14, duration: 0.72, ease: 'sine.out' }, '-=0.78')
        .to('.dispatch-spark', { autoAlpha: 0.9, scale: 1, duration: 0.25, stagger: 0.07, ease: 'back.out(2)' }, '-=0.62')
        .to('.dispatch-spark', { autoAlpha: 0, scale: 0.1, duration: 0.42, stagger: 0.04, ease: 'power2.in' }, '+=0.08')
        .to(wrap, { rotate: 0, scale: 1, y: -2, duration: 0.5, ease: 'power2.out' }, '-=0.7')
        .to('.letter-card', { y: '-53%', z: 88, duration: 0.36, ease: 'power2.out' }, '-=0.24');

      // 2 — visual hand-off: the star printed on the paper becomes a light in
      // the sky. Three.js moves forward during the same beat, not after it.
      tl.addLabel('handoff', '+=0.18')
        .add(() => {
          const rect = star.getBoundingClientRect();
          gsap.set(iris, {
            left: `${rect.left + rect.width / 2}px`,
            top: `${rect.top + rect.height / 2}px`
          });
        }, 'handoff')
        .to('.letter-card__star', { scale: 7.5, opacity: 0, duration: 1.18, transformOrigin: '50% 50%', ease: 'power3.in' }, 'handoff')
        .to(iris, { autoAlpha: 0.88, scale: irisScale, duration: 1.28, ease: 'power2.in' }, 'handoff+=0.02')
        .to(flight, {
          progress: 1,
          duration: 1.82,
          ease: 'power2.inOut',
          onUpdate: () => cosmos.setDispatch(flight.progress)
        }, 'handoff')
        .to('#cosmos', { opacity: 1, duration: 0.85, ease: 'sine.out' }, 'handoff+=0.22')
        .to('.envelope-assembly', { y: -44, z: 80, scale: 1.28, rotateZ: -5, autoAlpha: 0, duration: 1.18, ease: 'power2.in' }, 'handoff+=0.16')
        .to('.envelope-shadow, .envelope-light-reflection', { opacity: 0, scale: 0.72, duration: 0.9, ease: 'power2.in' }, 'handoff+=0.1')
        // The children, not .hero__copy itself: that one belongs to the scroll scrub.
        .to('.hero__copy > *', { y: -24, autoAlpha: 0, duration: 0.78, ease: 'power2.in' }, 'handoff+=0.15')
        .to('.art-caption, .art-coordinate, .registration, .orbit, .orbit-dot, .art-celestial-grid', { autoAlpha: 0, duration: 0.52, stagger: 0.025, ease: 'power1.in' }, 'handoff+=0.24')
        .to('.hero__scroll-hint, .hero .chapter-index', { autoAlpha: 0, duration: 0.4 }, 'handoff+=0.2')
        .to(iris, { autoAlpha: 0, duration: 0.42, ease: 'sine.out' }, 'handoff+=1.02')
        .add(land, 'handoff+=1.82');
    } else {
      wrap.classList.add('is-open');
      cosmos.setDispatch(1);
      cosmos.setVoyage(0);
      window.setTimeout(land, 420);
    }
  });

  return () => {
    resetDesk();
    if (status) status.innerHTML = '<i></i> SERVICE EN ORBITE';
    cosmos.resetDispatch();
    if (window.gsap) gsap.set('#cosmos', { clearProps: 'all' });
  };
}

function setupWishes(audio, astrolabe, yearReveal) {
  const buttons = $$('.wish-point');
  const title = $('#selected-wish-title');
  const description = $('#selected-wish-description');
  const finalLine = $('#final-wish-line');
  buttons.forEach((button, index) => {
    button.addEventListener('click', () => {
      const key = button.dataset.wish;
      const data = wishData[key];
      if (!data) return;
      buttons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      title.textContent = data.title;
      description.textContent = data.description;
      finalLine.textContent = data.line;
      astrolabe.select(key);
      yearReveal.setAccent(data.color);
      $('#astrolabe-status').textContent = `AZIMUT VERROUILLÉ · ${data.title}`;
      $('#astrolabe-azimuth').textContent = `AZIMUT ${data.azimuth} / 2027`;
      document.documentElement.style.setProperty('--wish-accent', data.color);
      document.body.dataset.wish = key;
      audio.select(index);
      if (window.gsap) {
        gsap.fromTo('.selected-wish', { x: -7, opacity: 0.55 }, { x: 0, opacity: 1, duration: 0.45, ease: 'power2.out' });
        gsap.fromTo(button.querySelector('.wish-point__star'), { rotate: -35, scale: 0.7 }, { rotate: 0, scale: 1.15, duration: 0.6, ease: 'back.out(2)' });
      }
    });
  });
}

function setupShare() {
  const button = $('#share-button');
  button.addEventListener('click', async () => {
    // Without the hash, or the recipient would land on the last letter.
    const url = new URL(window.location.href);
    url.hash = '';
    const shareData = {
      title: 'Poste Céleste — Une lettre pour 2027',
      text: 'Je t’envoie une petite lettre venue de loin pour te souhaiter une belle année 2027.',
      url: url.href
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareData.url);
        showToast('Le lien de ta lettre a été copié.');
      } else {
        showToast('Copie le lien depuis la barre d’adresse de ton navigateur.');
      }
    } catch (error) {
      if (error?.name !== 'AbortError') showToast('Le partage n’a pas pu être ouvert.');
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
  const seal = $('#arrival-seal');
  const paper = $('#arrival-paper');
  const article = $('#final-letter');
  const fragments = $$('.arrival-envelope__fragment', seal);
  let opened = false;
  let openingTimeline = null;

  const setButtonLabel = (label) => {
    const text = button.querySelector('span:last-child');
    if (text) text.textContent = label;
  };

  button.addEventListener('click', () => {
    if (opened) return;
    opened = true;
    button.disabled = true;
    button.setAttribute('aria-expanded', 'true');
    setButtonLabel('LETTRE DÉPLOYÉE');

    // The letter takes the place of the envelope, so it opens where the visitor
    // is looking instead of below an empty stage.
    const swapEnvelopeForLetter = () => {
      arrival.hidden = true;
      article.hidden = false;
      $('.finale__meta').scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'start' });
    };

    const finish = () => {
      article.setAttribute('aria-hidden', 'false');
      audio.finish();
      article.focus({ preventScroll: true });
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
      autoAlpha: 0,
      rotate: -0.25,
      clipPath: 'inset(0 0 96% 0)',
      transformOrigin: '50% 0%'
    });
    gsap.set(fragments, { autoAlpha: 0, x: 0, y: 0, rotation: 0, scale: 1 });

    openingTimeline = gsap.timeline({ onComplete: finish });
    openingTimeline
      .to(seal, { scale: 0.62, rotate: 13, autoAlpha: 0, duration: 0.22, ease: 'back.in(1.8)' })
      .to(fragments[0], { x: 18, y: -17, rotation: 52, autoAlpha: 1, duration: 0.38, ease: 'power2.out' }, '<')
      .to(fragments[1], { x: -18, y: 8, rotation: -42, autoAlpha: 1, duration: 0.35, ease: 'power2.out' }, '<')
      .to(fragments[2], { x: 7, y: 19, rotation: 74, autoAlpha: 1, duration: 0.34, ease: 'power2.out' }, '<')
      // Past 180° the open flap leans away from the viewer, behind the paper.
      .to(flap, { rotateX: 184, duration: 0.78, ease: 'power3.inOut', transformOrigin: '50% 0%' }, '-=0.07')
      .set(flap, { zIndex: 1 })
      .to(arrivalCopy, { autoAlpha: 0, duration: 0.4, ease: 'power1.out' }, '-=0.3')
      .to(paper, { yPercent: -46, duration: 0.95, ease: 'power3.out' }, '-=0.1')
      .to(envelope, { y: -26, rotate: -2.6, scale: 0.97, autoAlpha: 0, duration: 0.7, ease: 'power2.in' }, '-=0.18')
      .to(caption, { autoAlpha: 0, duration: 0.24 }, '<')
      .to(openRow, { y: -10, autoAlpha: 0, duration: 0.28, ease: 'power1.in' }, '<')
      .add(swapEnvelopeForLetter)
      .to(article, {
        y: 0,
        autoAlpha: 1,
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
    button.disabled = false;
    button.setAttribute('aria-expanded', 'false');
    setButtonLabel('Ouvrir mon dernier courrier');
    article.hidden = true;
    article.setAttribute('aria-hidden', 'true');
    arrival.hidden = false;
    if (window.gsap) {
      gsap.set([envelope, flap, seal, paper, article, arrivalCopy, caption, openRow, ...fragments], { clearProps: 'all' });
    }
    article.style.removeProperty('opacity');
    article.style.removeProperty('visibility');
    article.style.removeProperty('transform');
    article.style.removeProperty('clip-path');
  };
}

function setupRestart(resetEnvelope, resetFinalLetter, astrolabe, yearReveal, animations) {
  $('#restart-button').addEventListener('click', () => {
    resetEnvelope();
    resetFinalLetter();
    $$('.wish-point').forEach((item) => item.setAttribute('aria-pressed', 'false'));
    $('#selected-wish-title').textContent = 'ENCORE À CHOISIR';
    $('#selected-wish-description').textContent = 'Fais ton choix sur l’astrolabe.';
    $('#final-wish-line').textContent = 'Que 2027 soit une belle aventure.';
    $('#astrolabe-status').textContent = 'INSTRUMENT EN ATTENTE';
    $('#astrolabe-azimuth').textContent = 'AZIMUT — — —';
    document.documentElement.style.setProperty('--wish-accent', '#dfc798');
    delete document.body.dataset.wish;
    astrolabe.reset();
    yearReveal.setAccent('#dfc798');
    yearReveal.reset();
    animations?.reset?.();
    // Last on purpose: ScrollTrigger.refresh() restores the position it recorded.
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    $('#launch-button').focus({ preventScroll: true });
  });
}


function setupVoyageExperience(cosmos, audio, reducedMotion) {
  const map = $('#star-map');
  const route = $('#delivery-route-progress');
  const marker = $('#courier-marker');
  const fill = $('#map-progress-fill');
  const value = $('#map-progress-value');
  const status = $('#map-route-status');
  const steps = $$('[data-route-step]');
  if (!map || !route || !marker) return { update() {} };

  let routeLength = 1;
  try {
    routeLength = route.getTotalLength();
    route.style.strokeDasharray = `${routeLength}`;
    route.style.strokeDashoffset = reducedMotion ? '0' : `${routeLength}`;
  } catch (error) {
    console.warn('Le tracé SVG ne peut pas être mesuré dans ce navigateur.', error);
  }

  let lastStep = 0;
  const labels = [
    'ÉTAPE 01 / LES VEILLEURS · SOUVENIRS',
    'ÉTAPE 02 / LA TRAVERSE · PASSAGE',
    'ARRIVÉE / LE PORT · DEMAIN'
  ];
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const moveMap = (event) => {
    if (!finePointer || reducedMotion) return;
    const rect = map.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    const y = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    map.style.setProperty('--map-pointer-x', `${(x * 11).toFixed(2)}px`);
    map.style.setProperty('--map-pointer-y', `${(y * 8).toFixed(2)}px`);
  };
  const resetMap = () => {
    map.style.setProperty('--map-pointer-x', '0px');
    map.style.setProperty('--map-pointer-y', '0px');
  };
  if (finePointer && !reducedMotion) {
    map.addEventListener('pointermove', moveMap, { passive: true });
    map.addEventListener('pointerleave', resetMap, { passive: true });
  }

  const update = (rawProgress) => {
    const progress = Math.max(0, Math.min(1, rawProgress));
    const step = progress < 0.34 ? 0 : (progress < 0.72 ? 1 : 2);
    map.dataset.routeStep = String(step);
    if (fill) fill.style.width = `${progress * 100}%`;
    if (value) value.textContent = String(Math.round(progress * 100)).padStart(2, '0');
    if (status) status.textContent = labels[step];

    try {
      if (!reducedMotion) route.style.strokeDashoffset = `${routeLength * (1 - progress)}`;
      const travelled = reducedMotion ? 0 : routeLength * progress;
      const point = route.getPointAtLength(travelled);
      const nextPoint = route.getPointAtLength(Math.min(routeLength, travelled + 1.5));
      const angle = Math.atan2(nextPoint.y - point.y, nextPoint.x - point.x) * (180 / Math.PI);
      marker.setAttribute('transform', `translate(${point.x.toFixed(2)} ${point.y.toFixed(2)}) rotate(${angle.toFixed(2)})`);
    } catch (error) {
      marker.style.display = 'none';
    }

    steps.forEach((item, index) => {
      const active = index === step;
      const passed = index < step;
      item.classList.toggle('is-active', active);
      item.classList.toggle('is-passed', passed);
      if (active) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
      const state = $('.voyage-log__status', item);
      if (state) state.textContent = active ? 'EN COURS' : (passed ? 'PARCOURU' : 'À VENIR');
    });

    cosmos.setVoyage(progress);
    if (step > lastStep && step > 0 && audio.isEnabled()) audio.select(step === 1 ? 1 : 3);
    lastStep = step;
  };

  update(0);
  return {
    update,
    reset() {
      lastStep = 0;
      update(0);
      resetMap();
    },
    destroy() {
      map.removeEventListener('pointermove', moveMap);
      map.removeEventListener('pointerleave', resetMap);
    }
  };
}

function setupAnimations(cosmos, audio, reducedMotion, yearReveal) {
  const progressFill = $('#progress-fill');
  const chapters = $$('.chapter');
  const voyage = setupVoyageExperience(cosmos, audio, reducedMotion);

  if (!window.gsap || !window.ScrollTrigger || reducedMotion) {
    const updateProgress = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      progressFill.style.width = `${total > 0 ? (window.scrollY / total) * 100 : 0}%`;
      const progress = total > 0 ? window.scrollY / total : 0;
      cosmos.update(progress);
      const section = $('#voyage');
      if (section) {
        const rect = section.getBoundingClientRect();
        const travel = window.innerHeight + rect.height;
        voyage.update(travel > 0 ? (window.innerHeight - rect.top) / travel : 0);
      }
      const yearSection = $('#annee');
      if (yearSection) {
        const rect = yearSection.getBoundingClientRect();
        const travel = window.innerHeight + rect.height;
        yearReveal.setProgress(travel > 0 ? (window.innerHeight - rect.top) / travel : 0);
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
  gsap.set('.hero__eyebrow, .hero__title, .hero__intro, .launch-button, .hero__bottomline', { autoAlpha: 0, y: 18 });
  gsap.set('.envelope-wrap', { autoAlpha: 0, y: 22, rotate: -11, scale: 0.965 });
  gsap.set('.hero__art .art-caption, .art-coordinate, .orbit, .orbit-dot, .art-celestial-grid', { autoAlpha: 0 });
  const intro = gsap.timeline({ defaults: { ease: 'power3.out' }, delay: 0.12 });
  intro.to('.hero__eyebrow', { autoAlpha: 1, y: 0, duration: 0.7 })
    .to('.hero__title', { autoAlpha: 1, y: 0, duration: 1.05 }, '-=0.35')
    .to('.hero__intro', { autoAlpha: 1, y: 0, duration: 0.7 }, '-=0.55')
    .to('.launch-button', { autoAlpha: 1, y: 0, duration: 0.65 }, '-=0.35')
    .to('.hero__bottomline', { autoAlpha: 1, y: 0, duration: 0.6 }, '-=0.35')
    .to('.art-celestial-grid', { autoAlpha: 0.72, duration: 1.1 }, '-=0.8')
    .to('.orbit--one', { autoAlpha: 1, duration: 0.8 }, '-=0.78')
    .to('.orbit--two', { autoAlpha: 1, duration: 0.8 }, '-=0.62')
    .to('.orbit-dot', { autoAlpha: 1, duration: 0.35, stagger: 0.12 }, '-=0.6')
    .to('.art-caption, .art-coordinate', { autoAlpha: 1, duration: 0.65, stagger: 0.08 }, '-=0.6')
    .to('.envelope-wrap', { autoAlpha: 1, y: 0, rotate: -7, scale: 1, duration: 1.25, ease: 'power2.out' }, '-=1.0')
    .add(() => {
      if (!document.body.classList.contains('is-in-flight')) floatEnvelope();
    });

  chapters.forEach((chapter, index) => {
    const revealTargets = chapter.querySelectorAll('.eyebrow, .section-overline, .section-title, .body-copy, .route-note, .selected-wish, .astrolabe, .year__message, .finale__meta, .finale__arrival-copy, .arrival-envelope-stage, .finale__open-row');
    if (index > 0) {
      gsap.fromTo(revealTargets, { autoAlpha: 0, y: 28 }, {
        autoAlpha: 1,
        y: 0,
        duration: 0.85,
        stagger: 0.08,
        ease: 'power2.out',
        scrollTrigger: { trigger: chapter, start: 'top 72%', once: true }
      });
    }
  });

  // Act II — the map behaves like a navigational instrument, not a static card.
  // The route is measured from the real SVG path so the courier marker follows
  // the exact curve at any viewport size.
  gsap.fromTo('.star-map',
    { autoAlpha: 0, y: 34, rotateY: -4, transformPerspective: 1100 },
    { autoAlpha: 1, y: 0, rotateY: 0, duration: 1.2, ease: 'power3.out',
      scrollTrigger: { trigger: '#voyage', start: 'top 72%', once: true } }
  );
  gsap.fromTo('.voyage-log__item',
    { x: -14 },
    { x: 0, duration: 0.72, stagger: 0.12, ease: 'power2.out',
      scrollTrigger: { trigger: '.voyage-log', start: 'top 82%', once: true } }
  );
  gsap.to('.star-map__depth--far', {
    xPercent: 1.8, yPercent: -1.2, ease: 'none',
    scrollTrigger: { trigger: '#voyage', start: 'top bottom', end: 'bottom top', scrub: 1 }
  });
  gsap.to('.star-map__depth--near', {
    xPercent: -2.6, yPercent: 1.8, ease: 'none',
    scrollTrigger: { trigger: '#voyage', start: 'top bottom', end: 'bottom top', scrub: 1 }
  });
  ScrollTrigger.create({
    trigger: '#voyage',
    start: 'top 72%',
    end: 'bottom 38%',
    onUpdate(self) { voyage.update(self.progress); },
    onLeave() { voyage.update(1); },
    onLeaveBack() { voyage.update(0); }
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
  gsap.to('.voyage__copy', {
    y: -32, autoAlpha: 0.42, ease: 'none',
    scrollTrigger: { trigger: '#voeux', start: 'top 90%', end: 'top 30%', scrub: 1 }
  });

  // Act III -> IV: the chosen constellation tilts out of the way as 2027 arrives.
  gsap.fromTo('.astrolabe', exitStart, {
    y: -48, scale: 0.88, rotate: -12, autoAlpha: 0.32, ease: 'none', immediateRender: false,
    scrollTrigger: { trigger: '#annee', start: 'top 88%', end: 'top 24%', scrub: 1 }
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
  ScrollTrigger.create({
    trigger: '#annee',
    start: 'top bottom',
    end: 'bottom top',
    scrub: 0.65,
    onUpdate(self) { yearReveal.setProgress(self.progress); },
    onEnter() { audio.reveal(); },
    onEnterBack() { audio.reveal(); },
    onLeaveBack() { yearReveal.setProgress(0); }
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

  return {
    reset() {
      voyage.reset();
      progressFill.style.width = '0%';
      ScrollTrigger.refresh();
      ScrollTrigger.update();
    },
    destroy() {
      voyage.destroy();
      ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
    }
  };
}

function main() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cosmos = createCosmos();
  const astrolabe = createAstrolabe();
  const yearReveal = createYearReveal();
  const audio = createAudio();
  setupPersonalization();
  setupAnchors(reducedMotion);
  setupAudio(audio);
  const resetEnvelope = setupEnvelope(audio, cosmos, reducedMotion);
  const resetFinalLetter = setupFinalLetter(audio, reducedMotion);
  setupWishes(audio, astrolabe, yearReveal);
  setupShare();
  const animations = setupAnimations(cosmos, audio, reducedMotion, yearReveal);
  setupRestart(resetEnvelope, resetFinalLetter, astrolabe, yearReveal, animations);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', main, { once: true });
} else {
  main();
}
