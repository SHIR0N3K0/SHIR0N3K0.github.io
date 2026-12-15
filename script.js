// Vidéos : lecture seulement quand elles sont à l'écran, sauf si le visiteur limite les animations ou les données.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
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
  for (const video of document.querySelectorAll('video')) {
    // Une pause faite par le visiteur est respectée quand il revient sur la vidéo.
    video.addEventListener('pause', () => {
      if (video.dataset.auto) delete video.dataset.auto; else video.dataset.stopped = '1';
    });
    video.addEventListener('play', () => { delete video.dataset.stopped; });
    watcher.observe(video);
  }
}

const en = document.documentElement.lang === 'en';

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
      row.querySelector('i').style.transform = `scaleX(${f.gauge / GAUGE_MAX})`;
    });
  }

  function reset() {
    fighters = START.map(f => ({ ...f, gauge: 0 }));
    active = advance(fighters);
    render();
  }

  START.forEach((f, i) => {
    const row = document.createElement('div');
    row.className = 'fighter';
    row.style.setProperty('--c', f.foe ? '#a13327' : '#17695a');
    row.innerHTML = `<label for="speed${i}">${f.name}</label><input id="speed${i}" type="range" min="40" max="200" step="5" aria-label="${en ? `${f.name} speed` : `Vitesse de ${f.name}`}"><output for="speed${i}"></output><div class="gauge"><i></i></div>`;
    row.querySelector('input').addEventListener('input', e => { fighters[i].speed = +e.target.value; render(); });
    rows.append(row);
  });
  document.getElementById('play').addEventListener('click', () => {
    fighters[active].gauge = 0;
    active = advance(fighters);
    render();
  });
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
