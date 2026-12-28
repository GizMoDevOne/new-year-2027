const $ = (selector, scope = document) => scope.querySelector(selector);

// Sixteen points going round, shared by the folded sheet and by the star of the old
// charts, so that one can turn into the other: a corner of the sheet is a short ray.
const outline = (pointAt) => `polygon(${Array.from({ length: 16 }, (_, index) => {
  const [x, y] = pointAt(index, index * Math.PI / 8);
  return `calc(50% + ${x.toFixed(1)}px) calc(50% + ${y.toFixed(1)}px)`;
}).join(',')})`;
const sheetOutline = (width, height) => outline((_, angle) => {
  const [x, y] = [Math.sin(angle), -Math.cos(angle)];
  const reach = Math.max(Math.abs(x), Math.abs(y));
  return [x / reach * width / 2, y / reach * height / 2];
});
const starOutline = (radius) => outline((index, angle) => {
  const reach = radius * (index % 2 ? 0.2 : (index % 4 ? 0.66 : 1));
  return [Math.sin(angle) * reach, -Math.cos(angle) * reach];
});

// The letter as three leaves of paper, laid exactly over the real one. Each leaf
// shows a third of the same page on its face, and bare paper on its back.
function makeFold(article) {
  const { left, top, width: seenWidth, height: seenHeight } = article.getBoundingClientRect();
  const width = article.offsetWidth;
  const height = article.offsetHeight;
  const page = article.cloneNode(true);
  [page, ...page.querySelectorAll('[id], [tabindex]')].forEach((element) => {
    ['id', 'tabindex', 'style'].forEach((name) => element.removeAttribute(name));
  });

  const make = (className, ...children) => {
    const element = document.createElement('div');
    element.className = className;
    element.append(...children);
    return element;
  };
  const leaf = (name, index) => {
    const face = make('fold__face', page.cloneNode(true));
    face.firstChild.style.top = `${-index * height / 3}px`;
    return make(`fold__leaf fold__leaf--${name}`, face, make('fold__back'), make('fold__shade'));
  };
  const upper = leaf('top', 0);
  const middle = leaf('middle', 1);
  const bottom = leaf('bottom', 2);

  const address = make('fold__address');
  address.textContent = 'À L’ATTENTION DES ÉTOILES';
  const wax = document.createElement('b');
  wax.className = 'arrival-envelope__disc';
  wax.textContent = 'PC';
  const seal = make('fold__seal', wax);
  $('.fold__back', upper).append(address);

  // In this order: once flattened, the last one covers the others.
  const light = make('fold__light');
  const letter = make('fold__letter', middle, bottom, upper, seal, light);
  Object.assign(letter.style, {
    width: `${width}px`,
    height: `${height}px`,
    left: `${left + (seenWidth - width) / 2}px`,
    top: `${top + (seenHeight - height) / 2}px`
  });
  const stage = make('fold', letter);
  stage.setAttribute('aria-hidden', 'true');
  document.body.append(stage);
  return { stage, letter, topLeaf: upper, middle, bottom, seal, light, width, height, centre: { x: left + seenWidth / 2, y: top + seenHeight / 2 } };
}

/**
 * The way out of the journey. The visitor gives the letter back to the stars: it is
 * folded, sealed, turns into a star, climbs, and comes back as a name in the sky.
 * `readName` returns an empty text for a letter addressed to nobody in particular.
 */
export function setupFarewell({ cosmos, audio, reducedMotion, readName, readColor }) {
  const section = $('#lettre');
  const article = $('#final-letter');
  const scene = $('#farewell');
  const sky = $('#farewell-sky');
  const title = $('#farewell-title');
  const nameSlot = $('#farewell-name');
  const send = $('#send-button');
  const reread = $('#reread-button');
  const stars = cosmos.farewell;
  const frame = [$('.finale__meta'), send, $('.site-footer')];
  const legend = [$('.farewell__caption'), $('.finale__actions'), $('.finale__signoff'), $('.chapter-index', section)];
  let timeline = null;
  let fold = null;
  let leaving = null;

  const calm = () => {
    if (stars) Object.assign(stars, { hush: 0, clear: 0, surge: 0 });
  };

  // The page of the letter becomes one screen of sky, seen from its top.
  const openSky = () => {
    const name = readName();
    nameSlot.textContent = name ? `, ${name}` : '';
    section.classList.add('is-farewell');
    article.hidden = true;
    scene.hidden = false;
    if (stars) {
      section.classList.add('is-starlit');
      stars.write(name, readColor(), sky);
    }
    section.scrollIntoView({ behavior: 'instant', block: 'start' });
    title.focus({ preventScroll: true });
    window.ScrollTrigger?.refresh();
  };

  const closeSky = () => {
    leaving?.kill();
    timeline?.kill();
    fold?.stage.remove();
    leaving = null;
    timeline = null;
    fold = null;
    stars?.erase();
    calm();
    section.classList.remove('is-farewell', 'is-starlit');
    scene.hidden = true;
    if (window.gsap) gsap.set([title, ...frame, ...legend], { clearProps: 'opacity,visibility,transform' });
  };

  const depart = () => {
    fold = makeFold(article);
    const { stage, letter, topLeaf, middle, bottom, seal, light, width, height, centre } = fold;
    article.style.visibility = 'hidden';

    // A tall letter steps back to be seen whole; the packet waits a little below the
    // middle of the screen, where the comet will start.
    const scale = Math.min(1, window.innerHeight * 0.8 / height);
    const x = window.innerWidth / 2 - centre.x;
    const y = window.innerHeight * 0.53 - centre.y;
    const packet = height / 3;
    const back = { opacity: 0.34, duration: 0.6, ease: 'sine.in' };

    timeline = gsap.timeline({ defaults: { ease: 'power2.inOut' }, onComplete: () => { timeline = null; } });
    timeline
      // Opacity alone for the button that was just pressed: it keeps the focus until
      // the title takes it.
      .to(frame, { opacity: 0, duration: 0.3, ease: 'power1.out' }, 0)
      .to(legend, { autoAlpha: 0, duration: 0.3, ease: 'power1.out' }, 0)
      .add(() => {
        openSky();
        article.style.removeProperty('visibility');
        // Not hidden, or it would lose the focus it has just received.
        gsap.set(title, { opacity: 0 });
        gsap.set(frame, { clearProps: 'opacity' });
        if (stars) stars.start = { x: 0, y: window.innerHeight * -0.03 };
      }, 0.32)

      // 1. Folded in three, sealed.
      .fromTo(letter, { rotation: -0.25 }, { x, y, scale, rotation: 0, duration: 1 }, 0)
      .add(audio.fold, 0.36)
      .to(bottom, { rotationX: 180, z: 1, duration: 0.62 }, 0.36)
      .to($('.fold__shade', middle), back, 0.36)
      .fromTo($('.fold__back', bottom), { '--dusk': 0.5 }, { '--dusk': 0, duration: 0.62 }, 0.36)
      .to(topLeaf, { rotationX: -180, z: 2, duration: 0.62 }, 0.86)
      .fromTo($('.fold__back', topLeaf), { '--dusk': 0.5 }, { '--dusk': 0, duration: 0.62 }, 0.86)
      .addLabel('seal', 1.56)
      .fromTo(seal, { scale: 2.1, autoAlpha: 0, y: -46 }, { scale: 1, autoAlpha: 1, y: 0, duration: 0.24, ease: 'power3.in' }, 'seal')
      .add(audio.seal, 'seal+=0.22')
      .to(letter, { scale: scale * 0.975, duration: 0.07, ease: 'power2.out' }, 'seal+=0.24')
      .to(letter, { scale, duration: 0.4, ease: 'elastic.out(1, 0.5)' }, 'seal+=0.31')

      // 2. The paper catches light, and what is left of it is a star.
      .addLabel('launch', 'seal+=0.86')
      .add(() => audio.ascend(2.1), 'launch')
      .to(light, { opacity: 1, duration: 0.5, ease: 'power2.in' }, 'launch')
      .fromTo(letter, { clipPath: sheetOutline(width, packet) }, { clipPath: starOutline(packet * 0.62), duration: 0.52, ease: 'power2.in', immediateRender: false }, 'launch+=0.12')
      .to(letter, { rotation: 45, duration: 0.8, ease: 'power2.in' }, 'launch')
      .to(letter, { scale: () => 30 / packet, duration: 0.5, ease: 'power3.in' }, 'launch+=0.3')
      .to(letter, { opacity: 0, duration: 0.12, ease: 'none' }, 'launch+=0.76')
      .add(() => stage.remove(), 'launch+=0.9')
      .addLabel('burst', 'launch+=2.72');

    if (stars) {
      timeline
        .add(stars.prepare, 'launch-=0.14')
        .to(stars, { hush: 1, clear: 1, duration: 1.7, ease: 'sine.inOut' }, 'launch')
        // Its embers go on dying after the arrival.
        .to(stars, { flight: 2, duration: 2.72, ease: 'none' }, 'launch+=0.74')

        // 3. One long second of silence, then the burst.
        .set(stars, { clock: 0 }, 'burst')
        .to(stars, { clock: 6, duration: 6, ease: 'none' }, 'burst')
        // The Milky Way stays a little behind the name.
        .to(stars, { hush: 0.3, duration: 0.3, ease: 'power2.out' }, 'burst')
        .to(stars, { surge: 1, duration: 3.6, ease: 'power3.out' }, 'burst');
    } else {
      timeline.to(title, { opacity: 1, duration: 1.4, ease: 'power1.out' }, 'burst');
    }
    timeline
      .add(audio.burst, 'burst')
      .fromTo(legend, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.14, ease: 'power2.out', clearProps: 'transform' }, 'burst+=2.9');
  };

  send.addEventListener('click', () => {
    if (timeline || !scene.hidden) return;
    if (window.gsap && !reducedMotion) {
      depart();
      return;
    }
    // Straight to the last image.
    openSky();
    if (stars) {
      stars.prepare();
      Object.assign(stars, { clock: 99, clear: 1, hush: 0.3 });
    }
    audio.burst();
  });

  const backToLetter = () => {
    closeSky();
    article.hidden = false;
    $('.finale__meta').scrollIntoView({ behavior: 'instant', block: 'start' });
    window.ScrollTrigger?.refresh();
    $('.final-letter__title').focus({ preventScroll: true });
  };
  reread.addEventListener('click', () => {
    if (leaving) return;
    if (!window.gsap || reducedMotion) {
      backToLetter();
      return;
    }
    timeline?.kill();
    timeline = null;
    leaving = gsap.timeline()
      .to([title, ...legend], { opacity: 0, duration: 0.45, ease: 'power1.out' }, 0);
    if (stars) leaving.to(stars, { light: 0, surge: 0, hush: 0, duration: 0.6, ease: 'sine.inOut' }, 0);
    leaving.add(() => {
      leaving = null;
      backToLetter();
      gsap.fromTo([article, ...frame, ...legend], { opacity: 0 }, { opacity: 1, duration: 0.7, ease: 'sine.out', clearProps: 'opacity' });
    });
  });

  return closeSky;
}
