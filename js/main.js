/* ==========================================================================
   Interactive chessboard portfolio
   Standalone reconstruction: procedural lathe pieces, pivot-tilt physics,
   treadmill scroll through a light pool, screen-space Bayer print pass,
   and a DOM overlay layer projected from the 3D scene.
   ========================================================================== */

/* ---------- 01 · layout constants ---------- */

/**
 * World layout in half-square diagonals, with rest angles in radians.
 * `grid` is the starting square; `anchor` pieces never move.
 * `glide`: temperament for the autonomous chess-style slide (cooldown gap in ms, max squares per move,
 *   chance to lean away from the rabbit, chance to slip away one square when the rabbit lands beside it).
 */
const LAYOUT = [
  { kind: 'King', name: 'About me', grid: [0, 0], compact: [0, -2], modelHeight: 2.345, scale: 1, endAngle: 1.664, labelBelow: false, anchor: true },
  { kind: 'Queen', name: 'Selected works', grid: [-2, -4], compact: [-2, -4], modelHeight: 2.2, scale: 0.89, endAngle: 1.655, labelBelow: false,
    glide: { minGap: 14000, maxGap: 26000, maxDist: 2, notice: 0.24, skittish: 0.06 } },
  { kind: 'Knight', name: 'Travel Atlas', grid: [-2, 2], compact: [-2, 4], modelHeight: 1.91, scale: 0.87, endAngle: 1.463, labelBelow: true,
    glide: { minGap: 15000, maxGap: 28000, maxDist: 2, notice: 0.44, skittish: 0.58 } },
  { kind: 'Bishop', name: 'Enchanted Frequency', grid: [2, -4], compact: [2, -4], modelHeight: 1.964, scale: 0.88, endAngle: 1.724, labelBelow: false,
    glide: { minGap: 16000, maxGap: 30000, maxDist: 2, notice: 0.3, skittish: 0.14 } },
  { kind: 'Rook', name: 'White Silence', grid: [4, 0], compact: [2, 0], modelHeight: 1.55, scale: 0.9, endAngle: 1.634, labelBelow: false,
    glide: { minGap: 17000, maxGap: 32000, maxDist: 2, notice: 0.24, skittish: 0.1 } },
  { kind: 'Pawn', name: 'Wizard of Oz', grid: [2, 2], compact: [2, 4], modelHeight: 1.36, scale: 0.89, endAngle: 1.765, labelBelow: true,
    glide: { minGap: 14000, maxGap: 25000, maxDist: 2, notice: 0.5, skittish: 0.4 } },
  { kind: 'Rook', name: 'Achievements', grid: [-4, 0], compact: [-2, 0], modelHeight: 1.55, scale: 0.9, endAngle: 1.634, labelBelow: false,
    glide: { minGap: 16000, maxGap: 30000, maxDist: 2, notice: 0.24, skittish: 0.1 } },
  { kind: 'Pawn', name: 'Contact', grid: [0, 4], compact: [0, 2], modelHeight: 1.36, scale: 0.92, endAngle: 1.765, labelBelow: true,
    glide: { minGap: 14000, maxGap: 26000, maxDist: 2, notice: 0.5, skittish: 0.44 } },
];

const TILT_SAMPLES = 150;
const MAX_TILT = 1.82;
const TRANSITION_MS = 1050;
const PASSAGE_ROWS = 14;
const ROW_PITCH = Math.SQRT2;
const WHEEL_PIXELS_PER_ROW = 150;

/* Board lattice: tile centres sit at world ((i−j)/√2, (i+j)/√2). */
const TILE = Math.SQRT1_2;
const tileToWorld = (i, j) => [(i - j) * TILE, (i + j) * TILE];
const gridToTile = (g) => [(g[0] + g[1]) / 2, (g[1] - g[0]) / 2];
const RABBIT_RANGE = { min: -4, max: 3 }; // 8×8 stage the rabbit walks on
const PIECE_RANGE = { min: -7, max: 6 }; // pieces may wander beyond the lit board
const POOL_TILE = { i: -0.325, j: -0.636 }; // light-pool centre in tile units
/* Isometric arrows: ↑ ↗ / → ↘ / ↓ ↙ / ← ↖ across diamond edges. */
const ARROW_DIRS = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] };

const clamp = (x) => Math.min(1, Math.max(0, x));
const mix = (a, b, u) => a + (b - a) * u;
function ease(x) {
  x = clamp(x);
  return x * x * (3 - 2 * x);
}

/* ---------- 02 · content (edit freely — every panel reads from here) ---------- */

/*
 * Four real projects. Each one sits behind a moving piece:
 *   Knight → Travel Atlas · Bishop → Enchanted Frequency · Rook → White Silence · Pawn → Wizard of Oz.
 * Knocking a piece over opens its project page; the Queen's Selected works panel lists all four.
 */

const plate = (key) => `assets/plates/work-${key}.jpg`;

function statsHtml(stats) {
  return stats.map(([value, label]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
}

function workCard({ key, name, kind, lead, links, stats, context }) {
  const linkHtml = links
    .map(([label, href]) => `<a class="outbound" href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`)
    .join('');
  return `
  <details class="project" data-key="${key}">
    <summary>
      <span class="picname">
        <span class="print"><img alt="${name}" src="${plate(key)}" loading="lazy" decoding="async" /></span>
        <b>${name}</b>
      </span>
      <small>${kind}</small>
      <span class="gridmark" aria-hidden="true"></span>
    </summary>
    <div class="case">
      <div class="meta">${kind}</div>
      <div class="out">${linkHtml}</div>
      <div class="project-lead">
        <a class="still" href="${plate(key)}" data-set="case-${key}" aria-label="View ${name} screenshot">
          <img alt="${name}" src="${plate(key)}" loading="lazy" decoding="async" />
        </a>
        <div>
          <p>${lead[0]}</p>
          <p>${lead[1]}</p>
          <p class="out">${linkHtml}</p>
        </div>
      </div>
      <div class="evidence">
        <h3>Field notes</h3>
        <dl>${statsHtml(stats)}</dl>
      </div>
      <p class="context">${context}</p>
    </div>
  </details>`;
}

/** Full project page shown when one of the four project pieces is knocked over. */
function projectPage({ key, name, title, kind, url, lead, stats, context }) {
  return `<div class="case solo">
    <p class="meta">${title} — ${kind}</p>
    <p class="out"><a class="outbound" href="${url}" target="_blank" rel="noopener noreferrer">Open the live site ↗</a></p>
    <a class="still solo-still" href="${plate(key)}" data-set="solo-${key}" aria-label="View ${name} screenshot">
      <img alt="${name} — live site screenshot" src="${plate(key)}" loading="lazy" decoding="async" />
    </a>
    <p>${lead[0]}</p>
    <p>${lead[1]}</p>
    <div class="evidence">
      <h3>Field notes</h3>
      <dl>${statsHtml(stats)}</dl>
    </div>
    <p class="context">${context}</p>
  </div>`;
}

const WORKS = [
  {
    key: 'oz',
    name: 'Wizard of Oz',
    title: 'The Wizard of Oz · AI Pop-up Book',
    kind: 'AI pop-up book',
    url: 'https://faye538.github.io/',
    lead: [
      'A complete creative journal for an AI-made pop-up book: literary breakdown, visual rules and a prompt system, carried through first/last-frame animation and a final film cut.',
      'Eight paper scenes lift off the page — from Dorothy’s arrival to the Emerald City — each kept inside one consistent illustrated world.',
    ],
    links: [['Open the live site ↗', 'https://faye538.github.io/']],
    stats: [['8', 'Scenes raised'], ['6', 'Journal chapters'], ['1', 'Playable film']],
    context: '《绿野仙踪》AI 立体书 · 创作手账 — from literary breakdown and AI prompt archive to a finished 剪映 film.',
  },
  {
    key: 'atlas',
    name: 'Travel Atlas',
    title: 'Faye’s Travel Atlas',
    kind: 'Travel knowledge base',
    url: 'https://faye538.github.io/-faye-travel-atlas/',
    lead: [
      'A linked, searchable travel knowledge base that grows from continent to country, region, town and exact place.',
      'Notes gather restaurants, markets, landscapes and photographs, while a relationship graph shows how destinations connect.',
    ],
    links: [['Open the live site ↗', 'https://faye538.github.io/-faye-travel-atlas/']],
    stats: [['7', 'Continents'], ['5', 'Place levels'], ['∞', 'Places to add']],
    context: 'Faye’s Travel Atlas — 世界旅行知识库, published with Quartz. 洲 → 国家 → 地区 → 城镇 → 具体地点.',
  },
  {
    key: 'frequency',
    name: 'Enchanted Frequency',
    title: 'MEDIUM — Five communication theories on vinyl',
    kind: 'Interactive vinyl exhibition',
    url: 'https://faye538.github.io/THE-ENCHANTED-FREQUENCY/',
    lead: [
      'An interactive vinyl exhibition: five communication theories pressed as five records and explored with one needle.',
      'Drag a disc to spin it and each theory unfolds as a collage of archival clippings, halftone photographs and diagrams.',
    ],
    links: [['Open the live site ↗', 'https://faye538.github.io/THE-ENCHANTED-FREQUENCY/']],
    stats: [['5', 'Records · theories'], ['1', 'Needle'], ['2026', 'Exhibition']],
    context: 'THE ENCHANTED FREQUENCY — MEDIUM, five records, one needle. Sound off; drag to explore the press.',
  },
  {
    key: 'silence',
    name: 'White Silence',
    title: 'WHITE SILENCE · 白色静默',
    kind: 'Interactive case file',
    url: 'https://faye538.github.io/ye.White-silence/',
    lead: [
      'A fictional case dossier staged as an interactive archive: in 1968, nine people vanished from a room locked from the inside.',
      'Black, white and a single red field — the file unfolds page by page as you turn through what it calls White Silence.',
    ],
    links: [['Open the live site ↗', 'https://faye538.github.io/ye.White-silence/']],
    stats: [['1968', 'The incident'], ['9', 'Missing persons'], ['1', 'Red field']],
    context: '虚构案例档案 · FICTIONAL CASE FILE WS-68-09. Hold any key to skip the opening, then ← → to page through.',
  },
];
const PROJECT = Object.fromEntries(WORKS.map((work) => [work.key, work]));

const SECTIONS = [
  /* 0 · King — About me */
  `<div class="case solo about">
    <div class="about-hero">
      <figure class="about-id">
        <a class="still about-portrait" href="assets/plates/about-rabbit.jpg" data-set="portrait" aria-label="View Faye’s rabbit guide">
          <img alt="Faye’s rabbit guide, ears up and ready to hop" loading="lazy" decoding="async" src="assets/plates/about-rabbit.jpg" />
        </a>
        <figcaption>
          <span class="about-kicker">The guide on this board</span>
          <b>Faye</b>
          <span>Designer · Creative developer<br />Collector of curiosities</span>
        </figcaption>
      </figure>
      <div class="about-copy">
        <p class="about-lead">Hi, I’m Faye — a designer and creative developer who follows whatever looks new, odd or a little impossible.</p>
        <p>I like things that make me look twice: a pop-up book that lifts off the page, a record that hides a theory under the needle, a locked-room case that unfolds as you read, a map that grows a little larger every time I travel.</p>
        <p>Most of what I make begins as “what if we could touch this?” and ends as something you can open in a browser. This chessboard is one of those experiments — a lamplit board you can walk along, where every piece is a door, and the rabbit hops between them to show you around.</p>
      </div>
    </div>
    <div class="about-tags">
      <span class="about-kicker">Currently curious about</span>
      <ul>
        <li>AI pop-up books</li>
        <li>vinyl &amp; old media</li>
        <li>interactive fiction</li>
        <li>maps &amp; travel notes</li>
        <li>halftone print texture</li>
        <li>chessboards &amp; small rituals</li>
        <li>rabbits, obviously</li>
      </ul>
    </div>
    <p class="about-quote">“Stay curious enough to press the button.”</p>
    <div class="evidence">
      <h3>Field notes</h3>
      <dl>
        <div><dt>Interactive worlds built</dt><dd>4</dd></div>
        <div><dt>Curiosities collected</dt><dd>∞</dd></div>
        <div><dt>Rabbits on the board</dt><dd>1</dd></div>
      </dl>
    </div>
  </div>`,

  /* 1 · Queen — Selected works (all four projects as cards) */
  `<div class="works">${WORKS.map(workCard).join('')}</div>`,

  /* 2 · Knight — Travel Atlas */
  projectPage(PROJECT.atlas),

  /* 3 · Bishop — Enchanted Frequency */
  projectPage(PROJECT.frequency),

  /* 4 · Rook — White Silence */
  projectPage(PROJECT.silence),

  /* 5 · Pawn — Wizard of Oz */
  projectPage(PROJECT.oz),

  /* 6 · Rook — Achievements */
  `<h3>Awards</h3>
  <p>Finalist, student interactive category — 2026. Placeholder.</p>
  <p>Honourable mention, web experiment of the year — 2025. Placeholder.</p>
  <h3>Talks</h3>
  <p>“Small details, big worlds” — student design meetup, 2026. Placeholder.</p>`,

  /* 7 · Pawn — Contact */
  `<p>For commissions, collaborations or a hello — write any time.</p>
  <div class="network">
    <a href="mailto:hello@example.com">hello@example.com</a>
    <a href="#">Instagram ↗</a>
    <a href="#">LinkedIn ↗</a>
    <a href="#">GitHub ↗</a>
  </div>
  <p class="meta">Based in — your city. Open to internships and freelance work.</p>`,
];

/* ---------- 03 · DOM scaffolding ---------- */

const root = document.getElementById('checkmate');
const panel = root.querySelector('#cm-story');
const textView = root.querySelector('.textview');
const boardFooter = root.querySelector('footer');
const dialButton = boardFooter.querySelector('.pulse');
const dialog = root.querySelector('dialog');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const buttons = [];
function buildDom() {
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'cm-retry';
  retry.textContent = 'Retry interactive view';
  textView.append(retry);
  LAYOUT.forEach((spec, i) => {
    const det = document.createElement('details');
    const sum = document.createElement('summary');
    sum.textContent = spec.name;
    const body = document.createElement('div');
    body.innerHTML = SECTIONS[i];
    det.append(sum, body);
    textView.append(det);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.hidden = true;
    btn.className = 'target';
    btn.setAttribute('aria-label', spec.kind + ' — ' + spec.name);
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'cm-story');
    const tag = document.createElement('span');
    tag.className = 'tag';
    const tagText = document.createElement('span');
    tagText.textContent = spec.name;
    tag.append(tagText);
    btn.append(tag);
    root.insertBefore(btn, panel);
    buttons.push(btn);
  });
}
buildDom();
const closeViewer = bindImageViewer(dialog);
bindProjectGallery();

/* ---------- 04 · image viewer & project gallery ---------- */

/** Ignore late image loads when the viewer advances or closes. */
function bindImageViewer(dlg) {
  const imageViewport = dlg.querySelector('.lightpic'),
    photoCaption = dlg.querySelector('.lightrow span');
  let photoGroup = [],
    photoIndex = 0,
    imageRequest = 0,
    swipeStart = null;
  function displayPhoto(index) {
    const n = photoGroup.length;
    if (!n) return;
    photoIndex = (index + n) % n;
    const a = photoGroup[photoIndex],
      image = new Image(),
      id = ++imageRequest;
    image.alt = a.querySelector('img').alt;
    photoCaption.textContent = (n > 1 ? photoIndex + 1 + ' / ' + n + '  ·  ' : '') + image.alt;
    dlg.querySelectorAll('[data-step]').forEach((b) => (b.hidden = n < 2));
    imageViewport.classList.remove('zoom');
    imageViewport.scrollTo(0, 0);
    image.onload = () => {
      if (id !== imageRequest || !dlg.open) return;
      imageViewport.replaceChildren(image);
      if (!reducedMotion.matches)
        image.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 230, easing: 'ease-out' });
    };
    image.onerror = () => {
      if (id === imageRequest) {
        image.onerror = null;
        image.src = a.querySelector('img').src;
      }
    };
    image.src = a.href;
  }
  function close() {
    if (dlg.open) dlg.close();
    imageRequest++;
    imageViewport.replaceChildren();
    photoGroup = [];
  }
  root.addEventListener('click', (event) => {
    const a = event.target.closest('a.still');
    if (!a) return;
    event.preventDefault();
    photoGroup = [...a.closest('.case,.words,details').querySelectorAll('.still')].filter(
      (o) => o.dataset.set === a.dataset.set
    );
    dlg.showModal();
    displayPhoto(photoGroup.indexOf(a));
  });
  dlg.querySelector('[data-close]').onclick = close;
  dlg.querySelectorAll('[data-step]').forEach((b) => (b.onclick = () => displayPhoto(photoIndex + Number(b.dataset.step))));
  dlg.addEventListener('keydown', (event) => {
    if (event.key.startsWith('Arrow')) {
      event.preventDefault();
      displayPhoto(photoIndex + (event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1));
    }
  });
  dlg.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  let lastSwipe = 0;
  imageViewport.onpointerdown = (event) => {
    if (!event.isPrimary || imageViewport.classList.contains('zoom')) return;
    swipeStart = [event.clientX, event.clientY];
    imageViewport.setPointerCapture(event.pointerId);
  };
  imageViewport.onpointerup = (event) => {
    if (!swipeStart) return;
    const dx = event.clientX - swipeStart[0],
      dy = event.clientY - swipeStart[1];
    swipeStart = null;
    if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy) && photoGroup.length > 1) {
      lastSwipe = performance.now();
      displayPhoto(photoIndex + (dx < 0 ? 1 : -1));
    }
  };
  imageViewport.onpointercancel = () => (swipeStart = null);
  imageViewport.ondragstart = (event) => event.preventDefault();
  imageViewport.onclick = () => {
    if (performance.now() - lastSwipe < 370) return;
    if (imageViewport.classList.toggle('zoom'))
      imageViewport.scrollLeft = (imageViewport.scrollWidth - imageViewport.clientWidth) * 0.5;
  };
  return close;
}

/** Preserve the gallery's own scroll offset across project expansion. */
function bindProjectGallery() {
  let galleryScrollTop = 0;
  root.addEventListener(
    'toggle',
    (event) => {
      const project = event.target;
      if (!project.matches('details.project')) return;
      const summary = project.querySelector('summary'),
        name = project.querySelector('b').textContent;
      summary.setAttribute('aria-label', project.open ? 'View all works' : name);
      if (!project.open) project.querySelectorAll('video').forEach((v) => v.pause());
      if (project.closest('article')) {
        panel.scrollTop = project.open ? 0 : galleryScrollTop;
        const projectPanel = project.open ? project.querySelector('.case') : project.parentElement;
        if (project.open && !reducedMotion.matches)
          project.querySelectorAll('.evidence dl>div').forEach((n, i) =>
            n.animate(
              [
                { opacity: 0, transform: 'translateY(8px)' },
                { opacity: 1, transform: 'translateY(0)' },
              ],
              { duration: 400, delay: 90 + i * 72, fill: 'backwards', easing: 'cubic-bezier(.2,.7,.3,1)' }
            )
          );
        if (!reducedMotion.matches)
          projectPanel.animate(
            [
              { opacity: 0.32, transform: 'translateY(7px)' },
              { opacity: 1, transform: 'translateY(0)' },
            ],
            { duration: 280, easing: 'cubic-bezier(.2,.7,.3,1)' }
          );
      }
    },
    true
  );
  root.addEventListener(
    'click',
    (event) => {
      const s = event.target.closest('details.project summary');
      if (s && !s.parentElement.open) panel.scrollTop && (galleryScrollTop = panel.scrollTop);
    },
    true
  );
}

/* ---------- 05 · boot, fallback and context-loss recovery ---------- */

let sceneEvents = new AbortController();
let renderer = null;
let shadow = null;
let frameId = 0;
let generation = 0;
let initializing = false;
let mounted = false;
let threeModule = null;
let contextLosses = [];
let liveScene = null;

function setBootState(next) {
  root.dataset.boot = next;
  root.setAttribute('aria-busy', String(next === 'waiting'));
  textView.hidden = next !== 'fallback';
}

function disposeScene() {
  sceneEvents.abort();
  cancelAnimationFrame(frameId);
  frameId = 0;
  if (dialog.open) closeViewer();
  liveScene?.dispose?.();
  liveScene = null;
  shadow?.dispose();
  renderer?.dispose();
  root.querySelectorAll('canvas').forEach((el) => el.remove());
  renderer = shadow = null;
  panel.querySelectorAll('video').forEach((v) => v.pause());
  panel.querySelector('.words').replaceChildren();
  panel.hidden = boardFooter.hidden = true;
  delete root.dataset.current;
  delete root.dataset.hover;
  delete root.dataset.grip;
  root.dataset.mode = 'board';
  buttons.forEach((b, i) => {
    b.hidden = true;
    b.setAttribute('aria-expanded', 'false');
    b.removeAttribute('aria-disabled');
    b.setAttribute('aria-label', LAYOUT[i].kind + ' — ' + LAYOUT[i].name);
    delete b.dataset.transition;
    b.firstElementChild.classList.remove('closed-tag');
  });
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
async function loadThree(attempt) {
  if (threeModule) return threeModule;
  const local = new URL('../vendor/three.module.js', import.meta.url).href;
  const moduleUrl =
    attempt === 0 ? local : attempt === 1 ? THREE_URL : local + '?retry=' + generation;
  let timer;
  try {
    const result = await Promise.race([
      import(/* @vite-ignore */ moduleUrl),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Three.js load timeout')), attempt === 0 ? 4500 : 6200);
      }),
    ]);
    if (result.REVISION !== '180') throw new Error('Module revision mismatch');
    threeModule = result;
    return threeModule;
  } finally {
    clearTimeout(timer);
  }
}
const isCurrent = (token) => mounted && token === generation && root.isConnected;

async function bootScene() {
  if (mounted || initializing) return;
  mounted = true;
  initializing = true;
  const token = ++generation;
  setBootState('waiting');
  for (let n = 0; n < 3; n++) {
    if (n) await sleep(n === 1 ? 350 : 950);
    if (!isCurrent(token)) return;
    try {
      const mod = await loadThree(n);
      if (!isCurrent(token)) return;
      if (!root.clientWidth || !root.clientHeight) throw new Error('Awaiting viewport');
      sceneEvents = new AbortController();
      liveScene = startScene(mod);
      if (!renderer || !renderer.domElement.width || renderer.getContext().isContextLost())
        throw new Error('Drawing surface not ready');
      setBootState('ready');
      initializing = false;
      // Deep link: #/selected-works, #/travel-atlas, #/enchanted-frequency, #/white-silence, #/wizard-of-oz, #/achievements, #/contact, #/about
      const deep = location.hash.replace(/^#\/?/, '').toLowerCase();
      const index = LAYOUT.findIndex((s) => slug(s.name) === deep);
      if (index > 0) liveScene.openByIndex(index);
      return;
    } catch (err) {
      if (!isCurrent(token)) return;
      console.warn('scene attempt failed:', err);
      disposeScene();
    }
  }
  if (isCurrent(token)) {
    initializing = false;
    mounted = false;
    setBootState('fallback');
  }
}
function slug(name) {
  return name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]+/g, '-');
}

function onContextLost(event) {
  event.preventDefault();
  if (!mounted) return;
  const now = performance.now();
  contextLosses = contextLosses.filter((t) => now - t < 30000);
  contextLosses.push(now);
  const token = ++generation;
  mounted = initializing = false;
  setBootState('waiting');
  disposeScene();
  if (contextLosses.length > 3) {
    setBootState('fallback');
    return;
  }
  setTimeout(() => {
    if (token === generation) bootScene();
  }, 220);
}
textView.querySelector('.cm-retry').addEventListener('click', () => {
  if (!mounted && !initializing) {
    contextLosses = [];
    generation++;
    mounted = false;
    bootScene();
  }
});
window.addEventListener('online', () => {
  if (!mounted && !initializing && root.dataset.boot === 'fallback') {
    generation++;
    mounted = false;
    bootScene();
  }
});
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) {
    mounted = initializing = false;
    generation++;
    disposeScene();
  }
});

/* ---------- 06 · the 3D scene ---------- */

function startScene(THREE) {
  const resources = new Set();
  const track = (r) => (resources.add(r), r);
  const listen = (node, name, fn, opts = {}) =>
    node.addEventListener(name, fn, { ...opts, signal: sceneEvents.signal });

  /* ---- renderer ---- */
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!context || context.isContextLost()) throw new Error('WebGL 2 context unavailable');
  renderer = new THREE.WebGLRenderer({ canvas, context, antialias: false, alpha: false });
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    throw new Error(gl.getProgramInfoLog(program) + gl.getShaderInfoLog(vs) + gl.getShaderInfoLog(fs));
  };
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  root.prepend(canvas);
  canvas.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 70);
  let sceneRenderTarget = null;
  const { models, edge, inlay } = buildPieceModels();
  const { keyLight, rimLight } = createLighting();
  const uniforms = createBoard();
  const { printScene, printCamera } = createPrintPass();

  /* ======================= piece geometry ======================= */
  function buildPieceModels() {
    const king = new THREE.Group();
    const stone = track(new THREE.MeshStandardMaterial({ color: 0xe5ece7, metalness: 0.28, roughness: 0.31 }));
    const edge = track(new THREE.MeshStandardMaterial({ color: 0xc9dacf, metalness: 0.61, roughness: 0.23 }));
    const inlay = track(new THREE.MeshStandardMaterial({ color: 0x24312c, metalness: 0.5, roughness: 0.4 }));
    const segments = innerWidth < 700 ? 56 : 88;

    // Turned profile, from the contact lip to the finial.
    const profile = [
      [0, 0], [0.425, 0], [0.452, 0.007], [0.471, 0.027], [0.478, 0.055], [0.478, 0.084], [0.466, 0.106],
      [0.43, 0.116], [0.427, 0.127], [0.45, 0.14], [0.457, 0.159], [0.451, 0.18], [0.407, 0.204], [0.385, 0.221],
      [0.368, 0.243], [0.342, 0.27], [0.313, 0.283], [0.271, 0.302], [0.257, 0.326], [0.27, 0.343], [0.276, 0.363],
      [0.263, 0.383], [0.227, 0.399], [0.218, 0.421], [0.199, 0.478], [0.174, 0.584], [0.154, 0.718], [0.14, 0.88],
      [0.136, 1.024], [0.143, 1.176], [0.162, 1.294], [0.186, 1.354], [0.224, 1.385], [0.298, 1.402], [0.323, 1.417],
      [0.329, 1.436], [0.319, 1.456], [0.28, 1.47], [0.23, 1.486], [0.214, 1.506], [0.245, 1.527], [0.248, 1.548],
      [0.228, 1.567], [0.186, 1.577], [0.177, 1.61], [0.197, 1.664], [0.236, 1.734], [0.28, 1.797], [0.311, 1.841],
      [0.32, 1.86], [0.318, 1.877], [0.306, 1.893], [0.262, 1.914], [0.192, 1.933], [0.14, 1.942], [0.111, 1.957],
      [0.108, 1.983], [0.086, 2], [0, 2],
    ];
    addMesh(king, new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments), stone);
    for (const [radius, y, tube, mat] of [
      [0.448, 0.115, 0.012, inlay],
      [0.264, 0.341, 0.012, edge],
      [0.22, 0.405, 0.01, inlay],
      [0.205, 1.5, 0.013, inlay],
      [0.318, 1.437, 0.011, edge],
      [0.312, 1.882, 0.012, edge],
    ]) {
      const band = addMesh(king, new THREE.TorusGeometry(radius, tube, 8, segments), mat);
      band.rotation.x = Math.PI / 2;
      band.position.y = y;
    }
    const cross = new THREE.Shape();
    const outline = [
      [-0.046, 0], [0.046, 0], [0.037, 0.145], [0.135, 0.132], [0.135, 0.222], [0.037, 0.21],
      [0.054, 0.344], [-0.054, 0.344], [-0.037, 0.21], [-0.135, 0.222], [-0.135, 0.132], [-0.037, 0.145],
    ];
    outline.forEach(([x, y], i) => (i ? cross.lineTo(x, y) : cross.moveTo(x, y)));
    cross.closePath();
    const finial = addMesh(
      king,
      new THREE.ExtrudeGeometry(cross, { depth: 0.067, bevelSegments: 3, bevelThickness: 0.01, bevelSize: 0.009 }),
      stone
    );
    finial.position.set(0, 1.984, -0.0335);
    finial.rotation.y = -0.23;
    scene.add(king);

    const models = [king];
    function addLathe(parent, coords, material = stone) {
      return addMesh(parent, new THREE.LatheGeometry(coords.map((c) => new THREE.Vector2(...c)), segments), material);
    }
    function addMesh(parent, geo, mat = stone) {
      const m = new THREE.Mesh(track(geo), mat);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    }
    function addBead(parent, x, y, z, r, sy = 1, mat = stone) {
      const m = addMesh(parent, new THREE.SphereGeometry(r, 24, 16), mat);
      m.scale.y = sy;
      m.position.set(x, y, z);
      return m;
    }
    function addRing(g, y, r, t, m = edge) {
      const o = addMesh(g, new THREE.TorusGeometry(r, t, 8, segments), m);
      o.rotation.x = Math.PI / 2;
      o.position.y = y;
    }

    const foot = profile.filter(([, y]) => y <= 0.399);
    for (let i = 1; i < LAYOUT.length; i++) {
      const { kind } = LAYOUT[i];
      const g = new THREE.Group();
      models.push(g);
      scene.add(g);
      const template = models.find((_, index) => LAYOUT[index].kind === kind && index < i);
      if (template) {
        for (const child of template.children) g.add(child.clone());
        continue;
      }
      addRing(g, 0.115, 0.448, 0.012, inlay);
      addRing(g, 0.341, 0.264, 0.012);

      if (kind === 'Queen') {
        addLathe(
          g,
          foot.concat([
            [0.203, 0.456], [0.175, 0.55], [0.131, 0.86], [0.133, 1.08], [0.153, 1.23], [0.185, 1.3], [0.25, 1.35],
            [0.33, 1.38], [0.329, 1.41], [0.303, 1.43], [0.22, 1.45], [0.199, 1.49], [0.231, 1.515], [0.235, 1.545],
            [0.214, 1.57], [0.201, 1.6], [0.212, 1.7], [0.258, 1.774], [0.286, 1.81], [0.288, 1.85], [0.274, 1.875],
            [0.22, 1.893], [0.195, 1.934], [0.133, 1.982], [0.086, 1.998], [0, 2.02],
          ])
        );
        addRing(g, 1.395, 0.323, 0.014);
        addRing(g, 1.49, 0.199, 0.014, inlay);
        addRing(g, 1.82, 0.284, 0.014);
        addBead(g, 0, 2.071, 0, 0.104, 1.07);
        addRing(g, 2, 0.095, 0.012);
        for (let j = 0; j < 10; j++) {
          const a = (j * Math.PI) / 5,
            x = Math.cos(a),
            z = Math.sin(a);
          const cusp = addMesh(g, new THREE.CylinderGeometry(0.018, 0.081, 0.215, 8), edge);
          cusp.position.set(0.281 * x, 1.904, 0.281 * z);
          cusp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.37 * x, 1, 0.37 * z).normalize());
          addBead(g, x * 0.321, 2.018, z * 0.321, 0.035);
        }
      }

      if (kind === 'Knight') {
        addLathe(
          g,
          foot.concat([[0.233, 0.426], [0.327, 0.449], [0.35, 0.47], [0.345, 0.493], [0.3, 0.51], [0, 0.513]])
        );
        addRing(g, 0.47, 0.345, 0.012);
        // A curved solid loft through the shoulders, neck, poll and tapered muzzle.
        function addLoft(slices, mat) {
          const n = 28,
            rows = slices.length,
            verts = [],
            idx = [];
          for (let j = 0; j < rows; j++) {
            const [x, y, r, d, tilt] = slices[j];
            for (let k = 0; k < n; k++) {
              const a = (2 * Math.PI * k) / n,
                t = r * Math.cos(a);
              verts.push(x + t * Math.cos(tilt), y + t * Math.sin(tilt), d * Math.sin(a));
              if (j > 0) {
                const q = j * n + k,
                  r0 = j * n + ((k + 1) % n);
                idx.push(q - n, q, r0, r0, r0 - n, q - n);
              }
            }
          }
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
          geo.setIndex(idx);
          geo.computeVertexNormals();
          return addMesh(g, geo, mat);
        }
        addLoft(
          [
            [0, 0.495, 0.318, 0.26, 0], [0.015, 0.56, 0.342, 0.27, 0], [0.065, 0.69, 0.304, 0.236, 0],
            [0.113, 0.865, 0.242, 0.205, 0], [0.117, 1.033, 0.198, 0.187, 0], [0.068, 1.171, 0.22, 0.193, 0],
            [-0.022, 1.291, 0.24, 0.205, 0.22], [-0.095, 1.408, 0.249, 0.201, 0.53], [-0.15, 1.475, 0.185, 0.186, 1.14],
            [-0.244, 1.453, 0.165, 0.166, 1.75], [-0.319, 1.387, 0.151, 0.14, 2.02], [-0.454, 1.297, 0.112, 0.109, 2.16],
            [-0.522, 1.246, 0.114, 0.121, 2.18], [-0.57, 1.211, 0.084, 0.092, 2.22], [-0.605, 1.185, 0.015, 0.022, 2.22],
            [-0.61, 1.18, 0, 0, 2.22],
          ],
          stone
        );
        for (const s of [-1, 1]) {
          const ear = addMesh(g, new THREE.ConeGeometry(0.085, 0.303, 12), stone);
          ear.position.set(-0.09, 1.732, s * 0.091);
          ear.rotation.z = -0.17;
          ear.rotation.x = s * 0.22;
          addBead(g, -0.256, 1.487, s * 0.158, 0.044, 0.74, inlay);
          addBead(g, -0.268, 1.502, s * 0.18, 0.016, 1, edge);
          addBead(g, -0.523, 1.276, s * 0.105, 0.025, 0.78, inlay);
          addBead(g, -0.115, 1.307, s * 0.108, 0.109, 1.16);
        }
        for (let j = 0; j <= 13; j++) {
          const t = j / 13,
            a = t * 1.56;
          const m = addBead(
            g,
            0.412 * Math.sin(a) - 0.012,
            1.568 + 0.016 * Math.sin(3 * a) - 0.93 * (1 - Math.cos(a)),
            0,
            0.103,
            1.46,
            edge
          );
          m.rotation.z = -1.2 + 0.8 * t;
          m.scale.z = 1.25;
        }
      }

      if (kind === 'Bishop') {
        addLathe(
          g,
          foot.concat([
            [0.193, 0.479], [0.151, 0.659], [0.128, 0.867], [0.144, 1.048], [0.183, 1.123], [0.273, 1.151],
            [0.326, 1.172], [0.329, 1.202], [0.298, 1.226], [0.21, 1.254], [0.241, 1.277], [0.241, 1.308],
            [0.209, 1.334], [0, 1.351],
          ])
        );
        addRing(g, 1.196, 0.325, 0.011);
        addRing(g, 1.25, 0.218, 0.011, inlay);
        const mitre = track(stone.clone());
        mitre.side = THREE.DoubleSide;
        mitre.onBeforeCompile = (s) => {
          s.vertexShader = 'varying vec3 cutP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncutP = position;');
          // Cut the bishop's mitre in local space so the slit follows the tilt.
          s.fragmentShader =
            'varying vec3 cutP;\n' +
            s.fragmentShader.replace(
              '#include <clipping_planes_fragment>',
              `#include <clipping_planes_fragment>
          if (cutP.y > 1.481 && abs(cutP.x + .73 * (cutP.y - 1.57)) < .037) discard;
        `
            );
        };
        addLathe(
          g,
          [[0, 1.31], [0.172, 1.316], [0.215, 1.361], [0.239, 1.413], [0.245, 1.488], [0.229, 1.558], [0.182, 1.657], [0.107, 1.769], [0.052, 1.852], [0, 1.877]],
          mitre
        );
        addBead(g, 0, 1.894, 0, 0.07, 1.05);
      }

      if (kind === 'Rook') {
        addLathe(
          g,
          foot.concat([
            [0.251, 0.432], [0.294, 0.45], [0.294, 0.49], [0.278, 0.51], [0.239, 0.586], [0.227, 0.905], [0.235, 1.055],
            [0.256, 1.109], [0.335, 1.147], [0.351, 1.194], [0.354, 1.224], [0.374, 1.237], [0.38, 1.352], [0.37, 1.375],
            [0.259, 1.375], [0.25, 1.342], [0.25, 1.27], [0, 1.27],
          ])
        );
        addRing(g, 1.202, 0.351, 0.013);
        addRing(g, 0.512, 0.279, 0.011, inlay);
        for (let j = 0; j < 6; j++) {
          const a = (j * Math.PI) / 3 + 0.16;
          const shape = new THREE.Shape();
          shape.absarc(0, 0, 0.37, a, a + 0.666, false);
          shape.absarc(0, 0, 0.269, a + 0.666, a, true);
          shape.closePath();
          const tower = addMesh(
            g,
            new THREE.ExtrudeGeometry(shape, { depth: 0.168, bevelThickness: 0.01, bevelSize: 0.009, bevelSegments: 2, curveSegments: 9 })
          );
          tower.rotation.x = -Math.PI / 2;
          tower.position.y = 1.37;
        }
      }

      if (kind === 'Pawn') {
        addLathe(
          g,
          foot.concat([
            [0.2, 0.433], [0.165, 0.545], [0.147, 0.686], [0.169, 0.759], [0.217, 0.803], [0.281, 0.821], [0.291, 0.844],
            [0.272, 0.869], [0.182, 0.884], [0.139, 0.902], [0, 0.913],
          ])
        );
        addRing(g, 0.841, 0.282, 0.01);
        addBead(g, 0, 1.096, 0, 0.261, 1.015);
      }
    }
    return { models, edge, inlay };
  }

  /* ======================= lighting ======================= */
  function createLighting() {
    const keyLight = new THREE.SpotLight(0xffffff, 96, 20, 0.72, 0.92, 2);
    keyLight.position.set(-4.65, 5.55, 2.9);
    keyLight.target.position.set(0.5, 0, -0.6);
    keyLight.castShadow = true;
    shadow = keyLight.shadow;
    shadow.mapSize.setScalar(innerWidth < 650 ? 512 : 1024);
    shadow.bias = -0.00025;
    shadow.normalBias = 0.009;
    shadow.camera.near = 2;
    shadow.camera.far = 15;
    const rimLight = new THREE.DirectionalLight(0xffffff, 2.4);
    rimLight.position.set(2, 3, -4);
    const bounce = new THREE.HemisphereLight(0xffffff, 0xc9d7cf, 0.3);
    scene.add(keyLight, keyLight.target, rimLight, bounce);
    return { keyLight, rimLight };
  }

  /* ======================= board floor ======================= */
  /** The floor material receives real shadows and analytic contact shading. */
  function createBoard() {
    const uniforms = {
      orient: { value: -1 },
      compact: { value: 0 },
      shift: { value: new THREE.Vector2() },
      progress: { value: 0 },
      lean: { value: 0 },
      base: { value: 0 },
      lightLevel: { value: 0 },
      // One dynamic contact/occlusion blob per piece (0..7) and the rabbit (8): (x, z, strength, radiusScale)
      spots: { value: Array.from({ length: 9 }, () => new THREE.Vector4(0, 0, 0, 1)) },
    };
    const ground = track(new THREE.MeshStandardMaterial({ roughness: 0.93, metalness: 0 }));
    ground.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader =
        'varying vec3 worldPoint;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nworldPoint = (modelMatrix * vec4(position, 1.)).xyz;');
      shader.fragmentShader =
        `
      varying vec3 worldPoint;
      uniform vec2 shift;
      uniform float orient, compact, progress, lean, base, lightLevel;
      uniform vec4 spots[9];
    ` +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
      #include <color_fragment>

      // Translate the checker coordinates and contact patches under a fixed light.
      vec2 p = worldPoint.xz;
      vec2 uv = mat2(.707107, .707107, -.707107, .707107) * (p + shift) + .5;
      float odd = mod(floor(uv.x) + floor(uv.y), 2.);
      vec2 f = abs(fract(uv) - .5);
      float tile = 1. - smoothstep(.493, .50, max(f.x, f.y));
      float spill = length((p - vec2(.22, -.68)) * vec2(.89, 1.));
      float pool = exp(-.041 * spill * spill) * (1. - smoothstep(2., 5.7, spill));
      float pattern = mix(.019, .84, odd) * mix(.46, 1., tile);
      float closeUp = exp(-dot(
        (p - vec2(1.53 * orient, 0.)) * vec2(.66, 1.46),
        (p - vec2(1.53 * orient, 0.)) * vec2(.66, 1.46)
      ) * 1.75);

      // Upright contact centers follow desktop layout order. Compact mode uses mapped shadows.
      float cover = length(p - vec2(base, 0.));
      float contact = 1.;
      for (int k = 0; k < 9; k++) {
        vec4 s = spots[k];
        float sd = length(p + shift - s.xy);
        float sm = smoothstep(.34 * s.w, .63 * s.w, sd);
        contact *= mix(1., mix(.24 + .76 * sm, 1., progress), s.z);
      }
      contact = mix(contact, 1., compact);

      // The selected piece casts a longer contact shadow as its axis approaches the floor.
      contact *= mix(1., mix(smoothstep(.42, .72, cover), .99, lean), progress);
      float bodyAO = length(vec2(p.x - (base + orient * clamp((p.x - base) * orient, 0., 2. * lean)), p.y));
      contact *= mix(1., .18 + .82 * smoothstep(.035, .51, bodyAO), lean);
      float behind = smoothstep(.05, .96, -p.y) * (1. - smoothstep(.4, 1.55, abs(p.x)));
      float floorLight = mix(pool * pattern * (1. - .55 * behind), closeUp * .6, progress);
      diffuseColor.rgb = vec3(floorLight * contact * (1. + lightLevel * .09));
    `
          )
          .replace(
            '#include <opaque_fragment>',
            `
      outgoingLight *= mix(pool, closeUp, progress);
      #include <opaque_fragment>
    `
          );
    };
    const board = new THREE.Mesh(track(new THREE.PlaneGeometry(26, 26)), ground);
    board.rotation.x = -Math.PI / 2;
    board.receiveShadow = true;
    scene.add(board);
    return uniforms;
  }

  /* ======================= print pass ======================= */
  function createPrintPass() {
    // Ordered thresholds stay locked to the display, including during camera travel.
    const target = track(new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    sceneRenderTarget = target;
    const printScene = new THREE.Scene();
    const printCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    const printMaterial = track(
      new THREE.ShaderMaterial({
        depthWrite: false,
        depthTest: false,
        uniforms: { raw: { value: target.texture } },
        vertexShader: `
      varying vec2 st;
      void main() {
        st = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
        fragmentShader: `
      uniform sampler2D raw;
      varying vec2 st;

      float bayer2(vec2 p) {
        vec2 a = mod(floor(p), 2.);
        return 2. * a.x + 3. * a.y - 4. * a.x * a.y;
      }

      void main() {
        // Three 2x2 ranks form an 8x8 threshold ordered in screen pixels.
        vec2 p = floor(gl_FragCoord.xy);
        float rank = 16. * bayer2(p) + 4. * bayer2(p * .5) + bayer2(p * .25);
        float t = (rank + .5) / 64.;
        float l = dot(texture2D(raw, st).rgb, vec3(.25, .65, .10));
        float v = clamp(pow(l, .78) * 1.19, 0., 1.);
        float dotInk = smoothstep(t - .022, t + .022, v) * smoothstep(.0, .035, v);
        vec3 paper = vec3(.0314, .0471, .0471);
        vec3 mint = vec3(.79, .995, .884);
        vec3 rgb = mix(paper, mint, .85 * dotInk + .15 * v);
        gl_FragColor = vec4(rgb, 1.);
      }
    `,
      })
    );
    printScene.add(new THREE.Mesh(track(new THREE.PlaneGeometry(2, 2)), printMaterial));
    return { printScene, printCamera };
  }

  /* ======================= per-piece preparation ======================= */
  let width, height, portrait, quality = 1;
  const pieces = models.map(preparePiece);

  /** Give each piece independent material uniforms and a precomputed tilt envelope. */
  function preparePiece(mesh, i) {
    const spec = LAYOUT[i],
      button = buttons[i];
    const materials = new Map(),
      poolLight = { value: 1 };
    const hull = [],
      cloud = [];
    mesh.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if (!materials.has(m)) {
        const clone = track(m.clone());
        clone.onBeforeCompile = (shader, gl) => {
          m.onBeforeCompile(shader, gl);
          shader.uniforms.poolLight = poolLight;
          shader.fragmentShader =
            'uniform float poolLight;\n' +
            shader.fragmentShader.replace(
              '#include <opaque_fragment>',
              `
          // A 4x4 coverage mask reveals the board at the edge of the light pool.
          if (poolLight < .32) {
            vec2 b = mod(floor(gl_FragCoord.xy), 2.);
            vec2 c = mod(floor(gl_FragCoord.xy * .5), 2.);
            float rank = 4. * (2. * b.x + 3. * b.y - 4. * b.x * b.y)
              + 2. * c.x + 3. * c.y - 4. * c.x * c.y;
            if (poolLight < .02 * (rank + .5)) discard;
          }
          outgoingLight *= poolLight * poolLight;
          #include <opaque_fragment>
        `
            );
        };
        clone.customProgramCacheKey = () => 'board-light-1' + m.onBeforeCompile.toString();
        materials.set(m, clone);
      }
      o.material = materials.get(m);
      o.updateMatrix();
      const coords = o.geometry.attributes.position,
        v = new THREE.Vector3();
      for (let j = 0; j < coords.count; j++) {
        v.fromBufferAttribute(coords, j).applyMatrix4(o.matrix);
        hull.push([-v.x, v.y]);
        cloud.push(v.x, v.y, v.z);
      }
    });
    // Sample the support height for sideways falls. Oblique throws use the full point cloud.
    const support = [];
    for (let j = 0; j <= TILT_SAMPLES; j++) {
      const a = (MAX_TILT * j) / TILT_SAMPLES,
        cs = Math.cos(a),
        sn = Math.sin(a);
      let q = 0;
      for (let k = 0; k < hull.length; k++) q = Math.max(q, hull[k][0] * sn - hull[k][1] * cs);
      support.push(q);
    }
    button.classList.toggle('low', spec.labelBelow);
    return {
      ...spec,
      mesh,
      index: i,
      poolLight,
      available: true,
      x: 0,
      z: 0,
      button,
      label: button.firstElementChild,
      materials,
      cloud: new Float32Array(cloud),
      support,
      // living-board state (independent per piece)
      isAnchor: !!spec.anchor,
      glide: spec.glide || null,
      home: gridToTile(spec.grid),
      square: gridToTile(spec.grid),
      jump: null,
      notice: null,
      pose: { ox: 0, oz: 0, h: 0, sx: 1, sy: 1, lean: 0, ux: 0, uz: 1 },
      nextReadyAt: 0,
      noticeReadyAt: 0,
    };
  }

  /* ======================= living board: piece glides & rabbit ======================= */
  // Two independent systems share only the occupancy table and a read-only pose channel.
  // Pieces never leave the board: they glide along a lattice axis, forward or backward,
  // one or two squares, keeping a clear tile between neighbours at all times.
  const occupancy = new Map(); // "i,j" → { type: 'piece', piece } | { type: 'rabbit' }
  const sqKey = (i, j) => i + ',' + j;
  for (const piece of pieces) occupancy.set(sqKey(piece.square[0], piece.square[1]), { type: 'piece', piece });

  const living = { enabled: true, nextAt: 0, homecoming: false, nextHomeAt: 0 };
  const resetPose = (p) => {
    p.ox = 0;
    p.oz = 0;
    p.h = 0;
    p.sx = 1;
    p.sy = 1;
    p.lean = 0;
  };
  let compactNow = false;

  /* ---- rabbit rig: the original illustration cut out, printed through the same halftone pass ---- */
  const RABBIT_H = 1.04;
  const RABBIT_W = RABBIT_H * (377 / 400);
  let rabbitReady = false;
  const rabbitTex = track(
    new THREE.TextureLoader().load(new URL('../assets/rabbit.png', import.meta.url).href, () => {
      rabbitReady = true;
      requestDraw();
    })
  );
  rabbitTex.colorSpace = THREE.SRGBColorSpace;
  const rabbitGeo = track(new THREE.PlaneGeometry(1, 1));
  rabbitGeo.translate(0, 0.5, 0); // pivot at the feet so squash & lean stay grounded
  const rabbitLight = { value: 1 };
  const rabbitMat = track(new THREE.MeshBasicMaterial({ map: rabbitTex, alphaTest: 0.42, side: THREE.DoubleSide, toneMapped: false }));
  rabbitMat.onBeforeCompile = (shader) => {
    shader.uniforms.poolLight = rabbitLight;
    shader.fragmentShader =
      'uniform float poolLight;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
          if (poolLight < .32) {
            vec2 b = mod(floor(gl_FragCoord.xy), 2.);
            vec2 c = mod(floor(gl_FragCoord.xy * .5), 2.);
            float rank = 4. * (2. * b.x + 3. * b.y - 4. * b.x * b.y)
              + 2. * c.x + 3. * c.y - 4. * c.x * c.y;
            if (poolLight < .02 * (rank + .5)) discard;
          }
          outgoingLight *= poolLight * poolLight;
          #include <opaque_fragment>
        `
      );
  };
  const rabbitDepth = track(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: rabbitTex, alphaTest: 0.42 }));
  const rabbitRig = new THREE.Group();
  const rabbitMesh = new THREE.Mesh(rabbitGeo, rabbitMat);
  rabbitMesh.castShadow = true;
  rabbitMesh.customDepthMaterial = rabbitDepth;
  rabbitMesh.frustumCulled = false;
  rabbitRig.add(rabbitMesh);
  rabbitRig.visible = false;
  scene.add(rabbitRig);

  const rabbit = {
    square: [1, 3], // bottom-left corner of the lit board
    x: 0,
    z: 0,
    facing: 1,
    hop: null,
    queue: null, // single-slot input buffer while hopping
  };
  {
    const [rx0, rz0] = tileToWorld(rabbit.square[0], rabbit.square[1]);
    rabbit.x = rx0;
    rabbit.z = rz0;
    occupancy.set(sqKey(rabbit.square[0], rabbit.square[1]), { type: 'rabbit' });
  }

  /* ---- shared helpers ---- */
  const isCompactNow = () => portrait && width / height < 0.62;

  function releaseTransit(j) {
    if (!j.mid) return;
    const mk = sqKey(j.mid[0], j.mid[1]);
    if (occupancy.get(mk)?.transit) occupancy.delete(mk);
  }

  function snapPiece(piece) {
    if (piece.jump) {
      releaseTransit(piece.jump);
      piece.square = piece.jump.to;
      piece.jump = null;
    }
    if (piece.notice) piece.notice = null;
    resetPose(piece.pose);
  }

  /* ---- piece movement: chess-like glides along the board axes ----
     Board tiles are diamonds. Stepping along +i or +j carries a piece toward the viewer
     ("forward"); stepping along −i or −j carries it away ("backward"). A glide runs one or
     two squares along a single axis; the piece keeps contact with the tiles throughout
     (no lift-off, no arc, shadow stays planted). Landing squares must sit at least one
     clear tile (Chebyshev distance ≥ 2) from every other piece, so the board never clumps. */
  const SLIDE_AXES = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];
  const SPACING = 2;

  function tileInRange(i, j) {
    return i >= PIECE_RANGE.min && i <= PIECE_RANGE.max && j >= PIECE_RANGE.min && j <= PIECE_RANGE.max;
  }

  /** True when (i, j) holds nothing: no piece, no reserved destination or transit tile, no rabbit. */
  function tileOpen(i, j) {
    return tileInRange(i, j) && !occupancy.has(sqKey(i, j));
  }

  /** Every other piece's current square, or its reserved destination while it is gliding. */
  function otherSquares(piece) {
    const list = [];
    for (const q of pieces) if (q !== piece) list.push(q.jump ? q.jump.to : q.square);
    return list;
  }

  function keepsSpacing(sq, others) {
    for (let k = 0; k < others.length; k++) {
      if (Math.max(Math.abs(others[k][0] - sq[0]), Math.abs(others[k][1] - sq[1])) < SPACING) return false;
    }
    return true;
  }

  function buildSlide(piece, ti, tj) {
    const [i0, j0] = piece.square;
    const di = ti - i0,
      dj = tj - j0;
    const squares = Math.max(Math.abs(di), Math.abs(dj));
    const mid = squares > 1 ? [i0 + Math.sign(di), j0 + Math.sign(dj)] : null;
    const [fx, fz] = tileToWorld(i0, j0),
      [tx, tz] = tileToWorld(ti, tj);
    return { ti, tj, mid, fx, fz, tx, tz, dist: Math.hypot(tx - fx, tz - fz), squares, forward: di + dj > 0 };
  }

  function planSlide(piece) {
    const spec = piece.glide;
    const [i0, j0] = piece.square;
    const r0 = Math.hypot(i0 - POOL_TILE.i, j0 - POOL_TILE.j);
    // Temperament: drift toward the lamp when far, ease outward when close, otherwise local steps.
    const modes = r0 > 4.4 ? [['in', 0.86], ['near', 0.14]] : r0 < 1.3 ? [['out', 0.56], ['near', 0.44]] : [['in', 0.4], ['out', 0.24], ['near', 0.36]];
    let roll = Math.random(),
      mode = 'near';
    for (const [m, w] of modes) {
      if (roll < w) {
        mode = m;
        break;
      }
      roll -= w;
    }
    const others = otherSquares(piece);
    const legal = [];
    for (const [ai, aj] of SLIDE_AXES) {
      for (let len = 1; len <= spec.maxDist; len++) {
        const ti = i0 + ai * len,
          tj = j0 + aj * len;
        // Out of range or occupied: this step and every longer step on the axis are blocked.
        if (!tileOpen(ti, tj)) break;
        if (!keepsSpacing([ti, tj], others)) continue;
        legal.push({ ti, tj, len, rt: Math.hypot(ti - POOL_TILE.i, tj - POOL_TILE.j) });
      }
    }
    if (!legal.length) return null;
    const scored = [];
    for (const c of legal) {
      let score;
      if (mode === 'in') {
        if (c.rt > r0 - 0.45) continue;
        score = r0 - c.rt + (c.len === 1 ? 0.3 : 0);
      } else if (mode === 'out') {
        if (c.rt < r0 + 0.45) continue;
        score = c.rt - r0 + (c.len === 1 ? 0.25 : 0);
      } else {
        if (c.rt > 4.8) continue;
        if (c.len === 2 && Math.random() < 0.45) continue;
        score = 1 + (c.rt < 4.0 ? 0.5 : 0);
      }
      scored.push({ ...c, score: score * (0.7 + Math.random() * 0.6) });
    }
    // If the preferred temperament has no legal landing this turn, take any legal glide.
    const pool = scored.length ? scored : legal.map((c) => ({ ...c, score: Math.random() }));
    pool.sort((x, y) => y.score - x.score);
    return buildSlide(piece, pool[0].ti, pool[0].tj);
  }

  /** Skittish sidestep: one square along an axis, away from the rabbit, keeping spacing. */
  function planSidestep(piece, rx, rz) {
    const [i0, j0] = piece.square;
    const [px, pz] = tileToWorld(i0, j0);
    const ax = px - rx,
      az = pz - rz,
      al = Math.hypot(ax, az) || 1;
    const others = otherSquares(piece);
    let best = null;
    for (const [ai, aj] of SLIDE_AXES) {
      const ti = i0 + ai,
        tj = j0 + aj;
      if (!tileOpen(ti, tj) || !keepsSpacing([ti, tj], others)) continue;
      const [tx, tz] = tileToWorld(ti, tj);
      const away = ((tx - px) * ax + (tz - pz) * az) / al;
      if (away < 0.2) continue;
      const score = away + Math.random() * 0.25;
      if (!best || score > best.score) best = { ti, tj, score };
    }
    return best ? buildSlide(piece, best.ti, best.tj) : null;
  }

  const easeQuart = (u) => (u < 0.5 ? 8 * u * u * u * u : 1 - Math.pow(-2 * u + 2, 4) / 2);

  function legOf(fx, fz, tx, tz, dur) {
    const dx = tx - fx,
      dz = tz - fz,
      len = Math.hypot(dx, dz) || 1;
    return { fx, fz, tx, tz, ux: dx / len, uz: dz / len, dur };
  }

  function startSlide(piece, plan, quick = false) {
    // Reserve destination (and the tile crossed on a two-square glide) atomically.
    occupancy.delete(sqKey(piece.square[0], piece.square[1]));
    occupancy.set(sqKey(plan.ti, plan.tj), { type: 'piece', piece });
    if (plan.mid) occupancy.set(sqKey(plan.mid[0], plan.mid[1]), { type: 'piece', piece, transit: true });
    // Heavy, deliberate pace: about 1.9 s for one square and 2.3 s for two, then a settling thud.
    const dur = (quick ? 560 : 1480) + (quick ? 190 : 360) * plan.squares + Math.random() * (quick ? 60 : 140);
    piece.notice = null;
    piece.jump = {
      kind: 'slide',
      legs: [legOf(plan.fx, plan.fz, plan.tx, plan.tz, dur)],
      legIndex: 0,
      t: 0,
      settle: quick ? 220 : 380,
      to: [plan.ti, plan.tj],
      mid: plan.mid,
      lean: quick ? 0.068 : 0.092 + Math.random() * 0.03,
    };
  }

  /* One event every 7–10 s: usually a single piece, occasionally a pair (each landing keeps spacing). */
  const EVENT_GAP_MIN = 7000;
  const EVENT_GAP_MAX = 10000;
  const PAIR_CHANCE = 0.28;
  const nextEventAt = (now) => now + EVENT_GAP_MIN + Math.random() * (EVENT_GAP_MAX - EVENT_GAP_MIN);

  function fireJumpEvent(now) {
    const eligible = pieces.filter((p) => !p.isAnchor && !p.jump && !p.notice && now >= p.nextReadyAt);
    if (!eligible.length) {
      living.nextAt = now + 2000;
      return;
    }
    const weights = eligible.map((p) => (1 / ((p.glide.minGap + p.glide.maxGap) / 2)) * (p.poolLight.value > 0.12 ? 1 : 0.4));
    const total = weights.reduce((a, b) => a + b, 0);
    const pickOne = () => {
      let r = Math.random() * total;
      for (let k = 0; k < eligible.length; k++) {
        r -= weights[k];
        if (r <= 0) return eligible[k];
      }
      return eligible[eligible.length - 1];
    };
    const first = pickOne();
    const pair = eligible.length >= 2 && Math.random() < PAIR_CHANCE;
    let second = null;
    if (pair) {
      let r = Math.random() * Math.max(0.001, total - weights[eligible.indexOf(first)]);
      for (let k = 0; k < eligible.length; k++) {
        if (eligible[k] === first) continue;
        r -= weights[k];
        if (r <= 0) {
          second = eligible[k];
          break;
        }
      }
      if (!second) second = eligible.find((p) => p !== first) || null;
    }
    let fired = false;
    for (const piece of [first, second].filter(Boolean)) {
      const plan = planSlide(piece);
      if (plan) {
        startSlide(piece, plan);
        fired = true;
      }
      piece.nextReadyAt = now + piece.glide.minGap + Math.random() * (piece.glide.maxGap - piece.glide.minGap) + (plan ? 0 : 3000);
    }
    living.nextAt = fired ? nextEventAt(now) : now + 2000;
  }

  /* ---- homecoming: within a set time every piece is back on its starting square ---- */
  const HOME_CYCLE = 30000;

  function homeLegs(piece) {
    const [i0, j0] = piece.square,
      [hi, hj] = piece.home;
    const legs = [];
    let ci = i0,
      cj = j0;
    if (ci !== hi) {
      const [fx, fz] = tileToWorld(ci, cj),
        [tx, tz] = tileToWorld(hi, cj);
      legs.push(legOf(fx, fz, tx, tz, Math.min(2600, 1480 + 360 * Math.abs(hi - ci)) + Math.random() * 140));
      ci = hi;
    }
    if (cj !== hj) {
      const [fx, fz] = tileToWorld(ci, cj),
        [tx, tz] = tileToWorld(ci, hj);
      legs.push(legOf(fx, fz, tx, tz, Math.min(2600, 1480 + 360 * Math.abs(hj - cj)) + Math.random() * 140));
    }
    return legs;
  }

  /** Call the set back home: every displaced piece glides to its starting square along the board
      axes (i-leg first, then j-leg), heavy and slow, while pieces already home stay put. Returns
      false — to retry next frame — while a glide is in flight or the rabbit stands on a home tile. */
  function startHomecoming(now) {
    const displaced = pieces.filter((p) => p.square[0] !== p.home[0] || p.square[1] !== p.home[1]);
    if (!displaced.length) {
      living.nextHomeAt = now + HOME_CYCLE;
      return true;
    }
    if (pieces.some((p) => p.jump)) return false;
    const r = rabbit.hop && rabbit.hop.kind === 'move' ? rabbit.hop.to : rabbit.square;
    if (displaced.some((p) => p.home[0] === r[0] && p.home[1] === r[1])) return false;
    for (const p of pieces) occupancy.delete(sqKey(p.square[0], p.square[1]));
    for (const p of pieces) {
      occupancy.set(sqKey(p.home[0], p.home[1]), { type: 'piece', piece: p });
      if (p.notice) {
        p.notice = null;
        resetPose(p.pose);
      }
    }
    for (const p of displaced) {
      p.jump = { kind: 'home', legs: homeLegs(p), legIndex: 0, t: 0, settle: 360, to: [p.home[0], p.home[1]], mid: null, lean: 0.098 };
    }
    living.homecoming = true;
    return true;
  }

  /* A glide is a heavy, grounded traverse: ease-in-out-quart motion along one axis, a slight
     pull-back before heaving forward, a counter-lean while braking, and a small settling thud
     on arrival. Nothing lifts off the board (h stays 0); a homecoming run chains one leg per axis. */
  const GLIDE_PULL = (u) =>
    u < 0.16
      ? -0.4 * Math.sin((Math.PI * u) / 0.16)
      : u < 0.84
        ? Math.sin((Math.PI * (u - 0.16)) / 0.68)
        : -0.45 * Math.sin((Math.PI * (u - 0.84)) / 0.16);

  function advanceJump(piece, dt) {
    const j = piece.jump,
      p = piece.pose;
    j.t += dt;
    let leg = j.legs[j.legIndex];
    while (j.t >= leg.dur && j.legIndex < j.legs.length - 1) {
      j.t -= leg.dur;
      j.legIndex++;
      leg = j.legs[j.legIndex];
    }
    let ox = 0,
      oz = 0;
    for (let k = 0; k < j.legIndex; k++) {
      ox += j.legs[k].tx - j.legs[k].fx;
      oz += j.legs[k].tz - j.legs[k].fz;
    }
    p.ux = leg.ux;
    p.uz = leg.uz;
    p.h = 0;
    if (j.t < leg.dur) {
      const u = j.t / leg.dur;
      const f = easeQuart(u);
      p.ox = ox + (leg.tx - leg.fx) * f;
      p.oz = oz + (leg.tz - leg.fz) * f;
      p.sx = 1;
      p.sy = 1;
      p.lean = j.lean * GLIDE_PULL(u);
    } else {
      const k = Math.min(1, (j.t - leg.dur) / j.settle);
      p.ox = ox + (leg.tx - leg.fx);
      p.oz = oz + (leg.tz - leg.fz);
      const osc = Math.exp(-4.4 * k) * Math.sin(k * Math.PI * 2.6);
      p.sy = 1 - 0.03 * osc;
      p.sx = 1 + 0.015 * osc;
      p.lean = -j.lean * 0.35 * Math.exp(-4.4 * k) * Math.sin(k * Math.PI * 2.2);
      if (j.t >= leg.dur + j.settle) {
        if (j.mid) releaseTransit(j);
        piece.square = j.to;
        piece.jump = null;
        resetPose(p);
      }
    }
  }

  function advanceNotice(piece, dt) {
    const n = piece.notice,
      p = piece.pose;
    n.t += dt;
    if (n.t >= n.dur) {
      piece.notice = null;
      resetPose(p);
      return;
    }
    const env = Math.sin((Math.PI * n.t) / n.dur);
    p.lean = n.angle * env;
    p.ux = n.ux;
    p.uz = n.uz;
  }

  /* ---- rabbit controller (own state, own clock; never touches piece glide state) ---- */
  function rabbitInput(di, dj) {
    if (state !== 'idle' || grip || transition || dialog.open || isCompactNow() || !living.enabled) return;
    if (rabbit.hop) {
      rabbit.queue = [di, dj]; // single-slot buffer: latest press wins, fired on landing
      return;
    }
    startRabbitHop(di, dj);
  }

  const makeBumpHop = (ux, uz, lunge) => ({
    kind: 'bump',
    t: 0,
    antic: 40,
    air: 150,
    land: 110,
    peak: 0.14,
    fx: rabbit.x,
    fz: rabbit.z,
    ux,
    uz,
    lunge,
  });

  function startRabbitHop(di, dj) {
    const [i0, j0] = rabbit.square,
      ti = i0 + di,
      tj = j0 + dj;
    const [tx, tz] = tileToWorld(ti, tj);
    const ddx = tx - rabbit.x,
      ddz = tz - rabbit.z,
      len = Math.hypot(ddx, ddz) || 1;
    const ux = ddx / len,
      uz = ddz / len;
    if (ux > 0.01) rabbit.facing = 1;
    else if (ux < -0.01) rabbit.facing = -1;
    const inside = ti >= RABBIT_RANGE.min && ti <= RABBIT_RANGE.max && tj >= RABBIT_RANGE.min && tj <= RABBIT_RANGE.max;
    if (!inside) {
      rabbit.hop = makeBumpHop(ux, uz, 0.15);
      requestDraw();
      return;
    }
    const occ = occupancy.get(sqKey(ti, tj));
    if (occ) {
      if (occ.type === 'piece' && !occ.piece.jump && occ.piece.available) {
        // Hop up to the piece and knock it over, exactly like a click does.
        rabbit.hop = { kind: 'knock', t: 0, antic: 48, air: 190, land: 105, peak: 0.3, fx: rabbit.x, fz: rabbit.z, ux, uz, lunge: 0.44, knock: occ.piece, to: [ti, tj] };
      } else {
        rabbit.hop = makeBumpHop(ux, uz, 0.14); // reserved by a gliding piece
      }
      requestDraw();
      return;
    }
    if (reducedMotion.matches) {
      occupancy.delete(sqKey(i0, j0));
      occupancy.set(sqKey(ti, tj), { type: 'rabbit' });
      rabbit.square = [ti, tj];
      rabbit.x = tx;
      rabbit.z = tz;
      afterRabbitLanded();
      requestDraw();
      return;
    }
    // reserve destination while airborne
    occupancy.delete(sqKey(i0, j0));
    occupancy.set(sqKey(ti, tj), { type: 'rabbit' });
    rabbit.hop = { kind: 'move', t: 0, antic: 46, air: 200, land: 118, peak: 0.42, fx: rabbit.x, fz: rabbit.z, tx, tz, ux, uz, lunge: 1, to: [ti, tj] };
    requestDraw();
  }

  function afterRabbitLanded() {
    if (living.homecoming) return; // keep the homecoming wave tidy: no reactions mid-return
    const now = performance.now();
    const [ri, rj] = rabbit.square;
    const [rx, rz] = tileToWorld(ri, rj);
    for (const piece of pieces) {
      if (piece.isAnchor || piece.jump || piece.notice) continue;
      const [pi, pj] = piece.square;
      if (Math.max(Math.abs(pi - ri), Math.abs(pj - rj)) > 1) continue;
      if (now < piece.noticeReadyAt) continue;
      const roll = Math.random();
      const spec = piece.glide;
      if (roll < spec.skittish) {
        // a skittish piece slips one square away from the rabbit along an axis, never toward it
        const planned = planSidestep(piece, rx, rz);
        if (planned) {
          startSlide(piece, planned, true);
          piece.noticeReadyAt = now + 1500 + Math.random() * 700;
          continue;
        }
      }
      if (roll < spec.skittish + spec.notice) {
        const [px, pz] = tileToWorld(pi, pj);
        const ax = rx - px,
          az = rz - pz,
          al = Math.hypot(ax, az) || 1;
        piece.notice = {
          t: 0,
          dur: 440 + Math.random() * 200,
          angle: 0.05 + Math.random() * 0.035,
          ux: ax / al,
          uz: az / al,
        };
        resetPose(piece.pose);
        piece.noticeReadyAt = now + 1300 + Math.random() * 600;
      }
    }
  }

  function advanceRabbit(dt) {
    const h = rabbit.hop;
    if (!h) return false;
    h.t += dt;
    const end = (h.antic || 0) + (h.air || 0) + (h.land || 0);
    if (h.t < end) return true;
    rabbit.hop = null;
    const { kind, to } = h;
    if (kind === 'move') {
      rabbit.square = to;
      rabbit.x = h.tx;
      rabbit.z = h.tz;
      afterRabbitLanded();
    } else if (kind === 'knock') {
      const piece = h.knock;
      if (piece && state === 'idle' && !transition && !piece.jump && piece.available) {
        side = rabbit.x < piece.x ? 1 : -1;
        directionX = side;
        directionZ = 0;
        togglePiece(piece);
      }
    }
    if (rabbit.queue) {
      const q = rabbit.queue;
      rabbit.queue = null;
      if (state === 'idle' && !transition && !grip) startRabbitHop(q[0], q[1]);
    }
    return true;
  }

  /** Advances both living systems. Returns true when anything visibly moved this frame. */
  function stepLiving(now, dt) {
    if (!living.enabled || reducedMotion.matches || isCompactNow()) return false;
    let moved = false;
    for (const piece of pieces) {
      if (piece.jump) {
        advanceJump(piece, dt);
        moved = true;
      } else if (piece.notice) {
        advanceNotice(piece, dt);
        moved = true;
      }
    }
    if (advanceRabbit(dt)) moved = true;
    if (state === 'idle' && !grip) {
      if (living.homecoming) {
        if (!pieces.some((p) => p.jump && p.jump.kind === 'home')) {
          living.homecoming = false;
          living.nextHomeAt = now + HOME_CYCLE;
          living.nextAt = nextEventAt(now);
          for (const p of pieces) p.nextReadyAt = now + 4000 + Math.random() * 5000;
        }
      } else if (now >= living.nextHomeAt) {
        if (startHomecoming(now)) moved = true;
        // If the rabbit keeps a home tile blocked, keep wandering after a short wait.
        else if (now - living.nextHomeAt > 6000 && now >= living.nextAt) fireJumpEvent(now);
      } else if (now >= living.nextAt) {
        fireJumpEvent(now);
        moved = true;
      }
    }
    return moved;
  }

  function initLiving() {
    const now = performance.now();
    // First glide shortly after the scene settles; every event after that keeps the 7–10 s rhythm,
    // and every HOME_CYCLE the whole set glides back to its starting squares.
    living.nextAt = now + 4200 + Math.random() * 1800;
    living.nextHomeAt = now + HOME_CYCLE;
    living.homecoming = false;
    for (const p of pieces) {
      p.nextReadyAt = now + 3000 + Math.random() * 1500;
      p.noticeReadyAt = now + 400;
    }
  }

  let activePiece = pieces[0],
    hoveredPiece = null;

  /** Project the current mesh transform into CSS pixels for labels and grab targets. */
  function projectTarget(piece) {
    const { mesh, modelHeight, button } = piece;
    const world = new THREE.Vector3();
    const project = (x, y, z) => {
      world.set(x, y, z).applyMatrix4(mesh.matrixWorld).project(camera);
      return [((1 + world.x) * width) / 2, ((1 - world.y) * height) / 2];
    };
    const [x0, y0] = project(0, 0.05, 0),
      [x1, y1] = project(0, modelHeight, 0);
    const [edgeX, edgeY] = project(0.48, 0.05, 0.48);
    const radius = Math.max(22, Math.abs(edgeX - x0));
    const padY = Math.max(6, Math.abs(edgeY - y0));
    let left = Math.min(x0, x1) - radius;
    const right = Math.max(x0, x1) + radius;
    let topY = Math.min(project(-0.46, 0.05, 0)[1] - 4, y0 - padY, y1 - padY * 0.45);
    let bottom = Math.max(y1, y0) + padY + (piece.kind === 'Knight' && state === 'open' ? radius * 0.29 : 0);
    if (state === 'idle' && piece.kind === 'Knight') left -= radius * 0.24;
    if (state === 'idle' && height < 550) {
      topY -= 1;
      bottom += 1;
    }
    button.style.left = left + 'px';
    button.style.top = topY + 'px';
    button.style.width = right - left + 'px';
    button.style.height = bottom - topY + 'px';
    const label = piece.label;
    if (state === 'idle') {
      const slack = label.offsetWidth / 2 + 5,
        cx = (left + right) / 2;
      label.style.marginLeft = Math.max(slack, Math.min(width - slack, cx)) - cx + 'px';
      const room = button.classList.contains('low') ? height - bottom : topY;
      const fade = ease((room - label.offsetHeight * 0.72) / 22) * ease((piece.poolLight.value - 0.14) / 0.66);
      label.style.transition = 'none';
      label.style.opacity = String(fade);
      piece.available =
        piece.poolLight.value > 0.13 && bottom > 12 && topY < height - 12 && right > 8 && left < width - 8;
      button.hidden = !piece.available;
    } else {
      label.style.marginLeft = '0px';
      label.style.transition = '';
      label.style.opacity = state === 'open' ? '1' : '0';
    }
  }

  /* ======================= simulation state ======================= */
  /*
   * Idle and open are stable. A pointer owns grip until release or cancellation.
   * Falling and restoring lock selection until the timeline reaches an endpoint.
   * Piece tilt and panel progress stay separate during direct manipulation.
   */
  let state = 'idle',
    panelProgress = 0,
    hover = 0,
    hoverTarget = 0;
  let transitionStart = 0,
    lastFrameTime = 0;
  let grip = null,
    transition = null,
    restTilt = 0,
    side = -1,
    directionX = -1,
    directionZ = 0;
  // Both wrap boundaries lie beyond the light pool, including the outer rows.
  const travel = { position: 0, target: 0 };
  const freezeTravel = () => {
    travel.target = travel.position;
  };
  const wrapRows = (u) => u - PASSAGE_ROWS * Math.floor(u / PASSAGE_ROWS + 0.5);
  const tiltAxis = new THREE.Vector3();
  const poseAxis = new THREE.Vector3();
  const rabbitAxis = new THREE.Vector3();
  const quatTmp = new THREE.Quaternion();
  const UP_AXIS = new THREE.Vector3(0, 1, 0);

  /** Places the rabbit rig, fades it with the light pool, and feeds contact spots to the floor. */
  function updateLivingVisuals(compact, run, dx, dz, others) {
    const spotArr = uniforms.spots.value;
    if (compact) {
      for (let k = 0; k < 8; k++) {
        const [ci, cj] = gridToTile(LAYOUT[k].grid);
        const [sx0, sz0] = tileToWorld(ci, cj);
        spotArr[k].set(sx0, sz0, 1, 1);
      }
      spotArr[8].set(0, 0, 0, 1);
      rabbitRig.visible = false;
      return;
    }
    for (let k = 0; k < 8; k++) {
      const piece = pieces[k];
      const chosen = piece === activePiece;
      const pose = chosen ? null : piece.pose;
      const bx = piece.x + (pose ? pose.ox : 0);
      const bz = piece.z - run + (pose ? pose.oz : 0);
      const bright = chosen ? 1 : others;
      if (bright <= 0.001) {
        spotArr[k].set(0, 0, 0, 1);
        continue;
      }
      const h = pose ? pose.h : 0;
      const attack = Math.max(0.05, 1 - h * 1.15) * bright;
      spotArr[k].set(bx, bz, attack, 1 + h * 0.6);
    }
    // rabbit pose (own clock, sampled here only for rendering)
    const h = rabbit.hop;
    let rx = rabbit.x - dx;
    let rz = rabbit.z + run - dz;
    let ry = 0,
      rsx = 1,
      rsy = 1,
      rlean = 0,
      ox = 0,
      oz = 0;
    if (h) {
      const t = h.t,
        airEnd = (h.antic || 0) + (h.air || 0);
      if (t < airEnd) {
        if (t < h.antic) {
          const u = h.antic ? t / h.antic : 1;
          rsy = 1 - 0.135 * u;
          rsx = 1 + 0.07 * u;
          rlean = -0.05 * u;
        } else {
          const u = (t - h.antic) / h.air;
          const sn2 = Math.sin(Math.PI * u);
          rsy = 1 + 0.1 * sn2 * (1 - 0.3 * u);
          rsx = 1 - 0.05 * sn2 * (1 - 0.3 * u);
          rlean = 0.13 * sn2 * (h.kind === 'move' ? 1 : 0.55);
          ry = 4 * h.peak * u * (1 - u);
          if (h.kind === 'move') {
            ox = (h.tx - h.fx) * u;
            oz = (h.tz - h.fz) * u;
          } else {
            const lunge = Math.sin(Math.PI * u) * (h.lunge || 0.2);
            ox = h.ux * lunge;
            oz = h.uz * lunge;
          }
        }
      } else {
        const k = Math.min(1, (t - airEnd) / Math.max(1, h.land));
        const osc = Math.exp(-4.4 * k) * Math.cos(k * Math.PI * 2.5);
        rsy = 1 - 0.115 * osc;
        rsx = 1 + 0.055 * osc;
        if (h.kind === 'move') {
          ox = h.tx - h.fx;
          oz = h.tz - h.fz;
        }
      }
    }
    rx += ox;
    rz += oz;
    // light pool & panel fade (same falloff as the pieces)
    const worldZ = rabbit.z + run + oz;
    const radius = Math.max(Math.hypot((rabbit.x + ox - 0.22) * 0.89, worldZ + 0.68), 3.52 - (worldZ + 2.84) * 0.675);
    const poolFade = 1 - ease((radius - 3.52) / 2.18);
    rabbitLight.value = poolFade * others;
    rabbitRig.visible = living.enabled && rabbitReady && rabbitLight.value > 0;
    rabbitMesh.scale.set(RABBIT_W * rabbit.facing * rsx, RABBIT_H * rsy, 1);
    rabbitRig.position.set(rx, ry, rz);
    // face the camera, then lean along the hop direction
    rabbitRig.quaternion.setFromAxisAngle(UP_AXIS, Math.atan2(camera.position.x - rx, camera.position.z - rz));
    if (rlean) {
      rabbitAxis.set(h ? h.uz : 0, 0, h ? -h.ux : 0);
      quatTmp.setFromAxisAngle(rabbitAxis, rlean);
      rabbitRig.quaternion.premultiply(quatTmp);
    }
    // rabbit contact spot
    const rAttack = Math.max(0.04, 1 - ry / 0.62) * 0.9;
    spotArr[8].set(rabbit.x + ox, rabbit.z + oz, rAttack, 0.62 * (1 + ry * 1.4));
  }

  /** The fall reaches the board at 81% of the timeline. The remaining time settles the piece. */
  function sampleTilt() {
    if (grip) return grip.tilt;
    if (!transition) return restTilt;
    const { r0, goal, small } = transition;
    const t = transition.t;
    const settle = clamp((t - 0.81) / 0.19);
    const q = clamp(t / 0.81);
    const carry = Math.max(0.16, transition.kick);
    const fall = small ? ease(t) : goal ? carry * q + (1 - carry) * q * q : 1 - (1 - q) * (1 - q);
    return (
      mix(r0, goal, fall) -
      (goal && !small ? 0.018 * Math.sin(Math.PI * settle) * Math.exp(-2 * settle) : 0)
    );
  }

  // Tilt drives the mesh. Panel progress stages the framing, shadow blend and text reveal.
  function drawScene() {
    const pan = ease((panelProgress - 0.08) / 0.84);
    const shadowFade = ease((panelProgress - 0.26) / 0.49);
    const roll = clamp(sampleTilt());
    const isScrubbing = grip && grip.moved;
    const angle = roll * (side === 1 && activePiece.kind === 'Knight' ? 1.63 : activePiece.endAngle);
    const sn = Math.sin(angle),
      cs = Math.cos(angle);
    const cameraTravel = ease((panelProgress - 0.06) / 0.79),
      others =
        (1 - ease(panelProgress / 0.37)) *
        (isScrubbing
          ? 1 - 0.68 * roll
          : transition
            ? 1 - 0.68 * roll * (1 - ease(transition.t * 4))
            : 1);
    const azimuth = transition
      ? transition.small
        ? transition.azimuth
        : mix(transition.azimuth, (side * Math.PI) / 2, ease(transition.t * 1.27))
      : Math.atan2(directionX, directionZ);
    const vx = Math.sin(azimuth),
      vz = Math.cos(azimuth);
    tiltAxis.set(vz, 0, -vx).normalize();
    const compact = isCompactNow();
    compactNow = compact;
    const run = travel.position * ROW_PITCH;
    for (const piece of pieces) {
      let baseX, baseZ;
      if (compact) {
        const [gridX, gridZ] = piece.compact;
        baseX = gridX * Math.SQRT1_2;
        baseZ = gridZ * Math.SQRT1_2;
      } else {
        [baseX, baseZ] = tileToWorld(piece.square[0], piece.square[1]);
      }
      piece.x = baseX;
      piece.z = baseZ + run;
      // Ease in through the dim rear edge before the base reaches the bright tiles.
      const radius = Math.max(
        Math.hypot((piece.x - 0.22) * 0.89, piece.z + 0.68),
        3.52 - (piece.z + 2.84) * 0.675
      );
      piece.poolLight.value = mix(1 - ease((radius - 3.52) / 2.18), 1, piece === activePiece ? pan : 0);
    }
    const dx = activePiece.x * cameraTravel,
      dz = activePiece.z * cameraTravel;
    uniforms.compact.value = compact ? 1 : 0;
    uniforms.shift.value.set(dx, dz - run);
    for (const piece of pieces) {
      const chosen = piece === activePiece,
        mesh = piece.mesh;
      mesh.visible = (chosen || others > 0) && piece.poolLight.value > 0;
      if (!mesh.visible) {
        if (state === 'idle') {
          piece.available = false;
          piece.button.hidden = true;
        }
        continue;
      }
      const zoom = chosen ? mix(piece.scale, 1, pan) : piece.scale;
      const pose = !chosen && !compact ? piece.pose : null;
      const poseSy = pose ? pose.sy : 1,
        poseSx = pose ? pose.sx : 1;
      mesh.scale.set(zoom * poseSx, zoom * poseSy, zoom * poseSx);
      const f = (angle * TILT_SAMPLES) / MAX_TILT,
        k = Math.floor(f);
      let support = chosen ? mix(piece.support[k], piece.support[k + 1], f - k) : 0;
      if (chosen && angle > 0 && (vx > -0.995 || Math.abs(vz) > 0.035)) {
        if (angle < 1.24) support = 0.478 * sn - 0.042 * (1 - cs);
        else {
          support = 0;
          for (let j = 0; j < piece.cloud.length; j += 3) {
            const a = piece.cloud;
            support = Math.max(support, (a[j] * vx + a[j + 2] * vz) * sn - a[j + 1] * cs);
          }
        }
      }
      const tip = chosen ? (0.47 * (1 - cs) + 0.046 * sn) * zoom : 0;
      mesh.position.set(
        piece.x - dx + vx * tip + (pose ? pose.ox : 0),
        support * zoom + 0.002 + (pose ? pose.h : 0),
        piece.z - dz + vz * tip + (pose ? pose.oz : 0)
      );
      if (chosen) mesh.quaternion.setFromAxisAngle(tiltAxis, angle);
      else if (pose && pose.lean) mesh.quaternion.setFromAxisAngle(poseAxis.set(pose.uz, 0, -pose.ux), pose.lean);
      else mesh.quaternion.identity();
      mesh.updateMatrixWorld();
      const brightness = chosen ? 1 : others;
      const localHover = hoveredPiece === piece ? hover : 0;
      piece.materials.forEach((m, src) => {
        m.color.copy(src.color).multiplyScalar(brightness);
        m.roughness = mix(1, src.roughness, brightness);
        m.metalness = src.metalness * brightness;
        m.emissive.setScalar(
          brightness *
            (src === inlay
              ? 0.001
              : src === edge
                ? 0.014 + 0.13 * localHover + 0.07 * shadowFade
                : 0.022 + 0.22 * localHover + 0.14 * shadowFade)
        );
      });
    }
    uniforms.orient.value = side;
    uniforms.base.value = activePiece.mesh.position.x;
    uniforms.lean.value = sn;
    uniforms.progress.value = shadowFade;
    uniforms.lightLevel.value = hover;
    keyLight.intensity = 115 + hover * 20 + pan * 6;
    rimLight.intensity = 2.15 + pan * 0.57;
    updateCamera(pan, compact);
    updateLivingVisuals(compact, run, dx, dz, others);

    renderPasses();
    for (const piece of pieces) {
      if (!piece.mesh.visible) continue;
      if (state === 'idle') piece.button.hidden = false;
      if (!piece.button.hidden) projectTarget(piece);
    }
    panel.style.opacity = String(ease((panelProgress - 0.67) / 0.33) * ease(roll / 0.93));
    panel.style.translate = reducedMotion.matches ? 'none' : (1 - ease((panelProgress - 0.65) / 0.35)) * 18 + 'px 0';
  }

  // Scrolling changes world positions only. The panel transition owns the camera.
  function updateCamera(pan, compact) {
    const aspect = width / height;
    const startHeight = Math.max(compact ? 8.65 : 6.32, (compact ? 5.04 : 7.48) / aspect);
    const endHeight = portrait ? Math.max(6.8, 3.95 / aspect) : Math.max(4.65, 7.4 / aspect);
    const viewHeight = mix(startHeight, endHeight, pan);
    const distance = viewHeight / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const elevation = mix(compact ? 0.744 : 0.515, 0.245, pan);
    const aimX = mix(0, side * (0.46 + activePiece.modelHeight * 0.49) + (portrait ? 0 : 0.235 * aspect * endHeight), pan);
    const aimY = mix(0.62, 0.36, pan);
    camera.position.set(aimX, aimY + Math.sin(elevation) * distance, Math.cos(elevation) * distance);
    camera.lookAt(aimX, aimY, 0);
    camera.aspect = aspect;
    camera.setViewOffset(width, height, 0, portrait ? mix(-0.043, 0.218, pan) * height : 0, width, height);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  function renderPasses() {
    renderer.setRenderTarget(sceneRenderTarget);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(printScene, printCamera);
  }

  function resizeViewport() {
    width = root.clientWidth;
    height = root.clientHeight;
    if (!width || !height) return;
    portrait = width / height < 0.9;
    compactNow = isCompactNow();
    // Bound the internal render area while keeping the overlay at CSS resolution.
    const step = Math.max(1, Math.min(width, height) / 495, Math.sqrt((width * height) / 680000));
    renderer.setSize(Math.round((width / step) * quality), Math.round((height / step) * quality), false);
    sceneRenderTarget.setSize(canvas.width, canvas.height);
    drawScene();
  }

  let forceNextDraw = false;
  const livingAlive = () => living.enabled && !document.hidden && !reducedMotion.matches && !isCompactNow();
  // Coalesce pointer, scroll, transition and living-board updates into one pending animation frame.
  function requestDraw(force = true) {
    if (force) forceNextDraw = true;
    if (!frameId) frameId = requestAnimationFrame(updateFrame);
  }

  function finishTransition(open) {
    forceNextDraw = true;
    panelProgress = restTilt = open ? 1 : 0;
    if (!open) {
      side = -1;
      panel.querySelectorAll('video').forEach((v) => v.pause());
      panel.querySelector('.words').replaceChildren();
    }
    directionX = side;
    directionZ = 0;
    transition = null;
    state = open ? 'open' : 'idle';
    boardFooter.hidden = open;
    root.dataset.mode = open ? 'about' : 'board';
    activeButton.setAttribute('aria-expanded', String(open));
    activeButton.setAttribute(
      'aria-label',
      open ? 'Lift fallen ' + activePiece.kind + ' to close ' + activePiece.name : activePiece.kind + ' — ' + activePiece.name
    );
    activeButton.firstElementChild.classList.toggle('closed-tag', open);
    panel.hidden = !open;
    panel.inert = !open;
    activeButton.removeAttribute('aria-disabled');
    delete activeButton.dataset.transition;
    if (open) {
      const slugName = slug(activePiece.name);
      history.replaceState(null, '', '#/' + slugName);
      requestAnimationFrame(() => {
        if (state === 'open' && root.isConnected) {
          panel.tabIndex = -1;
          panel.focus({ preventScroll: true });
        }
      });
    } else {
      history.replaceState(null, '', location.pathname + location.search);
      buttons.forEach((b) => (b.hidden = false));
      delete root.dataset.current;
      activeButton.focus({ preventScroll: true });
    }
  }

  let slowFrames = 0;
  // Lower internal resolution after six slow transition frames. Restore it at rest.
  function updateFrame(now) {
    frameId = 0;
    const dt = Math.max(1, Math.min(now - lastFrameTime, 75));
    lastFrameTime = now;
    if (transition) {
      const t = reducedMotion.matches ? 1 : clamp((now - transitionStart) / transition.ms);
      transition.t = t;
      panelProgress = mix(transition.env, transition.goal, ease(t));
      if (t === 1) {
        finishTransition(!!transition.goal);
        slowFrames = 0;
        if (quality < 1) {
          quality = 1;
          resizeViewport();
        }
      } else if (dt > 38 && ++slowFrames === 6 && quality > 0.76) {
        quality = 0.75;
        resizeViewport();
      }
    }
    if (grip?.moved) {
      applyGrip(dt);
      if ((grip.up ? 1 - grip.tilt : grip.tilt) > 0.74) releaseGrip(false);
    }
    const travelled = updateTravel(dt);
    hover = mix(hover, hoverTarget, reducedMotion.matches ? 1 : 1 - Math.exp(-dt / 75));
    if (Math.abs(hover - hoverTarget) < 0.006) hover = hoverTarget;
    const livingMoved = stepLiving(now, dt);
    const coreActive =
      transition ||
      hover !== hoverTarget ||
      travelled ||
      (grip?.moved && (grip.goal !== grip.tilt || grip.aim !== grip.azimuth));
    if (coreActive || livingMoved || forceNextDraw) drawScene();
    forceNextDraw = false;
    if (!grip) syncCursor();
    if (coreActive || livingAlive()) {
      if (!frameId) frameId = requestAnimationFrame(updateFrame);
    }
  }

  let activeButton = buttons[0];
  function selectPiece(piece) {
    freezeTravel();
    snapPiece(piece);
    activePiece = piece;
    activeButton = piece.button;
    boardFooter.hidden = true;
    const article = textView.querySelectorAll(':scope > details')[piece.index];
    panel.querySelector('h2').textContent = piece.name;
    panel.querySelector('.words').replaceChildren(...Array.from(article.lastElementChild.childNodes, (n) => n.cloneNode(true)));
    root.dataset.current = piece.name;
    for (const q of pieces) if (q !== activePiece) q.button.hidden = true;
    panel.hidden = false;
    panel.inert = true;
    panel.scrollTop = 0;
    panel.style.opacity = '0';
    root.dataset.mode = 'about';
  }

  /** Continue from the current tilt. Short transitions return an incomplete grip to its origin. */
  function startTransition(goal, from, speed = 0, short = false) {
    const value = goal ? 1 : 0;
    state = goal ? 'falling' : 'restoring';
    activeButton.setAttribute('aria-disabled', 'true');
    activeButton.dataset.transition = state;
    panel.inert = true;
    hoverTarget = 0;
    delete root.dataset.hover;
    if (!goal) activeButton.focus({ preventScroll: true });
    const ms = short
      ? Math.min(405, 165 + Math.abs(value - from) * 470)
      : Math.max(
          535,
          TRANSITION_MS * (0.62 + 0.38 * Math.abs(value - from)) - Math.min(143, Math.abs(speed) * 37)
        );
    transition = {
      t: 0,
      r0: from,
      kick: Math.min(0.93, Math.abs(speed) * 0.23),
      goal: value,
      ms,
      small: short,
      env: panelProgress,
      azimuth: Math.atan2(directionX, directionZ),
    };
    transitionStart = lastFrameTime = performance.now();
    requestDraw();
  }

  function togglePiece(piece) {
    if (grip || transition || scrollGesture || dialog.open) return;
    if (state === 'idle' && piece.available) {
      selectPiece(piece);
      startTransition(true, 0);
    } else if (state === 'open' && piece === activePiece) startTransition(false, 1);
  }

  function openByIndex(index) {
    const piece = pieces[index];
    if (!piece || transition || grip) return;
    freezeTravel();
    selectPiece(piece);
    startTransition(true, 0);
  }

  listen(window, 'keydown', () => {
    root.dataset.input = 'keyboard';
  });

  /* ======================= picking & cursor ======================= */
  const raycaster = new THREE.Raycaster();
  function pickPiece(event) {
    const bounds = canvas.getBoundingClientRect();
    raycaster.setFromCamera(
      { x: (2 * (event.clientX - bounds.left)) / bounds.width - 1, y: 1 - (2 * (event.clientY - bounds.top)) / bounds.height },
      camera
    );
    const candidates = state === 'idle' ? pieces.filter((k) => k.available && k.mesh.visible) : [activePiece];
    const hit = raycaster.intersectObjects(candidates.map((k) => k.mesh), true)[0];
    return hit && candidates.find((k) => hit.object.parent === k.mesh);
  }

  const palm = document.createElement('span');
  palm.setAttribute('aria-hidden', 'true');
  palm.dataset.palm = '';
  const handIcon = (body) =>
    '<svg viewBox="0 0 28 30" fill="#eef9ef" stroke="#081510" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" xmlns="http://www.w3.org/2000/svg">' +
    body +
    '</svg>';
  palm.innerHTML =
    handIcon(
      '<path d="M7.6 26.2v-3.6l-2.5-3.7-2.2-4.5c-.8-1.7 1-3.1 2.3-1.7l1.9 2.2-.9-5.6c-.2-1.3.4-2.4 1.5-2.5 1-.1 1.7.6 1.9 1.8l.6 3.7.1-5.2c0-1.4.8-2.3 1.8-2.3s1.8.9 1.8 2.2l.2 5 .5-4.6c.1-1.3 1-2.1 2-2s1.7.9 1.6 2.2l-.5 4.9 1.1-2.8c.4-1.1 1.5-1.6 2.4-1.2.9.4 1.2 1.3.9 2.4l-1.4 4.5c-.6 2.5.3 4.8-1.5 7.3l-.8 2.7z"/>'
    ) +
    handIcon(
      '<path d="M7.4 26.3v-3.8c0-1.5.6-2.6 1.7-3.6l1.1-1c.9-.8 2.1-1 3-.4 1 .6 1.6 1.7 1.4 2.9l-.2 1.2c1.9.1 3.4 1.5 3.4 3.5l.3 2.4c.1 1-.6 1.9-1.6 2l-6.3.7c-1.4.1-2.8-1.2-2.8-2.6z"/><path d="M10.2 19.3l1.6 1.6m2.5-2.1l1.5 1.5" fill="none" stroke-width="1.2"/>'
    );
  root.append(palm);
  sceneEvents.signal.addEventListener(
    'abort',
    () => {
      palm.remove();
      delete root.dataset.grip;
      delete root.dataset.hover;
    },
    { once: true }
  );

  let pointerPosition = null,
    scrollGesture = null;
  function syncCursor() {
    const seen = pointerPosition && !transition && !dialog.open && root.isConnected;
    const over = seen && document.elementFromPoint(pointerPosition[0], pointerPosition[1])?.closest('#checkmate .target');
    if (seen && (grip || over)) root.dataset.hover = '';
    else delete root.dataset.hover;
  }
  function trackPointer(event) {
    if (event.pointerType !== 'mouse') {
      pointerPosition = null;
      syncCursor();
      return;
    }
    pointerPosition = [event.clientX, event.clientY];
    palm.style.transform = 'translate3d(' + (pointerPosition[0] - 13) + 'px,' + (pointerPosition[1] - 14) + 'px,0)';
    syncCursor();
  }
  listen(root, 'pointerover', trackPointer);
  listen(root, 'pointermove', trackPointer);
  listen(root, 'pointerleave', () => {
    if (!grip) {
      pointerPosition = null;
      syncCursor();
    }
  });
  listen(root, 'pointerdown', trackPointer);

  /* ======================= grip (direct manipulation) ======================= */
  /** Pointer capture keeps the same piece selected through the entire push or lift. */
  function beginGrip(event) {
    if (grip || transition || scrollGesture || dialog.open || !event.isPrimary || event.button !== 0 || !['idle', 'open'].includes(state)) return;
    const button = event.target.closest('button.target');
    if (!button && event.target !== canvas) return;
    const under = pieces.find((b) => b.button === button);
    const piece = event.target.closest('.tag') ? under : pickPiece(event) || under;
    if (!piece || (state === 'open' ? piece !== activePiece : !piece.available)) return;
    freezeTravel();
    event.preventDefault();
    root.dataset.input = 'pointer';
    const up = state === 'open',
      box = piece.button.getBoundingClientRect();
    const run = up ? box.width * 0.53 : box.height * 0.77;
    const available = up ? event.clientY - 6 : height - event.clientY - 6;
    const distance = Math.max(54, Math.min(up ? 172 : 196, Math.max(104, run), Math.max(64, available * 1.55)));
    piece.button.setPointerCapture(event.pointerId);
    const now = performance.now();
    grip = {
      piece,
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      tilt: +up,
      goal: +up,
      up,
      distance,
      moved: false,
      time: now,
      speed: 0,
      azimuth: up ? (side * Math.PI) / 2 : 0,
      aim: up ? (side * Math.PI) / 2 : 0,
    };
    root.dataset.grip = 'held';
    lastFrameTime = now;
    syncCursor();
  }
  function applyGrip(dt) {
    const heldGrip = grip;
    if (!heldGrip?.moved) return;
    const u = reducedMotion.matches ? 1 : 1 - Math.exp(-dt / 28);
    heldGrip.tilt = mix(heldGrip.tilt, heldGrip.goal, u);
    heldGrip.azimuth = mix(heldGrip.azimuth, heldGrip.aim, u);
    if (Math.abs(heldGrip.goal - heldGrip.tilt) < 0.001) heldGrip.tilt = heldGrip.goal;
    if (Math.abs(heldGrip.aim - heldGrip.azimuth) < 0.001) heldGrip.azimuth = heldGrip.aim;
    directionX = Math.sin(heldGrip.azimuth);
    directionZ = Math.cos(heldGrip.azimuth);
  }
  function releaseGrip(cancel) {
    if (!grip) return;
    const releasedGrip = grip;
    const time = performance.now() - releasedGrip.time;
    if (!cancel && releasedGrip.moved) applyGrip(Math.max(5, Math.min(time, 32)));
    grip = null;
    if (releasedGrip.piece.button.hasPointerCapture(releasedGrip.id)) releasedGrip.piece.button.releasePointerCapture(releasedGrip.id);
    delete root.dataset.grip;
    if (!releasedGrip.moved) {
      if (!cancel) togglePiece(releasedGrip.piece);
      syncCursor();
      requestDraw();
      return;
    }
    const amount = releasedGrip.up ? 1 - releasedGrip.goal : releasedGrip.goal;
    const committed = !cancel && amount >= (releasedGrip.up ? 0.49 : 0.53);
    const impulse = time < 110 && releasedGrip.speed * (releasedGrip.up ? -1 : 1) > 0 ? releasedGrip.speed : 0;
    startTransition(committed ? !releasedGrip.up : releasedGrip.up, releasedGrip.tilt, impulse, !committed);
    syncCursor();
  }
  function dragPiece(event) {
    if (!grip || grip.id !== event.pointerId) return;
    const dx = event.clientX - grip.x,
      dy = event.clientY - grip.y;
    if (!grip.moved && Math.hypot(dx, dy) < (event.pointerType === 'touch' ? 7 : 4)) return;
    event.preventDefault();
    if (!grip.moved) {
      grip.moved = true;
      if (!grip.up) selectPiece(grip.piece);
      state = 'grip';
      activeButton.dataset.transition = 'grip';
      hoverTarget = 0;
    }
    const amount = grip.up ? Math.max(0, -dy) : Math.hypot(dx, Math.max(0, dy));
    if (!grip.up && amount > 3) {
      grip.aim = Math.atan2(dx, Math.max(0, dy));
      if (Math.abs(dx) > Math.max(8, amount * 0.12)) side = dx < 0 ? -1 : 1;
    }
    const u = clamp(amount / grip.distance);
    const now = performance.now(),
      goal = grip.up ? 1 - u : u;
    if (goal !== grip.goal) {
      grip.speed = 0.58 * grip.speed + (0.42 * (goal - grip.goal) * 1000) / Math.max(10, now - grip.time);
      grip.goal = goal;
      grip.time = now;
    }
    requestDraw();
  }
  listen(root, 'pointerdown', beginGrip);
  listen(root, 'pointermove', dragPiece);
  listen(root, 'pointerup', (event) => {
    if (grip?.id === event.pointerId) {
      dragPiece(event);
      if (grip) releaseGrip(false);
    }
  });
  for (const ev of ['pointercancel', 'lostpointercapture'])
    listen(root, ev, (event) => {
      if (grip?.id === event.pointerId) releaseGrip(true);
    });
  listen(window, 'blur', () => {
    pointerPosition = null;
    scrollGesture = null;
    releaseGrip(true);
    syncCursor();
  });
  for (const piece of pieces) {
    listen(piece.button, 'click', (event) => {
      if (event.detail === 0) togglePiece(piece);
    });
    listen(piece.button, 'pointerenter', (event) => {
      if (!grip && !scrollGesture && travel.position === travel.target && event.pointerType === 'mouse' && (state === 'idle' || state === 'open')) {
        hoveredPiece = piece;
        hoverTarget = 1;
        requestDraw();
      }
    });
    listen(piece.button, 'pointerleave', () => {
      hoverTarget = 0;
      requestDraw();
    });
  }

  /* ======================= board travel (treadmill) ======================= */
  // Scene travel is measured in diagonal rows. Accumulate input independently of frame rate.
  function scrollRows(rows) {
    if (!Number.isFinite(rows) || !rows) return;
    if (!frameId) lastFrameTime = performance.now();
    hoverTarget = 0;
    hoveredPiece = null;
    travel.target += rows;
    requestDraw();
  }
  function updateTravel(dt) {
    const gap = travel.target - travel.position;
    if (!gap || grip || transition || state !== 'idle') return false;
    const d = gap * (1 - Math.exp(-dt / (scrollGesture ? 33 : 88)));
    const next =
      Math.abs(gap) < 0.0003 || reducedMotion.matches
        ? travel.target
        : travel.position + Math.max(-0.43, Math.min(0.43, d));
    // Subtract the same complete laps from both ends, preserving inertia.
    const phase = wrapRows(next);
    const arrived = next === travel.target;
    // Ignore floating-point residue below 0.002 CSS pixels after a full lap.
    travel.position = arrived && Math.abs(phase - Math.round(phase)) < 1e-5 ? Math.round(phase) : phase;
    travel.target = arrived ? travel.position : travel.target - (next - phase);
    dialButton.style.setProperty('--board-turn', travel.position * 90 + 'deg');
    return true;
  }
  root.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey || event.target.closest('article,.textview,dialog')) return;
      event.preventDefault();
      if (grip || transition || scrollGesture) return;
      const units = event.deltaMode === 1 ? 17 : event.deltaMode === 2 ? height : 1;
      const pixels = (Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY) * units;
      if (state === 'open') {
        panel.scrollBy({ top: pixels, behavior: 'instant' });
        return;
      }
      if (state !== 'idle' || !pixels) return;
      scrollRows(pixels / WHEEL_PIXELS_PER_ROW);
    },
    { passive: false, signal: sceneEvents.signal }
  );
  function beginScrollGesture(event) {
    if (grip || transition || scrollGesture || dialog.open || state !== 'idle' || event.button !== 0 || !event.isPrimary) return;
    const dial = dialButton.contains(event.target);
    if (!dial && (event.target !== canvas || event.pointerType !== 'touch')) return;
    event.preventDefault();
    const element = dial ? dialButton : canvas;
    element.setPointerCapture(event.pointerId);
    scrollGesture = { x: event.clientX, y: event.clientY, id: event.pointerId, dial, dragged: false };
  }
  listen(root, 'pointerdown', beginScrollGesture);
  listen(root, 'pointermove', (event) => {
    if (!scrollGesture || scrollGesture.id !== event.pointerId) return;
    const dx = event.clientX - scrollGesture.x,
      dy = event.clientY - scrollGesture.y;
    if (!scrollGesture.dragged && Math.hypot(dx, dy) < 3) return;
    scrollGesture.dragged = true;
    scrollGesture.x = event.clientX;
    scrollGesture.y = event.clientY;
    const unit = Math.max(66, Math.min(138, height * 0.13));
    scrollRows(scrollGesture.dial ? dx / 76 : (Math.abs(dy) >= Math.abs(dx) ? -dy : -dx) / unit);
  });
  listen(root, 'pointerup', (event) => {
    if (scrollGesture?.id !== event.pointerId) return;
    if (scrollGesture.dial && !scrollGesture.dragged) scrollRows(1);
    scrollGesture = null;
  });
  for (const eventType of ['pointercancel', 'lostpointercapture'])
    listen(root, eventType, (event) => {
      if (scrollGesture?.id === event.pointerId) scrollGesture = null;
    });
  listen(dialButton, 'click', (event) => {
    if (event.detail === 0 && !grip && !transition && state === 'idle') scrollRows(1);
  });

  /* ======================= keyboard ======================= */
  let escapeHeld = false;
  window.addEventListener(
    'keyup',
    (event) => {
      if (event.key !== 'Escape' || !escapeHeld) return;
      escapeHeld = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    { capture: true, signal: sceneEvents.signal }
  );
  listen(window, 'blur', () => {
    escapeHeld = false;
  });
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape') return;
      if (!escapeHeld && !dialog.open && !grip && !transition && state !== 'open') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (escapeHeld || event.repeat) return;
      escapeHeld = true;
      if (dialog.open) {
        closeViewer();
        return;
      }
      if (grip) {
        releaseGrip(true);
        return;
      }
      if (state === 'open') togglePiece(activePiece);
    },
    { capture: true, signal: sceneEvents.signal }
  );
  listen(document, 'keydown', (event) => {
    if (dialog.open || grip || event.altKey || event.ctrlKey || event.metaKey || event.target.isContentEditable) return;
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      return;
    }
    if (state === 'open' && event.key === 'Tab') {
      const stops = [activeButton, ...Array.from(panel.querySelectorAll('a,summary,video')).filter((n) => n.getClientRects().length)],
        index = stops.indexOf(document.activeElement);
      if (index === -1 || (event.shiftKey && index === 0) || (!event.shiftKey && index === stops.length - 1)) {
        event.preventDefault();
        (index === -1 ? (event.shiftKey ? activeButton : stops[1] || activeButton) : event.shiftKey ? stops.at(-1) : activeButton).focus();
      }
    }
    if (state !== 'idle') return;
    if (ARROW_DIRS[event.key] && !event.shiftKey) {
      event.preventDefault();
      if (!event.repeat) rabbitInput(ARROW_DIRS[event.key][0], ARROW_DIRS[event.key][1]);
      return;
    }
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      scrollRows(event.key === 'PageDown' ? 1 : -1);
      return;
    }
    const arrow = event.key.startsWith('Arrow');
    const activate = event.key === 'Enter' || event.key === ' ';
    if (event.key === 'Home' || (!pieces.some((piece) => piece.available) && (arrow || event.key === 'Tab' || activate))) {
      // Restore a keyboard target when all pieces are beyond the lit area.
      event.preventDefault();
      travel.position = travel.target = 0;
      dialButton.style.setProperty('--board-turn', '0deg');
      drawScene();
      buttons[0].focus({ preventScroll: true });
      return;
    }
    const available = pieces.filter((piece) => piece.available).map((piece) => piece.button);
    const i = available.indexOf(document.activeElement);
    if (event.key === 'Tab' && i === -1 && document.activeElement === document.body) {
      event.preventDefault();
      available[event.shiftKey ? available.length - 1 : 0]?.focus({ preventScroll: true });
      return;
    }
    if (activate && document.activeElement === document.body) {
      event.preventDefault();
      const piece = pieces.find((piece) => piece.available);
      if (piece) togglePiece(piece);
    }
  });

  listen(canvas, 'webglcontextlost', onContextLost);
  listen(window, 'resize', resizeViewport);
  listen(document, 'visibilitychange', () => {
    if (document.hidden) return;
    // Back from a hidden tab: restart clocks without a time jump and re-arm the scheduler.
    const now = performance.now();
    lastFrameTime = now;
    living.nextAt = nextEventAt(now);
    if (!living.homecoming) living.nextHomeAt = now + HOME_CYCLE;
    requestDraw(false);
  });
  const observer = new ResizeObserver(resizeViewport);
  observer.observe(root);
  sceneEvents.signal.addEventListener('abort', () => observer.disconnect());

  buttons.forEach((b) => (b.hidden = false));
  textView.hidden = true;
  boardFooter.hidden = false;
  initLiving();
  resizeViewport();
  requestDraw(true);

  // Inspection hook for automated checks (does not affect behaviour).
  root.__living = { living, rabbit, pieces, occupancy, sqKey, fireJumpEvent, startRabbitHop, planSlide, startSlide, planSidestep, startHomecoming };

  return {
    openByIndex,
    dispose() {
      observer.disconnect();
      cancelAnimationFrame(frameId);
      frameId = 0;
      for (const r of resources) {
        if (r && typeof r.dispose === 'function') r.dispose();
      }
      resources.clear();
    },
  };
}

/* ---------- 07 · go ---------- */
bootScene();
