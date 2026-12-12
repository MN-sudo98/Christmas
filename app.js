"use strict";

const CONFIG = {
  greetingTitle: "Giáng sinh ở CBL an lành nhé:D",
  greetingLines: [
    "Chúc một mùa Giáng sinh thật ấm áp,",
    "luôn bình an và thật nhiều niềm vui..."
  ]
};

const canvas = document.querySelector("#winter");
const ctx = canvas.getContext("2d");
const invitation = document.querySelector("#invitation");
const celebration = document.querySelector("#celebration");
const sceneStage = document.querySelector(".scene-stage");
const openButton = document.querySelector("#open-card");
const soundButton = document.querySelector("#sound");
const soundLabel = document.querySelector("#sound-label");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const TAU = Math.PI * 2;
const symbols = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789*+✧";
const treeColors = ["#91c8a2", "#b6d9b3", "#5d9d79", "#d5d8ad", "#70ad8b"];
const SNOW_ALPHAS = [.22, .38, .55];
const BASE_FONT_SIZE = 28;
const FRAME_INTERVAL = 14.5;

let width = 0;
let height = 0;
let ratio = 1;
let lastSnowWidth = 0;
let lastSnowHeight = 0;
let lastParticleMobile = null;
let snowBuckets = [[], [], []];
let particles = [];
let projected = [];
let atlasCanvas = null;
let spriteMap = new Map();
let backStaticCanvas = null;
let frontStaticCanvas = null;
let starGlowCanvas = null;
let starCoreCanvas = null;
let starSpriteSize = 0;
let opened = false;
let formed = false;
let startedAt = 0;
let lastFrame = 0;
let lastRender = 0;
let rotation = 0;
let frameId = 0;
let audioContext;
let masterGain;
let musicTimer;
let musicOn = false;
let noteIndex = 0;
let nextNoteTime = 0;
let audioAttempt = 0;
let audioFailed = false;

function applyGreeting() {
  document.querySelector("#greeting-title").textContent = CONFIG.greetingTitle;
  document.querySelector("#greeting-lines").replaceChildren(...CONFIG.greetingLines.map(line => {
    const paragraph = document.createElement("p");
    paragraph.textContent = line;
    return paragraph;
  }));
}

function buildParticleAtlas() {
  atlasCanvas = document.createElement("canvas");
  const atlasCtx = atlasCanvas.getContext("2d");
  const atlasWidth = 1024;
  const pad = 6;
  const entries = [];
  spriteMap = new Map();

  const registerColor = (color, texts) => {
    const colorMap = new Map();
    spriteMap.set(color, colorMap);
    for (const text of texts) {
      const isPhrase = text.length > 1;
      const font = `${isPhrase ? "italic " : ""}${BASE_FONT_SIZE}px ${isPhrase ? "Georgia" : "monospace"}`;
      atlasCtx.font = font;
      const measured = Math.ceil(atlasCtx.measureText(text).width);
      const sw = Math.max(BASE_FONT_SIZE, measured) + pad * 2;
      const sh = BASE_FONT_SIZE + pad * 2;
      entries.push({ color, text, font, sw, sh, colorMap });
    }
  };

  const treeTexts = [...symbols, "merry christmas", "christmas"];
  for (const color of treeColors) registerColor(color, treeTexts);
  registerColor("#f2ce86", ["NA"]);

  let cursorX = 0;
  let cursorY = 0;
  let rowHeight = 0;
  for (const entry of entries) {
    if (cursorX + entry.sw > atlasWidth) {
      cursorX = 0;
      cursorY += rowHeight;
      rowHeight = 0;
    }
    entry.sx = cursorX;
    entry.sy = cursorY;
    cursorX += entry.sw;
    if (entry.sh > rowHeight) rowHeight = entry.sh;
  }

  atlasCanvas.width = atlasWidth;
  atlasCanvas.height = cursorY + rowHeight;
  atlasCtx.textAlign = "center";
  atlasCtx.textBaseline = "middle";

  for (const entry of entries) {
    atlasCtx.font = entry.font;
    atlasCtx.fillStyle = entry.color;
    atlasCtx.fillText(entry.text, entry.sx + entry.sw * .5, entry.sy + entry.sh * .5);
    entry.colorMap.set(entry.text, {
      sx: entry.sx,
      sy: entry.sy,
      sw: entry.sw,
      sh: entry.sh
    });
  }
}

function createParticles() {
  if (!atlasCanvas) buildParticleAtlas();
  const count = width < 600 ? 580 : 950;
  particles = Array.from({ length: count }, (_, index) => {
    const level = Math.sqrt(Math.random());
    const angle = Math.random() * TAU;
    const radius = level * (.84 + .16 * Math.sin(level * 10 * Math.PI));
    const text = index === 0 ? "NA" : index % 61 === 0 ? "merry christmas" : index % 37 === 0 ? "christmas" : symbols[Math.floor(Math.random() * symbols.length)];
    const color = index === 0 ? "#f2ce86" : treeColors[index % treeColors.length];
    return {
      x: Math.cos(angle) * radius,
      y: level,
      z: Math.sin(angle) * radius,
      scatterX: Math.random() * 1.5 - .75,
      scatterY: Math.random() * 1.2 - .6,
      text,
      size: text === "NA" ? 11 : text.length > 1 ? 8 : 7 + Math.random() * 5,
      delay: Math.random() * .32,
      color,
      colorMap: spriteMap.get(color),
      twinkle: Math.random() * TAU
    };
  });
  projected = particles.map(particle => ({
    particle,
    z: 0,
    x: 0,
    y: 0,
    alpha: 0,
    scale: 1
  }));
}

function sceneLayout() {
  const isCompact = width < 600;
  const stageRect = sceneStage && !celebration.hidden ? sceneStage.getBoundingClientRect() : null;

  let floor = height * .695;
  let treeHeight = Math.min(height * .425, 440);
  if (stageRect && stageRect.height > 0) {
    const stageTop = stageRect.top + window.scrollY;
    const starHeadroom = isCompact ? 48 : 54;
    const giftFootroom = 32;
    const available = Math.max(110, stageRect.height - starHeadroom - giftFootroom);
    treeHeight = isCompact
      ? Math.min(available, width * .82, 340)
      : Math.min(available, height * .425, 440);
    const extraSpace = Math.max(0, stageRect.height - starHeadroom - treeHeight - giftFootroom);
    floor = stageTop + starHeadroom + extraSpace * .52 + treeHeight;
  }

  const snowmanSize = Math.min(35, width * .066, treeHeight * .13);
  const radius = Math.min(width * (isCompact ? .24 : .245), treeHeight * .43);
  const x = isCompact ? Math.max(radius + 18, width * .5 - snowmanSize * 1.45) : width * .46;
  return { x, floor, treeHeight, radius, snowmanSize };
}

function ellipse(targetCtx, x, y, rx, ry, color) {
  targetCtx.fillStyle = color;
  targetCtx.beginPath();
  targetCtx.ellipse(x, y, rx, ry, 0, 0, TAU);
  targetCtx.fill();
}

function drawGift(targetCtx, x, y, size, color, ribbon, tilt) {
  targetCtx.save();
  targetCtx.translate(x, y);
  targetCtx.rotate(tilt);
  ellipse(targetCtx, 0, 2, size * .7, 4, "#0008");
  targetCtx.fillStyle = color;
  targetCtx.fillRect(-size / 2, -size * .83, size, size * .83);
  targetCtx.fillStyle = "#0003";
  targetCtx.fillRect(size * .25, -size * .83, size * .25, size * .83);
  targetCtx.fillStyle = ribbon;
  targetCtx.fillRect(-size * .07, -size * .86, size * .14, size * .86);
  targetCtx.fillRect(-size / 2, -size * .43, size, size * .1);
  targetCtx.fillStyle = color;
  targetCtx.fillRect(-size * .55, -size * .91, size * 1.1, size * .13);
  targetCtx.fillStyle = ribbon;
  targetCtx.fillRect(-size * .07, -size * .92, size * .14, size * .15);
  targetCtx.strokeStyle = ribbon;
  targetCtx.lineWidth = 1.7;
  targetCtx.beginPath();
  targetCtx.moveTo(0, -size * .91);
  targetCtx.bezierCurveTo(-size * .65, -size * 1.4, -size * .4, -size * .63, 0, -size * .91);
  targetCtx.bezierCurveTo(size * .65, -size * 1.4, size * .4, -size * .63, 0, -size * .91);
  targetCtx.stroke();
  targetCtx.restore();
}

function drawSnowman(targetCtx, layout) {
  const size = layout.snowmanSize;
  const gap = width < 600 ? 2.05 : 1.9;
  const x = Math.min(width - size * 1.9, layout.x + layout.radius + size * gap);
  const y = layout.floor + 5;
  targetCtx.save();
  targetCtx.translate(x, y);
  ellipse(targetCtx, 0, 4, size * 1.2, 4, "#dce9df17");
  targetCtx.strokeStyle = "#82705b";
  targetCtx.lineWidth = 2;
  targetCtx.lineCap = "round";
  for (const side of [-1, 1]) {
    targetCtx.beginPath();
    targetCtx.moveTo(side * size * .6, -size * 1.5);
    targetCtx.lineTo(side * size * 1.3, -size * 2.1);
    targetCtx.lineTo(side * size * 1.5, -size * 2.55);
    targetCtx.moveTo(side * size * 1.3, -size * 2.1);
    targetCtx.lineTo(side * size * 1.65, -size * 2.15);
    targetCtx.stroke();
  }
  const body = targetCtx.createRadialGradient(-size * .35, -size * 1.2, 2, 0, -size, size * 1.4);
  body.addColorStop(0, "#f3f0e4");
  body.addColorStop(1, "#9eafa7");
  ellipse(targetCtx, 0, -size * .94, size, size * 1.08, body);
  ellipse(targetCtx, 0, -size * 2.14, size * .75, size * .8, body);
  ellipse(targetCtx, 0, -size * 3.16, size * .59, size * .61, "#e5e9de");
  targetCtx.fillStyle = "#7d3636";
  targetCtx.beginPath();
  targetCtx.roundRect(-size * .65, -size * 2.78, size * 1.26, size * .26, size * .08);
  targetCtx.fill();
  targetCtx.fillRect(size * .2, -size * 2.65, size * .25, size * .8);
  targetCtx.fillStyle = "#ad5b50";
  targetCtx.fillRect(size * .23, -size * 2.05, size * .19, size * .07);
  targetCtx.fillStyle = "#263a35";
  targetCtx.fillRect(-size * .44, -size * 4.1, size * .88, size * .72);
  targetCtx.fillRect(-size * .72, -size * 3.48, size * 1.44, size * .13);
  targetCtx.fillStyle = "#a34e43";
  targetCtx.fillRect(-size * .44, -size * 3.62, size * .88, size * .15);
  for (const side of [-1, 1]) ellipse(targetCtx, side * size * .2, -size * 3.2, size * .045, size * .05, "#26332d");
  targetCtx.fillStyle = "#d29256";
  targetCtx.beginPath();
  targetCtx.moveTo(-size * .03, -size * 3.12);
  targetCtx.lineTo(-size * .03, -size * 2.98);
  targetCtx.lineTo(size * .43, -size * 3.04);
  targetCtx.closePath();
  targetCtx.fill();
  for (let i = 0; i < 4; i++) ellipse(targetCtx, (-.18 + i * .12) * size, (-2.89 + Math.sin(i / 3 * Math.PI) * .05) * size, size * .018, size * .018, "#425047");
  for (let i = 0; i < 3; i++) ellipse(targetCtx, 0, (-2.15 + i * .48) * size, size * .055, size * .055, "#34463d");
  targetCtx.restore();
}

function buildStarSprites() {
  const starSize = width < 600 ? 11 : 14;
  starSpriteSize = Math.ceil(starSize * 6);
  const pixelSize = Math.round(starSpriteSize * ratio);
  const center = starSpriteSize * .5;

  if (!starGlowCanvas) starGlowCanvas = document.createElement("canvas");
  starGlowCanvas.width = pixelSize;
  starGlowCanvas.height = pixelSize;
  const glowCtx = starGlowCanvas.getContext("2d");
  glowCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const glow = glowCtx.createRadialGradient(center, center, 0, center, center, starSize * 2.7);
  glow.addColorStop(0, "rgba(231, 195, 114, .75)");
  glow.addColorStop(.35, "rgba(231, 195, 114, .28)");
  glow.addColorStop(1, "rgba(231, 195, 114, 0)");
  glowCtx.fillStyle = glow;
  glowCtx.fillRect(0, 0, starSpriteSize, starSpriteSize);

  if (!starCoreCanvas) starCoreCanvas = document.createElement("canvas");
  starCoreCanvas.width = pixelSize;
  starCoreCanvas.height = pixelSize;
  const coreCtx = starCoreCanvas.getContext("2d");
  coreCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
  coreCtx.translate(center, center);
  coreCtx.fillStyle = "#f5df9b";
  coreCtx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? starSize * .43 : starSize;
    const angle = i * Math.PI / 5 - Math.PI / 2;
    coreCtx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  coreCtx.closePath();
  coreCtx.fill();
  coreCtx.strokeStyle = "#e7c37266";
  coreCtx.lineWidth = .6;
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    coreCtx.beginPath();
    coreCtx.moveTo(Math.cos(angle) * starSize * 1.7, Math.sin(angle) * starSize * 1.7);
    coreCtx.lineTo(Math.cos(angle) * starSize * 2.2, Math.sin(angle) * starSize * 2.2);
    coreCtx.stroke();
  }
}

function buildStaticLayers() {
  if (!opened) return;
  const layout = sceneLayout();

  if (!backStaticCanvas) backStaticCanvas = document.createElement("canvas");
  backStaticCanvas.width = canvas.width;
  backStaticCanvas.height = canvas.height;
  const backCtx = backStaticCanvas.getContext("2d");
  backCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const ground = backCtx.createRadialGradient(layout.x, layout.floor, 0, layout.x, layout.floor, layout.radius * 2.1);
  ground.addColorStop(0, "rgba(111, 151, 122, .09)");
  ground.addColorStop(1, "rgba(0, 0, 0, 0)");
  backCtx.fillStyle = ground;
  backCtx.fillRect(0, layout.floor - layout.radius, width, layout.radius * 2);
  ellipse(backCtx, layout.x + layout.radius * .35, layout.floor + 12, layout.radius * 1.65, 11, "#c8dedb09");
  backCtx.fillStyle = "#594c31";
  backCtx.fillRect(layout.x - 6, layout.floor - 20, 12, 23);
  drawSnowman(backCtx, layout);

  if (!frontStaticCanvas) frontStaticCanvas = document.createElement("canvas");
  frontStaticCanvas.width = canvas.width;
  frontStaticCanvas.height = canvas.height;
  const frontCtx = frontStaticCanvas.getContext("2d");
  frontCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const giftSize = Math.min(43, width * .083, layout.treeHeight * .16);
  drawGift(frontCtx, layout.x - giftSize * 1.5, layout.floor + 13, giftSize * .9, "#345849", "#c5ac73", -.08);
  drawGift(frontCtx, layout.x + giftSize * .85, layout.floor + 10, giftSize * .84, "#c8b88e", "#f0e4c8", .08);
  drawGift(frontCtx, layout.x + giftSize * .05, layout.floor + 26, giftSize * 1.12, "#8d3e3e", "#d5b77a", -.04);
  drawGift(frontCtx, layout.x + giftSize * 1.9, layout.floor + 24, giftSize * .64, "#547765", "#ddc9a0", .06);

  buildStarSprites();
}

function resize() {
  width = document.documentElement.clientWidth || window.innerWidth;
  height = Math.max(window.innerHeight, document.body.offsetHeight);
  ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

  const shouldRebuildSnow = !snowBuckets[0].length
    || Math.abs(width - lastSnowWidth) > 2
    || Math.abs(height - lastSnowHeight) > 120;
  if (shouldRebuildSnow) {
    lastSnowWidth = width;
    lastSnowHeight = height;
    snowBuckets = [[], [], []];
    const snowCount = reducedMotion.matches ? 40 : Math.min(130, Math.round(width / 10));
    for (let i = 0; i < snowCount; i++) {
      const bucket = i % SNOW_ALPHAS.length;
      snowBuckets[bucket].push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: .5 + Math.random() * 1.6,
        speed: 9 + Math.random() * 23,
        drift: Math.random() * TAU
      });
    }
  }

  const isMobile = width < 600;
  if (!particles.length || lastParticleMobile !== isMobile) {
    lastParticleMobile = isMobile;
    createParticles();
  }
  buildStaticLayers();
  if (reducedMotion.matches) render(performance.now());
}

function drawSnow(delta, time) {
  const animate = !reducedMotion.matches;
  const driftPhase = time * .0003;
  ctx.fillStyle = "#e8efe6";
  for (let b = 0; b < snowBuckets.length; b++) {
    const bucket = snowBuckets[b];
    if (!bucket.length) continue;
    ctx.globalAlpha = SNOW_ALPHAS[b];
    ctx.beginPath();
    for (let i = 0; i < bucket.length; i++) {
      const flake = bucket[i];
      if (animate) {
        flake.y += flake.speed * delta;
        flake.x += Math.sin(driftPhase + flake.drift) * delta * 7;
        if (flake.y > height + 4) { flake.y = -4; flake.x = Math.random() * width; }
        if (flake.x < -4) flake.x = width + 4;
        if (flake.x > width + 4) flake.x = -4;
      }
      ctx.moveTo(flake.x + flake.size, flake.y);
      ctx.arc(flake.x, flake.y, flake.size, 0, TAU);
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawScene(time, delta) {
  const layout = sceneLayout();
  const elapsed = (time - startedAt) / 1000;
  const progress = reducedMotion.matches ? 1 : Math.min(1, Math.max(0, (elapsed - .3) / 4.4));
  if (!formed && progress === 1) {
    formed = true;
    document.body.classList.add("formed");
  }
  const propsOpacity = reducedMotion.matches ? 1 : Math.max(0, Math.min(1, (elapsed - 2.8) / 2));

  if (propsOpacity > 0 && backStaticCanvas) {
    ctx.globalAlpha = propsOpacity;
    ctx.drawImage(backStaticCanvas, 0, 0, width, height);
  }

  if (!reducedMotion.matches) rotation += delta * .19 * progress;
  const cosine = Math.cos(rotation);
  const sine = Math.sin(rotation);
  const fadeIn = Math.min(1, elapsed * 1.5);
  const baseY = layout.floor - layout.treeHeight;
  const centerY = layout.floor - layout.treeHeight * .5;

  for (let i = 0; i < particles.length; i++) {
    const particle = particles[i];
    const local = Math.max(0, Math.min(1, (progress - particle.delay) / (1 - particle.delay)));
    const inv = 1 - local;
    const ease = 1 - inv * inv * inv;
    const invEase = 1 - ease;
    const z = particle.x * sine + particle.z * cosine;
    const perspective = 1 + z * .13;
    const slot = projected[i];
    slot.particle = particle;
    slot.z = z;
    slot.x = layout.x + (particle.x * cosine - particle.z * sine) * layout.radius * perspective * ease + particle.scatterX * width * invEase;
    slot.y = (baseY + particle.y * layout.treeHeight) * ease + (centerY + particle.scatterY * height) * invEase;
    slot.alpha = (.3 + (z + 1) * .3) * fadeIn;
    slot.scale = perspective;
  }

  projected.sort((a, b) => a.z - b.z);

  const textScale = Math.max(.62, Math.min(1.15, Math.min(layout.treeHeight / 350, layout.radius / 145)));
  const scaleFactor = textScale / BASE_FONT_SIZE;
  const flicker = progress < .8;
  const flickerTick = flicker ? Math.floor(time / 120) : 0;

  for (let i = 0; i < projected.length; i++) {
    const point = projected[i];
    if (point.alpha <= 0) continue;
    const particle = point.particle;
    const glyph = flicker && particle.text.length === 1
      ? symbols[(flickerTick + Math.floor(particle.twinkle * 10)) % symbols.length]
      : particle.text;
    const sprite = particle.colorMap.get(glyph);
    if (!sprite) continue;
    const drawScale = particle.size * point.scale * scaleFactor;
    const drawW = sprite.sw * drawScale;
    const drawH = sprite.sh * drawScale;
    ctx.globalAlpha = point.alpha;
    ctx.drawImage(atlasCanvas, sprite.sx, sprite.sy, sprite.sw, sprite.sh, point.x - drawW * .5, point.y - drawH * .5, drawW, drawH);
  }

  if (propsOpacity > 0) {
    const starX = layout.x;
    const starY = layout.floor - layout.treeHeight - 17;
    const half = starSpriteSize * .5;
    const pulse = reducedMotion.matches ? .85 : .72 + .28 * Math.sin(time * .0015);
    ctx.globalAlpha = propsOpacity * pulse;
    ctx.drawImage(starGlowCanvas, starX - half, starY - half, starSpriteSize, starSpriteSize);
    ctx.globalAlpha = propsOpacity;
    ctx.drawImage(starCoreCanvas, starX - half, starY - half, starSpriteSize, starSpriteSize);
    ctx.drawImage(frontStaticCanvas, 0, 0, width, height);
  }
  ctx.globalAlpha = 1;
}

function render(time) {
  if (!reducedMotion.matches) {
    if (lastRender && time - lastRender < FRAME_INTERVAL) {
      frameId = requestAnimationFrame(render);
      return;
    }
    lastRender = time;
  }
  const delta = Math.min((time - lastFrame) / 1000 || 0, .05);
  lastFrame = time;
  ctx.clearRect(0, 0, width, height);
  if (opened) drawScene(time, delta);
  drawSnow(delta, time);
  if (!reducedMotion.matches) frameId = requestAnimationFrame(render);
}

const melody = [
  [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2],
  [76, 1], [79, 1], [72, 1.5], [74, .5], [76, 4],
  [77, 1], [77, 1], [77, 1.5], [77, .5], [77, 1], [76, 1], [76, 1], [76, .5], [76, .5],
  [76, 1], [74, 1], [74, 1], [76, 1], [74, 2], [79, 2],
  [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2],
  [76, 1], [79, 1], [72, 1.5], [74, .5], [76, 4],
  [77, 1], [77, 1], [77, 1.5], [77, .5], [77, 1], [76, 1], [76, 1], [76, .5], [76, .5],
  [79, 1], [79, 1], [77, 1], [74, 1], [72, 4], [0, 4]
];

function playBell(note, when, duration) {
  const frequency = 440 * Math.pow(2, (note - 69) / 12);
  for (const [multiple, volume, decay] of [[1, .19, 1.5], [2, .055, .9], [3, .018, .45]]) {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency * multiple;
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(volume, when + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, when + Math.min(duration + .6, decay));
    oscillator.connect(gain);
    gain.connect(masterGain);
    oscillator.start(when);
    oscillator.stop(when + Math.min(duration + .65, decay + .05));
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }
}

function scheduleMusic() {
  while (musicOn && nextNoteTime < audioContext.currentTime + .2) {
    const [note, beats] = melody[noteIndex];
    const duration = beats * .36;
    if (note) playBell(note, nextNoteTime, duration);
    nextNoteTime += duration;
    noteIndex = (noteIndex + 1) % melody.length;
  }
}

function updateSoundButton() {
  soundButton.setAttribute("aria-pressed", String(musicOn));
  soundLabel.textContent = musicOn ? "Tắt nhạc" : audioFailed ? "Thử bật nhạc" : "Bật nhạc";
  soundButton.title = audioFailed ? "Trình duyệt chưa phát được âm thanh. Chạm để thử lại." : "Giai điệu Jingle Bells";
}

function stopMusic() {
  audioAttempt++;
  musicOn = false;
  clearInterval(musicTimer);
  if (audioContext && masterGain) masterGain.gain.setTargetAtTime(0, audioContext.currentTime, .05);
  updateSoundButton();
}

async function startMusic() {
  const attempt = ++audioAttempt;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error("Web Audio is unavailable");
    if (!audioContext) {
      audioContext = new AudioContextClass();
      masterGain = audioContext.createGain();
      masterGain.gain.value = 0;
      masterGain.connect(audioContext.destination);
    }
    await audioContext.resume();
    if (attempt !== audioAttempt || document.hidden) return;
    if (audioContext.state !== "running") throw new Error("Audio is suspended");
    audioFailed = false;
    musicOn = true;
    masterGain.gain.setTargetAtTime(.5, audioContext.currentTime, .12);
    nextNoteTime = audioContext.currentTime + .05;
    noteIndex = 0;
    clearInterval(musicTimer);
    scheduleMusic();
    musicTimer = setInterval(scheduleMusic, 100);
  } catch {
    if (attempt !== audioAttempt) return;
    audioFailed = true;
    stopMusic();
  }
  updateSoundButton();
}

function openCard() {
  if (opened) return;
  opened = true;
  formed = false;
  startedAt = performance.now();
  lastFrame = startedAt;
  lastRender = 0;
  rotation = 0;
  celebration.hidden = false;
  soundButton.hidden = false;
  invitation.inert = true;
  document.body.classList.add("opened");
  resize();
  soundButton.focus({ preventScroll: true });
  startMusic();
  setTimeout(() => { invitation.hidden = true; }, reducedMotion.matches ? 0 : 1000);
}

openButton.addEventListener("click", openCard);
soundButton.addEventListener("click", () => musicOn ? stopMusic() : startMusic());
document.querySelector("#replay").addEventListener("click", () => {
  startedAt = performance.now();
  lastFrame = startedAt;
  lastRender = 0;
  rotation = 0;
  formed = false;
  document.body.classList.remove("formed");
  createParticles();
  if (reducedMotion.matches) render(startedAt);
});
window.addEventListener("resize", resize);
reducedMotion.addEventListener("change", () => {
  cancelAnimationFrame(frameId);
  resize();
  if (!reducedMotion.matches) {
    lastFrame = performance.now();
    lastRender = 0;
    frameId = requestAnimationFrame(render);
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    cancelAnimationFrame(frameId);
    stopMusic();
  } else {
    cancelAnimationFrame(frameId);
    lastFrame = performance.now();
    lastRender = 0;
    if (reducedMotion.matches) {
      render(lastFrame);
    } else {
      frameId = requestAnimationFrame(render);
    }
  }
});

applyGreeting();
resize();
if (!reducedMotion.matches) frameId = requestAnimationFrame(render);
