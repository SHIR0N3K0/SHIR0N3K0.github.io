const en = document.documentElement.lang === 'en';

// Bouton « Couper les animations » : le choix est gardé d'une page à l'autre.
let still = false;
try { still = localStorage.getItem('animations') === 'off'; } catch { /* stockage bloqué : animations actives */ }
document.documentElement.classList.toggle('still', still);
for (const button of document.querySelectorAll('.motion')) {
  button.hidden = false;
  button.textContent = still ? (en ? 'Turn animations on' : 'Remettre les animations') : (en ? 'Turn animations off' : 'Couper les animations');
  button.addEventListener('click', () => {
    try { localStorage.setItem('animations', still ? 'on' : 'off'); } catch { return; }
    location.reload();
  });
}

// Vidéos : lecture seulement quand elles sont à l'écran, sauf si le visiteur coupe les animations ou limite les données.
const calm = still || navigator.connection?.saveData;
if (!calm && 'IntersectionObserver' in window) {
  const watcher = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) {
        if (!target.dataset.stopped) target.play().catch(() => {});
      } else if (!target.paused) {
        target.dataset.auto = '1';
        target.pause();
      }
    }
  }, { threshold: 0.5 });
  for (const video of document.querySelectorAll('video:not([data-sound])')) {
    // Une pause faite par le visiteur est respectée quand il revient sur la vidéo.
    video.addEventListener('pause', () => {
      if (video.dataset.auto) delete video.dataset.auto; else video.dataset.stopped = '1';
    });
    video.addEventListener('play', () => { delete video.dataset.stopped; });
    watcher.observe(video);
  }
}

// Ordre des tours : même logique que PredictTurnOrder / FindNextToPlay dans EonBound_CombatManager.cpp.
if (document.getElementById('sim')) {
  const GAUGE_MAX = 100;
  const START = [
    { name: en ? 'Ally A' : 'Allié A', speed: 120 },
    { name: en ? 'Ally B' : 'Allié B', speed: 95 },
    { name: en ? 'Enemy A' : 'Ennemi A', speed: 105, foe: true },
    { name: en ? 'Enemy B' : 'Ennemi B', speed: 80, foe: true },
  ];
  let fighters, active;

  const timeToReady = f => Math.max(GAUGE_MAX - f.gauge, 0) / f.speed;

  function findNext(list) {
    let best = -1, bestTime = 0;
    list.forEach((f, i) => {
      if (f.speed <= 0) return;
      const time = timeToReady(f);
      const same = Math.abs(time - bestTime) <= 0.001;
      if (best === -1 || time < bestTime - 0.001 || (same && f.speed > list[best].speed)) {
        best = i;
        bestTime = time;
      }
    });
    return best;
  }

  // Tout le monde avance jusqu'à ce que le prochain soit prêt.
  function advance(list) {
    const next = findNext(list);
    const time = timeToReady(list[next]);
    for (const f of list) f.gauge = Math.min(f.gauge + f.speed * time, GAUGE_MAX);
    return next;
  }

  function predict(count) {
    const list = fighters.map(f => ({ ...f }));
    const result = [active];
    list[active].gauge = 0;
    while (result.length < count) {
      const next = advance(list);
      result.push(next);
      list[next].gauge = 0;
    }
    return result;
  }

  const order = document.getElementById('order');
  const rows = document.getElementById('fighters');

  function render() {
    order.replaceChildren(...predict(6).map(i => {
      const li = document.createElement('li');
      li.textContent = fighters[i].name;
      if (fighters[i].foe) li.className = 'foe';
      return li;
    }));
    fighters.forEach((f, i) => {
      const row = rows.children[i];
      row.querySelector('input').value = f.speed;
      row.querySelector('output').textContent = f.speed;
    });
  }

  // Les jauges se remplissent à vitesse constante, comme en combat : on anime donc en ligne droite.
  // Gardé même avec « réduire les animations » : le remplissage fait partie de l'explication.
  const bars = () => [...rows.children].map(row => row.querySelector('i'));
  let frame = 0, busy = false;

  function drawGauges(values) {
    bars().forEach((bar, i) => { bar.style.transform = `scaleX(${values[i] / GAUGE_MAX})`; });
  }

  function animate(from, to, ms) {
    return new Promise(done => {
      cancelAnimationFrame(frame);
      if (ms <= 0) { drawGauges(to); done(); return; }
      const start = performance.now();
      const step = now => {
        const k = Math.min((now - start) / ms, 1);
        drawGauges(from.map((v, i) => v + (to[i] - v) * k));
        if (k < 1) frame = requestAnimationFrame(step); else done();
      };
      frame = requestAnimationFrame(step);
    });
  }

  // Durée du remplissage proportionnelle au temps de jeu simulé, bornée pour rester lisible.
  const fillTime = time => Math.min(Math.max(time * 3000, 900), 3000);
  const gauges = () => fighters.map(f => f.gauge);

  async function playTurn() {
    if (busy) return;
    busy = true;
    const before = gauges();
    fighters[active].gauge = 0;
    const emptied = gauges();
    await animate(before, emptied, 300);
    const time = timeToReady(fighters[findNext(fighters)]);
    active = advance(fighters);
    await animate(emptied, gauges(), fillTime(time));
    render();
    busy = false;
  }

  async function reset() {
    cancelAnimationFrame(frame);
    busy = true;
    fighters = START.map(f => ({ ...f, gauge: 0 }));
    const empty = gauges();
    drawGauges(empty);
    const time = timeToReady(fighters[findNext(fighters)]);
    active = advance(fighters);
    render();
    await animate(empty, gauges(), fillTime(time));
    busy = false;
  }

  START.forEach((f, i) => {
    const row = document.createElement('div');
    row.className = 'fighter';
    row.style.setProperty('--c', f.foe ? '#a13327' : '#17695a');
    row.innerHTML = `<label for="speed${i}">${f.name}</label><input id="speed${i}" type="range" min="40" max="200" step="5" aria-label="${en ? `${f.name} speed` : `Vitesse de ${f.name}`}"><output for="speed${i}"></output><div class="gauge"><i></i></div>`;
    row.querySelector('input').addEventListener('input', e => { fighters[i].speed = +e.target.value; render(); });
    rows.append(row);
  });
  document.getElementById('play').addEventListener('click', playTurn);
  document.getElementById('reset').addEventListener('click', reset);
  reset();
}

// Planche de Turbine : mêmes règles que WBP_Colmatation (avance de 50 + 50, inclinaison de +30 et -30 degrés, saut de plus de 0,2 refusé).
const plank = document.getElementById('plank');
if (plank) {
  const a = document.getElementById('plankA'), b = document.getElementById('plankB');
  const board = document.getElementById('board'), message = document.getElementById('plankMsg');
  const last = new Map([[a, +a.value], [b, +b.value]]);
  const draw = () => {
    const first = last.get(a), second = 1 - last.get(b);
    board.setAttribute('transform', `translate(${(-100 + 50 * (first + second)) * 1.7} 0) rotate(${30 * (first - second)} 210 112)`);
    if (first === 1 && second === 1) message.textContent = en ? 'Breach patched.' : 'Brèche colmatée.';
  };
  for (const slider of [a, b]) {
    slider.addEventListener('input', () => {
      if (Math.abs(slider.value - last.get(slider)) > 0.2) {
        slider.value = last.get(slider);
        message.textContent = en ? 'Too fast: the slider snaps back.' : 'Trop brusque : le curseur revient en arrière.';
        return;
      }
      last.set(slider, +slider.value);
      message.textContent = '';
      draw();
    });
  }
  a.value = 0;
  b.value = 1;
  draw();
}

// Route de RoadReconstruction : chaque morceau compare sa place d'origine à la position du joueur.
const road = document.getElementById('roaddemo');
if (road) {
  const tiles = road.querySelector('.tiles');
  const position = document.getElementById('roadpos'), radius = document.getElementById('roadrad');
  const ring = document.createElement('div'), me = document.createElement('div');
  ring.className = 'ring';
  me.className = 'me';
  const pieces = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 18; col++) {
      const el = document.createElement('i');
      const x = 2.6 + col * 5.4, y = 33 + row * 11;
      el.style.left = `${x - 2.6}%`;
      el.style.top = `${y - 5.2}%`;
      const away = `translate(${Math.random() * 300 - 150}%, ${Math.random() * 500 - 250}%) rotate(${Math.random() * 180 - 90}deg) scale(.75)`;
      tiles.append(el);
      pieces.push({ el, x, y: y / 2, away });
    }
  }
  tiles.append(ring, me);
  const draw = () => {
    const px = +position.value, r = +radius.value;
    me.style.left = ring.style.left = `${px}%`;
    ring.style.width = `${r * 2}%`;
    for (const { el, x, y, away } of pieces) {
      const near = Math.hypot(x - px, y - 25) <= r;
      el.className = near ? '' : 'off';
      el.style.transform = near ? 'none' : away;
    }
  };
  position.addEventListener('input', draw);
  radius.addEventListener('input', draw);
  draw();
}

// Une seule vidéo avec du son à la fois.
const sounds = document.querySelectorAll('video[data-sound]');
for (const video of sounds) {
  video.addEventListener('play', () => { for (const other of sounds) if (other !== video) other.pause(); });
}

// Destinations de Pimp My Styx : positions relevées dans la carte du jeu (unités Unreal, 100 = 1 m), même règle que APassengerManager.
const mapDemo = document.getElementById('mapdemo');
if (mapDemo) {
  const SPAWNS = [[16189,-29001,100],[24118,-15157,100],[22900,7400,100],[11900,13500,100],[3448,10787,133],[-17200,8600,100],[-25000,-6400,100],[-25909,-14666,135],[-25660,-23650,100],[-17150,-27620,200],[440,-31370,270]];
  const DESTS = [[21064,-21107,200],[21400,12100,100],[7400,13400,100],[-24712,7500,140],[-28398,-1700,143],[-22820,-27985,144],[-5240,-32840,280],[13007,-29064,200],[-2060,-10890,4010],[-1079,-10061,4011]];
  const toImage = ([x, y]) => [346 + (24118 - x) * .01387 - 180, 80 + (13500 - y) * .01375];
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 1030 789');
  svg.setAttribute('aria-hidden', 'true');
  mapDemo.querySelector('img').after(svg);
  mapDemo.querySelector('.map-ui').hidden = false;
  const add = (name, attrs) => {
    const el = document.createElementNS(NS, name);
    for (const key in attrs) el.setAttribute(key, attrs[key]);
    svg.append(el);
    return el;
  };
  const slider = document.getElementById('mapdist'), out = document.getElementById('mapout'), message = document.getElementById('mapmsg');
  let from = 2, won = -1;
  const farEnough = i => Math.hypot(...DESTS[i].map((v, k) => v - SPAWNS[from][k])) >= slider.value * 100;

  const draw = () => {
    svg.replaceChildren();
    out.textContent = `${slider.value} m`;
    const [x1, y1] = toImage(SPAWNS[from]);
    const state = DESTS.map((_, i) => (farEnough(i) ? '' : ' far') + (i === won ? ' won' : ''));
    DESTS.forEach((d, i) => { const [x2, y2] = toImage(d); add('line', { x1, y1, x2, y2, class: state[i] }); });
    DESTS.forEach((d, i) => {
      const [cx, cy] = toImage(d);
      add('circle', { cx, cy, r: 15, class: 'pt' + state[i] });
      if (!farEnough(i)) add('path', { d: `M${cx - 6} ${cy - 6}l12 12m0-12l-12 12`, class: 'cross' });
    });
    SPAWNS.forEach((s, i) => {
      const [cx, cy] = toImage(s);
      add('circle', { cx, cy, r: i === from ? 20 : 11, class: 'spawn' + (i === from ? ' on' : '') })
        .addEventListener('click', () => pick(i));
    });
    const count = DESTS.filter((_, i) => farEnough(i)).length, s = count > 1 ? 's' : '';
    if (won < 0) message.textContent = en ? `${count} of 10 destinations possible.` : `${count} destination${s} possible${s} sur 10.`;
  };
  const pick = i => { from = i; won = -1; draw(); };
  slider.addEventListener('input', () => { won = -1; draw(); });
  document.getElementById('mapnext').addEventListener('click', () => pick((from + 1) % SPAWNS.length));
  document.getElementById('mapdraw').addEventListener('click', () => {
    let tries = 0;
    won = -1;
    while (tries < 30 && won < 0) {
      tries++;
      const i = Math.floor(Math.random() * DESTS.length);
      if (farEnough(i)) won = i;
    }
    draw();
    const s = tries > 1 ? 's' : '';
    if (won < 0) message.textContent = en ? 'No destination found after 30 attempts.' : 'Aucune destination trouvée après 30 essais.';
    else message.textContent = en ? `Destination found in ${tries} attempt${s}.` : `Destination trouvée en ${tries} essai${s}.`;
  });
  draw();
}

// Mine de Mining and Defense : mêmes chances que DT_Breakable et même tirage que BP_BreakableManager.
const mineDemo = document.getElementById('minedemo');
if (mineDemo) {
  const ROCKS = [
    { name: en ? 'Stone' : 'Pierre', chance: 40, strength: 10, color: '#959595' },
    { name: en ? 'Iron' : 'Fer', chance: 29, strength: 20, color: '#595959' },
    { name: en ? 'Gold' : 'Or', chance: 15, strength: 40, color: '#f5d800' },
    { name: en ? 'Platinum' : 'Platine', chance: 10, strength: 80, color: '#ffffff' },
    { name: en ? 'Diamond' : 'Diamant', chance: 5, strength: 160, color: '#3fc6ee' },
    { name: en ? 'Ruby' : 'Rubis', chance: 1, strength: 200, color: '#ee2a1c' },
  ];
  const STRENGTH = [20, 40, 80, 160, 200];
  const field = mineDemo.querySelector('.rocks'), counts = mineDemo.querySelector('.counts');
  const level = document.getElementById('minelvl'), out = document.getElementById('mineout'), message = document.getElementById('minemsg');
  let mine = [];

  const drawRock = () => {
    const result = Math.floor(Math.random() * 101);
    let total = 0;
    return ROCKS.find(rock => (total += rock.chance) >= result);
  };
  const draw = () => {
    const strength = STRENGTH[level.value - 1];
    out.textContent = en ? `${level.value} (strength ${strength})` : `${level.value} (force ${strength})`;
    field.replaceChildren(...mine.map(rock => {
      const el = document.createElement('i');
      el.style.setProperty('--c', rock.color);
      if (rock.strength > strength) el.className = 'hard';
      return el;
    }));
    counts.replaceChildren(...ROCKS.map(rock => {
      const li = document.createElement('li');
      li.style.setProperty('--c', rock.color);
      li.textContent = `${rock.name} ${mine.filter(r => r === rock).length}`;
      return li;
    }));
    const ok = mine.filter(rock => rock.strength <= strength).length, s = ok > 1 ? 's' : '';
    message.textContent = en ? `${ok} of 24 rocks can be mined.` : `${ok} rocher${s} sur 24 à portée du joueur.`;
  };
  const newDay = () => { mine = Array.from({ length: 24 }, drawRock); draw(); };
  level.addEventListener('input', draw);
  document.getElementById('mineday').addEventListener('click', newDay);
  mineDemo.hidden = false;
  newDay();
}

// Écran d'Astro Potes : on envoie le clic, pas l'image. Sans réplication, seul l'écran du joueur qui clique change.
const screenDemo = document.getElementById('screendemo');
if (screenDemo) {
  const PAGES = en
    ? { home: ['Home', ''], cam: ['Cam', 'What your teammate is filming.'], dico: ['Dictionary', '■ No  ● Dead  ▲ Warning'], buddy: ['Buddy', 'Do not forget to send oxygen.'] }
    : { home: ['Accueil', ''], cam: ['Caméra', 'Ce que filme ton coéquipier.'], dico: ['Dictionnaire', '■ Non  ● Mort  ▲ Attention'], buddy: ['Coéquipier', 'Pense à lui envoyer de l’oxygène.'] };
  const views = [...screenDemo.querySelectorAll('.view')], box = document.getElementById('rep'), message = document.getElementById('repmsg');
  const show = (view, page) => {
    const title = document.createElement('b');
    title.textContent = PAGES[page][0];
    const targets = page === 'home' ? ['cam', 'dico', 'buddy'] : ['home'];
    const buttons = targets.map(target => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = target === 'home' ? (en ? 'Back' : 'Retour') : PAGES[target][0];
      button.addEventListener('click', () => click(view, target));
      return button;
    });
    const text = document.createElement('span');
    text.textContent = PAGES[page][1];
    view.dataset.page = page;
    view.replaceChildren(title, ...(page === 'home' ? [] : [text]), ...buttons);
  };
  const click = (view, page) => {
    for (const other of box.checked ? views : [view]) show(other, page);
    view.querySelector('button').focus({ preventScroll: true });
    const player = views.indexOf(view) + 1;
    if (box.checked) message.textContent = en ? `Player ${player} clicked: the server passed the click on to both screens.` : `Le joueur ${player} a cliqué : le serveur a transmis le clic aux deux écrans.`;
    else message.textContent = en ? `Player ${player} clicked, but the other screen did not get it.` : `Le joueur ${player} a cliqué, mais l’autre écran n’a rien reçu.`;
  };
  box.addEventListener('change', () => {
    for (const view of views) show(view, 'home');
    message.textContent = '';
  });
  for (const view of views) show(view, 'home');
  screenDemo.hidden = false;
}

// Vidéos YouTube : rien n'est chargé depuis YouTube avant le clic. Sans JavaScript, le lien ouvre la vidéo.
for (const link of document.querySelectorAll('.yt')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const frame = document.createElement('iframe');
    frame.className = 'yt-frame';
    frame.src = `https://www.youtube-nocookie.com/embed/${link.dataset.yt}?autoplay=1&rel=0&hl=${en ? 'en' : 'fr'}`;
    frame.title = link.querySelector('img').alt;
    frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    link.replaceWith(frame);
    frame.focus();
  });
}

// Accueil : la molette, les flèches et les liens du menu font glisser l'écran jusqu'à la partie voisine.
// Animation choisie volontairement, même quand le système demande moins d'animations.
if (document.querySelector('body > .hero')) {
  const root = document.documentElement;
  const parts = [...document.querySelectorAll('body > .hero, main > section')];
  const wide = matchMedia('(min-width: 761px) and (min-height: 621px)');
  const SPEED = 7; // plus grand = glissement plus rapide
  let frame = 0, moving = false, target = 0, position = 0, velocity = 0, last = 0;

  // Ressort amorti : on peut changer de destination en plein mouvement sans à-coup.
  function step(now) {
    const dt = Math.min((now - last) / 1000, .05);
    last = now;
    const gap = position - target, c = velocity + SPEED * gap, decay = Math.exp(-SPEED * dt);
    position = target + (gap + c * dt) * decay;
    velocity = (velocity - SPEED * c * dt) * decay;
    if (Math.abs(position - target) < .5 && Math.abs(velocity) < 10) { scrollTo(0, target); stop(); return; }
    scrollTo(0, position);
    frame = requestAnimationFrame(step);
  }

  function stop() {
    cancelAnimationFrame(frame);
    moving = false;
    velocity = 0;
    root.style.scrollSnapType = root.style.scrollBehavior = '';
  }

  function glideTo(y) {
    target = Math.max(0, Math.min(y, root.scrollHeight - innerHeight));
    if (still) { scrollTo({ top: target, behavior: 'instant' }); return; }
    if (moving) return;
    moving = true;
    position = scrollY;
    root.style.scrollSnapType = 'none';
    root.style.scrollBehavior = 'auto';
    last = performance.now();
    frame = requestAnimationFrame(step);
  }

  const topOf = part => part.getBoundingClientRect().top + scrollY;

  // Position de la partie voisine, ou null si la partie actuelle, plus haute que l'écran, a encore du contenu à lire.
  function neighbour(down, reach = 0) {
    const y = moving ? target : scrollY, h = innerHeight;
    const tops = parts.map(topOf);
    // La bande de contact fait partie du dernier écran, avec le profil.
    const heights = parts.map((part, n) => n === parts.length - 1 ? root.scrollHeight - tops[n] : part.offsetHeight);
    const i = Math.max(tops.findLastIndex(top => top <= y + 2), 0);
    const end = tops[i] + Math.max(heights[i] - h, 0);
    // Dans une partie plus haute que l'écran, le dernier cran s'arrête pile au bord.
    if (down && end > y + 2) return end - y <= reach ? end : null;
    if (!down && tops[i] < y - 2) {
      if (y <= end + 2) return y - tops[i] <= reach ? tops[i] : null;
      return end; // entre deux parties : on revient au bord de celle du dessus
    }
    const next = i + (down ? 1 : -1);
    if (!parts[next]) return y;
    return down ? tops[next] : Math.max(tops[next], tops[next] + heights[next] - h);
  }

  let lastWheel = 0, lastStep = 0, lastDelta = 0;
  addEventListener('wheel', event => {
    if (!wide.matches || event.ctrlKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    if (event.target instanceof Element && event.target.closest('input, select, textarea, pre, iframe')) return;
    const now = performance.now(), delta = event.deltaY, size = Math.abs(delta);
    const turned = delta * lastDelta < 0;
    const notch = event.deltaMode !== 0 || size >= 80;
    // Un nouveau geste compte toujours, même en plein mouvement. Seule l'inertie d'un pavé tactile est ignorée.
    const fresh = turned || now - lastWheel > 150 || (now - lastStep > 180 && (notch || size > Math.abs(lastDelta) * 1.5 + 4));
    lastWheel = now;
    lastDelta = delta;
    const to = neighbour(delta > 0, event.deltaMode ? 120 : size);
    if (to === null && !moving) return;
    event.preventDefault();
    if (!fresh) return;
    lastStep = now;
    glideTo(to ?? target + Math.sign(delta) * 120);
  }, { passive: false });

  addEventListener('keydown', event => {
    const keys = { ArrowDown: true, PageDown: true, ' ': !event.shiftKey, ArrowUp: false, PageUp: false };
    if (event.key === 'Home' || event.key === 'End') { stop(); return; }
    if (!wide.matches || !(event.key in keys) || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof Element && event.target.closest('input, select, textarea, button, summary, pre, video, [contenteditable]')) return;
    const to = neighbour(keys[event.key]);
    if (to === null) { stop(); return; }
    event.preventDefault();
    if (event.repeat && performance.now() - lastStep < 180) return;
    lastStep = performance.now();
    glideTo(to);
  });

  // Cliquer, toucher l'écran ou saisir la barre de défilement rend la main tout de suite.
  for (const type of ['pointerdown', 'touchstart']) addEventListener(type, () => { if (moving) stop(); }, { passive: true });

  for (const link of document.querySelectorAll('a[href^="#"]')) {
    link.addEventListener('click', event => {
      const part = document.getElementById(link.hash.slice(1));
      if (!part || link.classList.contains('skip')) return;
      event.preventDefault();
      history.pushState(null, '', link.hash);
      glideTo(topOf(part));
    });
  }

}

// Le contenu de chaque partie apparaît doucement quand elle arrive à l'écran.
if (!still && 'IntersectionObserver' in window) {
  document.documentElement.classList.add('reveal');
  const seen = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('in'); seen.unobserve(entry.target); }
  }, { rootMargin: '0px 0px -18% 0px' });
  for (const part of document.querySelectorAll('main > section')) seen.observe(part);
}

// Copier l'adresse : pratique quand aucun logiciel de mail n'est configuré.
for (const button of document.querySelectorAll('.copy')) {
  if (!navigator.clipboard) break;
  const label = button.textContent;
  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(document.querySelector('.mail').textContent);
      button.textContent = en ? 'Address copied' : 'Adresse copiée';
    } catch { button.textContent = en ? 'Copy failed' : 'Copie impossible'; }
    setTimeout(() => { button.textContent = label; }, 2000);
  });
}
