// Animations du site : nuages qui passent sur l'image d'ouverture, décor propre à chaque projet, inclinaison des images.
// Tout s'arrête avec le bouton « Couper les animations » (classe « still », posée par script.js).
if (!document.documentElement.classList.contains('still')) {
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const root = document.documentElement;

  // Une seule boucle pour tout, et seulement pour ce qui est visible.
  const visible = new Set();
  const watch = 'IntersectionObserver' in window && new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) visible.add(target.anim);
      else { visible.delete(target.anim); target.anim.rest?.(); }
    }
  });
  const mouse = { x: 0, y: 0, active: false };
  addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    mouse.x = event.clientX; mouse.y = event.clientY; mouse.active = true;
  }, { passive: true });
  root.addEventListener('mouseleave', () => { mouse.active = false; });
  // Au-dessus d'une vidéo YouTube, la page ne reçoit plus la souris.
  addEventListener('pointerover', event => { if (event.target.tagName === 'IFRAME') mouse.active = false; }, { passive: true });

  let last = performance.now();
  function loop(now) {
    const dt = Math.min((now - last) / 1000, .05);
    last = now;
    for (const item of visible) item.frame(now / 1000, dt);
    requestAnimationFrame(loop);
  }

  // Le pointeur vu depuis un élément. Sans souris (téléphone), il se promène tout seul.
  function follow(box, pointer, t, dt) {
    const inside = mouse.active && mouse.x >= box.left && mouse.x <= box.right && mouse.y >= box.top && mouse.y <= box.bottom;
    const x = inside ? mouse.x - box.left : box.width * (.5 + .38 * Math.sin(t * .31));
    const y = inside ? mouse.y - box.top : box.height * (.5 + .34 * Math.sin(t * .47 + 1));
    const k = 1 - Math.exp(-dt * (inside ? 9 : 1.6));
    pointer.x += (x - pointer.x) * k;
    pointer.y += (y - pointer.y) * k;
  }

  /* ---------- Image d'ouverture : l'image reste fixe, des nuages passent devant elle et derrière l'encadré ---------- */
  const VERTEX = 'attribute vec2 a; varying vec2 v; void main(){ v = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }';
  const FRAGMENT = `precision highp float;
varying vec2 v; uniform sampler2D img; uniform vec2 frac, offset, look; uniform float t;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a * noise(p); p = p * 2.03 + 11.7; a *= .5; } return s; }
// Une couche de nuages : forme dans .a, couleur éclairée depuis le soleil dans .rgb.
vec4 clouds(vec2 p, float cover){
  vec2 q = p + .35 * vec2(fbm(p * .9 + t * .012), fbm(p * .9 + 31.));
  float d = fbm(q), lit = clamp(.5 + (d - fbm(q + vec2(.16, -.2))) * 3.2, 0., 1.);
  return vec4(mix(vec3(.69, .62, .78), vec3(1., .92, .89), lit), smoothstep(cover, cover + .2, d));
}
void main(){
  vec2 uv = offset + vec2(v.x, 1. - v.y) * frac;
  const float A = 1920. / 1022.;
  vec2 q = vec2(uv.x * A, uv.y);
  vec3 col = texture2D(img, uv).rgb;
  // Le soleil respire.
  float sun = length((uv - vec2(.775, .255)) * vec2(A, 1.));
  col += vec3(1., .82, .62) * exp(-sun * 4.5) * (.06 + .05 * sin(t * .7));
  float ship = 1. - smoothstep(1., 1.5, length((q - vec2(.305 * A, .652)) / vec2(.175, .2)));
  // Au loin, ils passent derrière le vaisseau ; devant, plus bas, plus gros et plus rapides.
  vec4 far = clouds(vec2(q.x * 1.7 - t * .035 + look.x * .03, q.y * 3.6), .47);
  col = mix(col, far.rgb, far.a * .6 * smoothstep(.2, .5, uv.y) * smoothstep(.92, .66, uv.y) * (1. - ship));
  vec4 near = clouds(vec2(q.x * 1.05 - t * .075 + look.x * .09 + 40., q.y * 2.3 + look.y * .05), .43);
  col = mix(col, near.rgb, near.a * .85 * smoothstep(.56, .92, uv.y) * (1. - ship * .55));
  gl_FragColor = vec4(col, 1.);
}`;

  function hero() {
    const image = document.querySelector('.hero-img');
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
    if (!gl) return;
    const compile = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); return s; };
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(gl.getAttribLocation(program, 'a'), 2, gl.FLOAT, false, 0, 0);
    try {
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    } catch { return; } // page ouverte en fichier local : l'image simple reste affichée
    for (const [name, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    const at = name => gl.getUniformLocation(program, name);
    const uniforms = { frac: at('frac'), offset: at('offset'), look: at('look'), t: at('t') };
    canvas.className = 'hero-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.addEventListener('webglcontextlost', () => { visible.delete(canvas.anim); canvas.remove(); });
    image.after(canvas);

    const card = document.querySelector('.hero-text');
    const look = { x: 0, y: 0 };
    const resize = () => {
      const w = image.offsetWidth, h = image.offsetHeight, ratio = Math.min(devicePixelRatio, 1.5);
      Object.assign(canvas.style, { top: image.offsetTop + 'px', width: w + 'px', height: h + 'px' });
      canvas.width = w * ratio; canvas.height = h * ratio;
      gl.viewport(0, 0, canvas.width, canvas.height);
      // Même cadrage que object-fit: cover et object-position: 22% 50%, avec une petite marge pour le mouvement.
      const scale = Math.max(w / 1920, h / 1022) * 1.05;
      const fx = w / (1920 * scale), fy = h / (1022 * scale);
      gl.uniform2f(uniforms.frac, fx, fy);
      gl.uniform2f(uniforms.offset, (1 - fx) * .22 + .01, (1 - fy) * .5);
    };
    new ResizeObserver(resize).observe(image);
    resize();
    canvas.anim = { frame(t, dt) {
      const x = mouse.active ? clamp(mouse.x / innerWidth * 2 - 1, -1, 1) : Math.sin(t * .3) * .6;
      const y = mouse.active ? clamp(mouse.y / innerHeight * 2 - 1, -1, 1) : Math.sin(t * .4) * .4;
      const k = 1 - Math.exp(-dt * 3.5);
      look.x += (x - look.x) * k; look.y += (y - look.y) * k;
      gl.uniform2f(uniforms.look, look.x, look.y);
      gl.uniform1f(uniforms.t, t % 3600);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (innerWidth > 760) card.style.transform = `translate(${-look.x * 10}px, ${-look.y * 8}px)`;
    } };
    watch.observe(canvas);
  }

  /* ---------- Décors des projets. Chaque scène reçoit sa taille et renvoie sa fonction de dessin. ---------- */
  const SCENES = {
    // Pimp My Styx : des âmes dérivent sur le fleuve et suivent la souris, comme les passagers.
    styx(w, h, area) {
      const souls = Array.from({ length: clamp(Math.round(area / 32000), 12, 46) }, () => ({
        x: rand(0, w), y: rand(0, h), vx: 0, vy: 0, size: rand(2.2, 5.5), seed: rand(0, 99), trail: [] }));
      return (c, t, dt, p, quiet) => {
        c.lineWidth = 2;
        for (let i = 0; i < 7; i++) {
          const base = h * (.14 + i * .125);
          c.strokeStyle = `rgba(120,160,255,${.1 + i * .012})`;
          c.beginPath();
          for (let x = 0; x <= w + 24; x += 24) {
            const near = Math.exp(-((x - p.x) ** 2 + (base - p.y) ** 2) / 26000);
            const y = base + Math.sin(x * .006 + t * .9 + i * 1.3) * 15 + Math.sin(x * .013 - t * .6 + i) * 7 + near * 30 * Math.sin(t * 3 - x * .02);
            x ? c.lineTo(x, y) : c.moveTo(x, y);
          }
          c.stroke();
        }
        for (const s of souls) {
          const dx = p.x - s.x, dy = p.y - s.y, d = Math.hypot(dx, dy) || 1;
          const pull = d < 380 ? (d > 70 ? 150 : -190) * (1 - d / 420) : 0;
          s.vx += (dx / d * pull - dy / d * pull * .55 + 26 + Math.sin(t + s.seed) * 22) * dt;
          s.vy += (dy / d * pull + dx / d * pull * .55 + Math.cos(t * .8 + s.seed) * 30) * dt;
          const drag = Math.exp(-dt * .9);
          s.vx *= drag; s.vy *= drag;
          s.x += s.vx * dt; s.y += s.vy * dt;
          if (s.x > w + 40 || s.x < -40 || s.y < -40 || s.y > h + 40) {
            if (s.x > w + 40) s.x = -30; else if (s.x < -40) s.x = w + 30;
            s.y = s.y < -40 ? h + 30 : s.y > h + 40 ? -30 : s.y;
            s.trail.length = 0;
          }
          s.trail.push(s.x, s.y);
          if (s.trail.length > 36) s.trail.splice(0, 2);
          const alpha = quiet(s.x, s.y) * (.75 + .25 * Math.sin(t * 2 + s.seed));
          c.lineCap = 'round';
          for (let k = 2; k < s.trail.length; k += 2) {
            const f = k / s.trail.length;
            c.strokeStyle = `rgba(120,255,170,${f * f * .4 * alpha})`;
            c.lineWidth = s.size * 1.5 * f;
            c.beginPath(); c.moveTo(s.trail[k - 2], s.trail[k - 1]); c.lineTo(s.trail[k], s.trail[k + 1]); c.stroke();
          }
          glow(c, s.x, s.y, s.size * 5, '120,255,170', .4 * alpha);
          c.fillStyle = `rgba(225,255,235,${.9 * alpha})`;
          c.beginPath(); c.arc(s.x, s.y, s.size * .7, 0, TAU); c.fill();
        }
      };
    },

    // EonBound : un petit combat au tour par tour. La frise du haut annonce l'ordre, la souris désigne la cible des alliés.
    eon(w, h, area, place) {
      const COLORS = { ally: '13,98,134', foe: '161,51,39' };
      const side = Math.max(place.left, 0), wide = !place.page && w > 760;
      const count = place.page ? 3 : wide ? 4 : 3;
      const under = h - place.bottom, size = place.page ? clamp(side * .62, 0, 92) : clamp(under * .5, 30, 112);
      if (place.page && side < 70) return () => {}; // pas assez de marge autour du texte
      const fighters = [];
      for (const foe of [false, true]) for (let i = 0; i < count; i++) fighters.push({
        foe, color: foe ? COLORS.foe : COLORS.ally, speed: rand(80, 125), gauge: rand(0, 60), hp: 1, shown: 1, hit: 0, fade: 1, seed: rand(0, 9),
        x: place.page ? (foe ? w - side / 2 : side / 2) : w * (foe ? .97 - (i + .5) * (wide ? .1 : .15) : .03 + (i + .5) * (wide ? .1 : .15)),
        y: place.page ? h * (.36 + i * .2) : h - clamp(under * .2, 10, 46) - (i % 2) * size * .16 });
      const alive = foe => fighters.filter(f => f.hp > 0 && f.foe === foe);

      // Même règle que dans le jeu : tout le monde avance jusqu'à ce que le prochain soit prêt.
      const advance = list => {
        const next = list.filter(f => f.hp > 0).reduce((a, f) => (100 - f.gauge) / f.speed < (100 - a.gauge) / a.speed ? f : a);
        const time = (100 - next.gauge) / next.speed;
        for (const f of list) if (f.hp > 0) f.gauge += f.speed * time;
        next.gauge = 0;
        return next;
      };
      const length = wide || place.page ? 7 : 6;
      const predict = () => {
        const copy = fighters.map(f => ({ ...f, real: f })), list = [active];
        while (list.length < length) list.push(advance(copy).real);
        return list;
      };
      let active = advance(fighters), order = predict(), gone = null, slide = 0, clock = -.4, target = null, struck = false, numbers = [], sparks = [];

      const choose = p => {
        const foes = alive(!active.foe);
        return active.foe ? foes[Math.random() * foes.length | 0] : foes.reduce((a, f) => Math.hypot(f.x - p.x, f.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? f : a);
      };
      const nextTurn = () => {
        if (!alive(true).length || !alive(false).length) for (const f of fighters) { f.hp = 1; f.gauge = rand(0, 60); }
        gone = order[0];
        active = advance(fighters);
        order = predict();
        slide = 1; clock = 0; target = null; struck = false;
      };

      // Un pion : tête ronde pour les alliés, casque à cornes pour les ennemis.
      const pawn = (c, f, x, y, s, alpha) => {
        c.fillStyle = `rgba(${f.color},${alpha})`;
        c.beginPath();
        c.moveTo(x - s * .24, y); c.quadraticCurveTo(x - s * .2, y - s * .16, x - s * .1, y - s * .3);
        c.quadraticCurveTo(x - s * .07, y - s * .46, x - s * .16, y - s * .56); c.lineTo(x + s * .16, y - s * .56);
        c.quadraticCurveTo(x + s * .07, y - s * .46, x + s * .1, y - s * .3); c.quadraticCurveTo(x + s * .2, y - s * .16, x + s * .24, y);
        c.closePath(); c.fill();
        c.beginPath();
        if (f.foe) {
          c.moveTo(x - s * .24, y - s * 1.04); c.lineTo(x - s * .09, y - s * .88); c.lineTo(x + s * .09, y - s * .88); c.lineTo(x + s * .24, y - s * 1.04);
          c.lineTo(x + s * .16, y - s * .7); c.lineTo(x, y - s * .58); c.lineTo(x - s * .16, y - s * .7); c.closePath();
        } else c.arc(x, y - s * .75, s * .17, 0, TAU);
        c.fill();
      };

      return (c, t, dt, p, quiet) => {
        clock += dt;
        if (clock > .25 && !target) target = choose(p);
        if (!active.foe && target && clock < .75) target = choose(p); // la cible suit la souris jusqu'au tir
        if (clock > 1.25 && !struck && target) {
          struck = true;
          const damage = rand(.22, .42);
          target.hp = Math.max(target.hp - damage, 0);
          target.hit = 1;
          numbers.push({ x: target.x, y: target.y - size * 1.1, text: Math.round(damage * 1000), life: 1, color: target.color });
          for (let i = 0; i < 12; i++) { const a = rand(0, TAU), v = rand(50, 190); sparks.push({ x: target.x, y: target.y - size * .5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color: active.color }); }
        }
        if (clock > 2.1) nextTurn();

        // Les combattants.
        for (const f of fighters) {
          const mine = f === active && clock > 0, near = Math.exp(-((f.x - p.x) ** 2 + (f.y - size / 2 - p.y) ** 2) / 14000);
          f.hit = Math.max(f.hit - dt * 2.2, 0);
          f.shown += (f.hp - f.shown) * Math.min(dt * 5, 1);
          f.fade += ((f.hp > 0 ? 1 : .12) - f.fade) * Math.min(dt * 4, 1);
          const hop = mine ? Math.abs(Math.sin(clamp(clock / .8, 0, 1) * Math.PI * 2)) * size * .13 : 0;
          const x = f.x + Math.sin(t * 60) * f.hit * 6, y = f.y - hop - Math.sin(t * 1.6 + f.seed) * 1.5, q = quiet(f.x, f.y - size / 2) * f.fade;
          c.strokeStyle = `rgba(${f.color},${(mine ? .9 : .3) * q})`;
          c.lineWidth = mine ? 2.5 : 1.25;
          c.beginPath(); c.ellipse(f.x, f.y + 2, size * (mine ? .42 + Math.sin(t * 5) * .03 : .34), size * .1, 0, 0, TAU); c.stroke();
          pawn(c, f, x, y, size, (mine ? .95 : .42 + near * .3 + f.hit * .4) * q);
          if (f.hp > 0) {
            const l = size * .6, by = f.y - size * 1.2;
            c.fillStyle = `rgba(27,38,45,${.16 * q})`; c.fillRect(f.x - l / 2, by, l, 4);
            c.fillStyle = `rgba(${f.color},${.75 * q})`; c.fillRect(f.x - l / 2, by, l * f.shown, 4);
          }
        }

        // Le viseur puis l'attaque.
        if (target && clock < 1.5) {
          const a = clamp((clock - .25) * 5, 0, 1) * clamp((1.5 - clock) * 5, 0, 1), r = size * (.62 - .1 * clamp((clock - .25) * 3, 0, 1)), ty = target.y - size * .5;
          c.strokeStyle = `rgba(${active.color},${a * .9})`; c.lineWidth = 2.5;
          for (let i = 0; i < 4; i++) { const b = t * .9 + i * TAU / 4; c.beginPath(); c.arc(target.x, ty, r, b, b + .85); c.stroke(); }
          if (clock > .8 && clock < 1.25) {
            const at = k => { const e = clamp(k, 0, 1), sx = active.x, sy = active.y - size * .5; return [sx + (target.x - sx) * e, sy + (ty - sy) * e - Math.sin(e * Math.PI) * (place.page ? 60 : size * .55)]; };
            const k = (clock - .8) / .45;
            for (let i = 0; i < 16; i++) {
              const [x1, y1] = at(k - i * .016), [x2, y2] = at(k - (i + 1) * .016), f = 1 - i / 16;
              c.strokeStyle = `rgba(${active.color},${f * .85 * quiet(x1, y1)})`; c.lineWidth = 7 * f; c.lineCap = 'round';
              c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
            }
          }
        }
        sparks = sparks.filter(s => (s.life -= dt * 2) > 0);
        for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; c.fillStyle = `rgba(${s.color},${s.life * .8})`; c.fillRect(s.x - 2, s.y - 2, 4, 4); }
        numbers = numbers.filter(n => (n.life -= dt * .9) > 0);
        c.textAlign = 'center';
        for (const n of numbers) {
          c.font = `800 ${Math.round(clamp(size * .3, 15, 30))}px Archivo, sans-serif`;
          c.fillStyle = `rgba(${n.color},${Math.min(n.life * 2, 1)})`;
          c.fillText(n.text, n.x, n.y - (1 - n.life) * 26);
        }

        // La frise : le premier agit, puis sort, et les suivants avancent d'une case.
        if (place.page) return;
        slide += (0 - slide) * (1 - Math.exp(-dt * 7));
        const card = clamp(place.top * .3, 24, 62), gap = card * 1.22, left = w / 2 - gap * (length - 1) / 2, y = Math.max(place.top * .44, card * .75);
        const draw = (f, pos, alpha, lift) => {
          const first = clamp(1 - Math.abs(pos), 0, 1), s = card * (1 + first * .22), x = left + pos * gap, q = alpha * quiet(x, y);
          c.fillStyle = `rgba(${f.color},${(.1 + first * .14) * q})`; c.fillRect(x - s / 2, y - s / 2 + lift, s, s);
          c.strokeStyle = `rgba(${f.color},${(.4 + first * .55) * q})`; c.lineWidth = 1.5 + first * 1.5; c.strokeRect(x - s / 2, y - s / 2 + lift, s, s);
          pawn(c, f, x, y + s * .37 + lift, s * .72, (.5 + first * .45) * q);
        };
        if (gone && slide > .02) draw(gone, slide - 1, slide, -(1 - slide) * card * .5);
        order.forEach((f, i) => draw(f, i + slide, i === length - 1 ? 1 - slide : 1, 0));
      };
    },

    // Turbine : le vent souffle et tourne autour de la souris comme autour d'une hélice.
    turbine(w, h, area) {
      const fresh = (s, x) => Object.assign(s, { x, y: rand(0, h), speed: rand(90, 230), width: rand(1, 3.4), red: Math.random() < .3, trail: [] });
      const wind = Array.from({ length: clamp(Math.round(area / 13000), 26, 110) }, () => fresh({}, rand(0, w)));
      return (c, t, dt, p, quiet) => {
        c.lineCap = 'round';
        for (const s of wind) {
          const dx = s.x - p.x, dy = s.y - p.y, d = Math.hypot(dx, dy) || 1, spin = Math.exp(-d * d / 42000);
          const wave = Math.sin(s.y * .008 + t * .5) * .35 + Math.sin(s.x * .004 - t * .4) * .3;
          s.x += (s.speed * (1 - spin * .8) - dy / d * spin * 420) * dt;
          s.y += (s.speed * wave * (1 - spin) + dx / d * spin * 420) * dt;
          s.trail.push(s.x, s.y);
          if (s.trail.length > 44) s.trail.splice(0, 2);
          if (s.x > w + 120 || s.y < -90 || s.y > h + 90) { fresh(s, -20); continue; }
          if (s.trail.length < 6) continue;
          const alpha = quiet(s.x, s.y) * (s.red ? .3 : .85);
          const g = c.createLinearGradient(s.trail[0], s.trail[1], s.x, s.y), color = s.red ? '163,42,24' : '255,255,255';
          g.addColorStop(0, `rgba(${color},0)`); g.addColorStop(1, `rgba(${color},${alpha})`);
          c.strokeStyle = g; c.lineWidth = s.width;
          c.beginPath(); c.moveTo(s.trail[0], s.trail[1]);
          for (let k = 2; k < s.trail.length; k += 2) c.lineTo(s.trail[k], s.trail[k + 1]);
          c.stroke();
        }
      };
    },

    // RoadReconstruction : les morceaux flottent, puis la route se reforme autour de la souris.
    road(w, h) {
      const size = 74, pieces = [];
      for (let y = 0; y < h + size; y += size) for (let x = 0; x < w + size; x += size) {
        const cut = () => rand(-.16, .16) * size, half = size / 2;
        pieces.push({ x, y, f: 0, ax: rand(-95, 95), ay: rand(-95, 95), turn: rand(-2.6, 2.6), spin: rand(-.35, .35), seed: rand(0, 99), shade: rand(.7, 1),
          shape: [[-half, -half], [cut(), -half], [half, -half], [half, cut()], [half, half], [cut(), half], [-half, half], [-half, cut()]] });
      }
      return (c, t, dt, p, quiet) => {
        for (const s of pieces) {
          const d = Math.hypot(s.x - p.x, s.y - p.y), goal = d < 215 ? 1 : 0;
          s.f += (goal - s.f) * (1 - Math.exp(-dt * (goal ? 6 : 1.8)));
          const f = s.f * s.f * (3 - 2 * s.f), away = 1 - f;
          const scale = .42 + f * .56;
          c.save();
          c.translate(s.x + (s.ax + Math.sin(t * .6 + s.seed) * 16) * away, s.y + (s.ay + Math.cos(t * .5 + s.seed) * 20) * away);
          c.rotate((s.turn + s.spin * t) * away);
          c.scale(scale, scale);
          const q = quiet(s.x, s.y);
          c.fillStyle = `rgba(190,212,245,${(.1 + f * .17) * s.shade * q})`;
          c.strokeStyle = `rgba(235,243,255,${(.1 + f * .4) * q})`;
          c.lineWidth = 1.5;
          c.beginPath();
          s.shape.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
          c.closePath(); c.fill(); c.stroke();
          c.restore();
        }
      };
    },

    // Mining and Defense : la souris sert de lampe et fait briller les minerais dans la roche.
    mining(w, h, area) {
      const ORES = ['242,208,64', '95,214,226', '233,72,72', '226,232,238', '196,160,130'];
      const rocks = Array.from({ length: clamp(Math.round(area / 9500), 34, 150) }, () => {
        const n = 5 + Math.random() * 3 | 0;
        return { x: rand(0, w), y: rand(0, h), r: rand(9, 30), turn: rand(0, TAU), spin: rand(-.12, .12), seed: rand(0, 99), lit: 0,
          ore: Math.random() < .5 ? ORES[Math.random() * ORES.length | 0] : null, shape: Array.from({ length: n }, (_, i) => [i / n * TAU, rand(.72, 1.1)]) };
      });
      return (c, t, dt, p, quiet) => {
        const flicker = 1 + Math.sin(t * 9) * .02 + Math.sin(t * 5.3) * .03;
        glow(c, p.x, p.y, 360 * flicker, '255,214,150', .26);
        for (const s of rocks) {
          const d = Math.hypot(s.x - p.x, s.y - p.y);
          s.lit += (clamp(1 - d / 340, 0, 1) - s.lit) * Math.min(dt * 7, 1);
          const q = quiet(s.x, s.y), a = s.turn + s.spin * t;
          // Ombre portée à l'opposé de la lampe.
          const sx = (s.x - p.x) / (d || 1) * 10 * s.lit, sy = (s.y - p.y) / (d || 1) * 10 * s.lit;
          const draw = (ox, oy) => { c.beginPath(); s.shape.forEach(([b, k], i) => { const x = s.x + ox + Math.cos(b + a) * s.r * k, y = s.y + oy + Math.sin(b + a) * s.r * k; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); };
          c.fillStyle = `rgba(0,0,0,${.35 * s.lit * q})`; draw(sx, sy); c.fill();
          c.fillStyle = `rgba(${s.ore && s.lit > .02 ? s.ore : '150,158,135'},${(.1 + s.lit * (s.ore ? .75 : .3)) * q})`; draw(0, 0); c.fill();
          if (s.ore && s.lit > .12) {
            const spark = Math.max(0, Math.sin(t * 2.6 + s.seed)) ** 6 * s.lit * q;
            star(c, s.x - s.r * .3, s.y - s.r * .3, s.r * .9 * spark, `rgba(255,255,255,${spark})`);
          }
        }
      };
    },

    // Astro Potes : champ d'étoiles en profondeur, avec les étoiles à quatre branches du logo.
    astro(w, h, area) {
      const stars = Array.from({ length: clamp(Math.round(area / 5200), 70, 280) }, () => {
        const z = Math.random() ** 2;
        return { x: rand(0, w), y: rand(0, h), z, big: Math.random() < .1, seed: rand(0, 99) };
      });
      let comet = null, wait = 1.5;
      return (c, t, dt, p, quiet) => {
        const ox = p.x - w / 2, oy = p.y - h / 2;
        for (const s of stars) {
          s.x -= (4 + s.z * 20) * dt;
          const push = .015 + s.z * .13;
          let x = s.x - ox * push, y = s.y - oy * push;
          x = (x % (w + 80) + w + 80) % (w + 80) - 40; y = (y % (h + 80) + h + 80) % (h + 80) - 40;
          const near = Math.exp(-((x - p.x) ** 2 + (y - p.y) ** 2) / 22000);
          const blink = .6 + .4 * Math.sin(t * (1 + s.z * 2) + s.seed), q = quiet(x, y);
          if (s.big) star(c, x, y, 5 + s.z * 11 + near * 9, `rgba(247,174,34,${(.4 + near * .5) * blink * q})`);
          else { c.fillStyle = `rgba(251,238,221,${Math.min(.25 + s.z * .6 + near * .5, 1) * blink * q})`; c.beginPath(); c.arc(x, y, .7 + s.z * 1.7 + near * 1.2, 0, TAU); c.fill(); }
        }
        wait -= dt;
        if (!comet && wait < 0) comet = { x: rand(0, w * .6), y: rand(0, h * .4), life: 1 };
        if (comet) {
          comet.x += 620 * dt; comet.y += 250 * dt; comet.life -= dt * .9;
          const g = c.createLinearGradient(comet.x - 170, comet.y - 69, comet.x, comet.y), a = Math.max(comet.life, 0) * quiet(comet.x, comet.y);
          g.addColorStop(0, 'rgba(247,174,34,0)'); g.addColorStop(1, `rgba(255,236,200,${a})`);
          c.strokeStyle = g; c.lineWidth = 2.5; c.lineCap = 'round';
          c.beginPath(); c.moveTo(comet.x - 170, comet.y - 69); c.lineTo(comet.x, comet.y); c.stroke();
          if (comet.life <= 0) { comet = null; wait = rand(3, 7); }
        }
      };
    },
  };

  function glow(c, x, y, r, color, alpha) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${color},${alpha})`); g.addColorStop(1, `rgba(${color},0)`);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function star(c, x, y, r, color) {
    if (r < .5) return;
    c.fillStyle = color;
    c.beginPath(); c.moveTo(x, y - r);
    for (const [ax, ay] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) c.quadraticCurveTo(x, y, x + ax * r, y + ay * r);
    c.fill();
  }

  // host : l'élément qui porte le décor ; texts : les blocs derrière lesquels le décor s'efface pour rester lisible.
  function decor(host, name, texts) {
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
    canvas.className = 'decor';
    canvas.setAttribute('aria-hidden', 'true');
    host.prepend(canvas);
    let w = 0, h = 0, draw, zones = [];
    const pointer = { x: 0, y: 0 };
    const resize = () => {
      const nw = canvas.offsetWidth, nh = canvas.offsetHeight;
      if (!nw || (nw === w && Math.abs(nh - h) < 90 && draw)) return; // la barre d'adresse mobile change la hauteur
      w = nw; h = nh;
      const ratio = Math.min(devicePixelRatio, 1.5);
      canvas.width = w * ratio; canvas.height = h * ratio;
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      const base = canvas.getBoundingClientRect();
      zones = texts.map(el => { const b = el.getBoundingClientRect(); return [b.left - base.left, b.top - base.top, b.right - base.left, b.bottom - base.top]; });
      pointer.x = w / 2; pointer.y = h / 2;
      const box = host.querySelector('.split, .head').getBoundingClientRect();
      draw = SCENES[name](w, h, w * h, { page: host === document.body, left: box.left - base.left, top: box.top - base.top, bottom: box.bottom - base.top });
    };
    const quiet = (x, y) => {
      let k = 1;
      for (const [l, u, r, b] of zones) k = Math.min(k, clamp(Math.hypot(Math.max(l - x, 0, x - r), Math.max(u - y, 0, y - b)) / 70, 0, 1));
      return .12 + .88 * k;
    };
    new ResizeObserver(resize).observe(canvas);
    resize();
    canvas.anim = { frame(t, dt) {
      if (!draw) return;
      follow(canvas.getBoundingClientRect(), pointer, t, dt);
      c.clearRect(0, 0, w, h);
      draw(c, t, dt, pointer, quiet);
    } };
    watch.observe(canvas);
  }

  /* ---------- Les images et vidéos s'inclinent vers la souris ---------- */
  // L'image se tourne vers la souris : rien au centre, le maximum au bord, puis un retour en douceur dès qu'elle sort.
  function tilt(element) {
    const around = element.parentElement;
    let rx = 0, ry = 0, lift = 0;
    element.classList.add('tilt');
    element.anim = { frame(t, dt) {
      // Position sans l'inclinaison en cours, sinon la mesure bougerait avec l'image.
      const box = around.getBoundingClientRect(), w = element.offsetWidth, h = element.offsetHeight;
      const inner = element.offsetParent === around;
      const left = box.left + element.offsetLeft - (inner ? 0 : around.offsetLeft), top = box.top + element.offsetTop - (inner ? 0 : around.offsetTop);
      const dx = mouse.x - left - w / 2, dy = mouse.y - top - h / 2;
      const on = mouse.active && Math.abs(dx) < w / 2 && Math.abs(dy) < h / 2 ? 1 : 0;
      // Le bord se déplace d'autant de pixels sur une petite image que sur une grande.
      const angle = clamp(3400 / w, 3, 11), k = 1 - Math.exp(-dt * 8);
      ry += (clamp(dx / w * 2, -1, 1) * angle * on - ry) * k;
      rx += (clamp(-dy / h * 2, -1, 1) * angle * on - rx) * k;
      lift += (on - lift) * k;
      element.style.transform = lift < .004 ? '' : `perspective(1200px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${(1 + lift * .015).toFixed(4)})`;
    }, rest() { rx = ry = lift = 0; element.style.transform = ''; } };
    watch.observe(element);
  }

  if (watch) {
    const image = document.querySelector('.hero-img');
    if (image) image.decode().then(hero, () => {});
    for (const name of Object.keys(SCENES)) {
      const section = document.querySelector(`.project.${name}`);
      if (section) decor(section, name, [section.querySelector('.split > div')]);
      else if (document.body.classList.contains(name)) decor(document.body, name, [document.querySelector('.head'), document.querySelector('.toc')].filter(Boolean));
    }
    if (matchMedia('(any-hover: hover)').matches) {
      for (const media of document.querySelectorAll('main figure video, main figure .yt, main figure img, .shots img, .heaven img, .intro img')) {
        if (!media.closest('.mapdemo') && !media.parentElement.closest('.yt')) tilt(media);
      }
    }
    requestAnimationFrame(loop);
  }
}
