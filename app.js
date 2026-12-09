"use strict";

const CONFIG = {
  greetingTitle: "Giáng sinh an lành nhé, NA!",
  greetingLines: [
    "Chúc NA một mùa Giáng sinh thật ấm áp,",
    "luôn rạng rỡ, bình an và thật nhiều niềm vui."
  ]
};

const canvas = document.querySelector("#winter");
const ctx = canvas.getContext("2d");
const invitation = document.querySelector("#invitation");
const celebration = document.querySelector("#celebration");
const openButton = document.querySelector("#open-card");
const soundButton = document.querySelector("#sound");
const soundLabel = document.querySelector("#sound-label");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const TAU = Math.PI * 2;
const symbols = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789*+✧";
const treeColors = ["#91c8a2", "#b6d9b3", "#5d9d79", "#d5d8ad", "#70ad8b"];
let width = 0;
let height = 0;
let snow = [];
let particles = [];
let opened = false;
let startedAt = 0;
let lastFrame = 0;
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

function resize() {
  width = window.innerWidth;
  height = Math.max(window.innerHeight, opened ? 740 : 0);
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  canvas.style.height = `${height}px`;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  snow = Array.from({ length: reducedMotion.matches ? 40 : Math.min(150, Math.round(width / 9)) }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    size: .5 + Math.random() * 1.6,
    speed: 9 + Math.random() * 23,
    drift: Math.random() * TAU,
    alpha: .15 + Math.random() * .5
  }));
  if (!particles.length) createParticles();
}

function createParticles() {
  particles = Array.from({ length: width < 600 ? 580 : 950 }, (_, index) => {
    const level = Math.sqrt(Math.random());
    const angle = Math.random() * TAU;
    const radius = level * (.84 + .16 * Math.sin(level * 10 * Math.PI));
    const text = index === 0 ? "NA" : index % 61 === 0 ? "merry christmas" : index % 37 === 0 ? "christmas" : symbols[Math.floor(Math.random() * symbols.length)];
    return {
      x: Math.cos(angle) * radius,
      y: level,
      z: Math.sin(angle) * radius,
      scatterX: Math.random() * 1.5 - .75,
      scatterY: Math.random() * 1.2 - .6,
      text,
      size: text === "NA" ? 11 : text.length > 1 ? 8 : 7 + Math.random() * 5,
      delay: Math.random() * .32,
      color: index === 0 ? "#f2ce86" : treeColors[index % treeColors.length],
      twinkle: Math.random() * TAU
    };
  });
}

function sceneLayout() {
  const floor = height * .695;
  const treeHeight = Math.min(height * .425, 440);
  const radius = Math.min(width * .245, treeHeight * .43);
  return { x: width * (width < 600 ? .435 : .46), floor, treeHeight, radius };
}

function ellipse(x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

function drawSnow(delta, time) {
  for (const flake of snow) {
    if (!reducedMotion.matches) {
      flake.y += flake.speed * delta;
      flake.x += Math.sin(time * .0003 + flake.drift) * delta * 7;
      if (flake.y > height + 4) { flake.y = -4; flake.x = Math.random() * width; }
      if (flake.x < -4) flake.x = width + 4;
      if (flake.x > width + 4) flake.x = -4;
    }
    ctx.globalAlpha = flake.alpha;
    ellipse(flake.x, flake.y, flake.size, flake.size, "#e8efe6");
  }
  ctx.globalAlpha = 1;
}

function drawStar(x, y, size, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowBlur = reducedMotion.matches ? 15 : 18 + Math.sin(time * .0015) * 6;
  ctx.shadowColor = "#e7c372";
  ctx.fillStyle = "#f5df9b";
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 ? size * .43 : size;
    const angle = i * Math.PI / 5 - Math.PI / 2;
    ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#e7c37266";
  ctx.lineWidth = .6;
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * size * 1.7, Math.sin(angle) * size * 1.7);
    ctx.lineTo(Math.cos(angle) * size * 2.2, Math.sin(angle) * size * 2.2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGift(x, y, size, color, ribbon, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ellipse(0, 2, size * .7, 4, "#0008");
  ctx.fillStyle = color;
  ctx.fillRect(-size / 2, -size * .83, size, size * .83);
  ctx.fillStyle = "#0003";
  ctx.fillRect(size * .25, -size * .83, size * .25, size * .83);
  ctx.fillStyle = ribbon;
  ctx.fillRect(-size * .07, -size * .86, size * .14, size * .86);
  ctx.fillRect(-size / 2, -size * .43, size, size * .1);
  ctx.fillStyle = color;
  ctx.fillRect(-size * .55, -size * .91, size * 1.1, size * .13);
  ctx.fillStyle = ribbon;
  ctx.fillRect(-size * .07, -size * .92, size * .14, size * .15);
  ctx.strokeStyle = ribbon;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(0, -size * .91);
  ctx.bezierCurveTo(-size * .65, -size * 1.4, -size * .4, -size * .63, 0, -size * .91);
  ctx.bezierCurveTo(size * .65, -size * 1.4, size * .4, -size * .63, 0, -size * .91);
  ctx.stroke();
  ctx.restore();
}

function drawSnowman(layout) {
  const size = Math.min(35, width * .066);
  const x = layout.x + layout.radius + size * 1.9;
  const y = layout.floor + 5;
  ctx.save();
  ctx.translate(x, y);
  ellipse(0, 4, size * 1.2, 4, "#dce9df17");
  ctx.strokeStyle = "#82705b";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * size * .6, -size * 1.5);
    ctx.lineTo(side * size * 1.3, -size * 2.1);
    ctx.lineTo(side * size * 1.5, -size * 2.55);
    ctx.moveTo(side * size * 1.3, -size * 2.1);
    ctx.lineTo(side * size * 1.65, -size * 2.15);
    ctx.stroke();
  }
  const body = ctx.createRadialGradient(-size * .35, -size * 1.2, 2, 0, -size, size * 1.4);
  body.addColorStop(0, "#f3f0e4");
  body.addColorStop(1, "#9eafa7");
  ellipse(0, -size * .94, size, size * 1.08, body);
  ellipse(0, -size * 2.14, size * .75, size * .8, body);
  ellipse(0, -size * 3.16, size * .59, size * .61, "#e5e9de");
  ctx.fillStyle = "#7d3636";
  ctx.beginPath();
  ctx.roundRect(-size * .65, -size * 2.78, size * 1.26, size * .26, size * .08);
  ctx.fill();
  ctx.fillRect(size * .2, -size * 2.65, size * .25, size * .8);
  ctx.fillStyle = "#ad5b50";
  ctx.fillRect(size * .23, -size * 2.05, size * .19, size * .07);
  ctx.fillStyle = "#263a35";
  ctx.fillRect(-size * .44, -size * 4.1, size * .88, size * .72);
  ctx.fillRect(-size * .72, -size * 3.48, size * 1.44, size * .13);
  ctx.fillStyle = "#a34e43";
  ctx.fillRect(-size * .44, -size * 3.62, size * .88, size * .15);
  for (const side of [-1, 1]) ellipse(side * size * .2, -size * 3.2, size * .045, size * .05, "#26332d");
  ctx.fillStyle = "#d29256";
  ctx.beginPath();
  ctx.moveTo(-size * .03, -size * 3.12);
  ctx.lineTo(-size * .03, -size * 2.98);
  ctx.lineTo(size * .43, -size * 3.04);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 4; i++) ellipse((- .18 + i * .12) * size, (-2.89 + Math.sin(i / 3 * Math.PI) * .05) * size, size * .018, size * .018, "#425047");
  for (let i = 0; i < 3; i++) ellipse(0, (-2.15 + i * .48) * size, size * .055, size * .055, "#34463d");
  ctx.restore();
}

function drawScene(time, delta) {
  const layout = sceneLayout();
  const elapsed = (time - startedAt) / 1000;
  const progress = reducedMotion.matches ? 1 : Math.min(1, Math.max(0, (elapsed - .3) / 4.4));
  if (progress === 1) document.body.classList.add("formed");
  const propsOpacity = reducedMotion.matches ? 1 : Math.max(0, Math.min(1, (elapsed - 2.8) / 2));
  const ground = ctx.createRadialGradient(layout.x, layout.floor, 0, layout.x, layout.floor, layout.radius * 2.1);
  ground.addColorStop(0, `rgba(111, 151, 122, ${.09 * propsOpacity})`);
  ground.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = ground;
  ctx.fillRect(0, layout.floor - layout.radius, width, layout.radius * 2);
  ctx.save();
  ctx.globalAlpha = propsOpacity;
  ellipse(layout.x + layout.radius * .35, layout.floor + 12, layout.radius * 1.65, 11, "#c8dedb09");
  ctx.fillStyle = "#594c31";
  ctx.fillRect(layout.x - 6, layout.floor - 20, 12, 23);
  drawSnowman(layout);
  ctx.restore();
  if (!reducedMotion.matches) rotation += delta * .19 * progress;
  const cosine = Math.cos(rotation);
  const sine = Math.sin(rotation);
  const projected = particles.map(particle => {
    const local = Math.max(0, Math.min(1, (progress - particle.delay) / (1 - particle.delay)));
    const ease = 1 - Math.pow(1 - local, 3);
    const z = particle.x * sine + particle.z * cosine;
    const perspective = 1 + z * .13;
    return {
      particle,
      z,
      x: layout.x + (particle.x * cosine - particle.z * sine) * layout.radius * perspective * ease + particle.scatterX * width * (1 - ease),
      y: (layout.floor - layout.treeHeight + particle.y * layout.treeHeight) * ease + (height * .5 + particle.scatterY * height) * (1 - ease),
      alpha: (.3 + (z + 1) * .3) * Math.min(1, elapsed * 1.5),
      scale: perspective
    };
  }).sort((a, b) => a.z - b.z);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const textScale = Math.max(.8, Math.min(1.15, layout.treeHeight / 350));
  for (const point of projected) {
    const particle = point.particle;
    ctx.globalAlpha = Math.max(0, point.alpha);
    ctx.fillStyle = particle.color;
    ctx.font = `${particle.text.length > 1 ? "italic " : ""}${particle.size * point.scale * textScale}px ${particle.text.length > 1 ? "Georgia" : "monospace"}`;
    const glyph = progress < .8 && particle.text.length === 1 ? symbols[(Math.floor(time / 120 + particle.twinkle * 10)) % symbols.length] : particle.text;
    ctx.fillText(glyph, point.x, point.y);
  }
  ctx.globalAlpha = propsOpacity;
  drawStar(layout.x, layout.floor - layout.treeHeight - 17, width < 600 ? 11 : 14, time);
  const giftSize = Math.min(43, width * .083);
  drawGift(layout.x - giftSize * 1.5, layout.floor + 13, giftSize * .9, "#345849", "#c5ac73", -.08);
  drawGift(layout.x + giftSize * .85, layout.floor + 10, giftSize * .84, "#c8b88e", "#f0e4c8", .08);
  drawGift(layout.x + giftSize * .05, layout.floor + 26, giftSize * 1.12, "#8d3e3e", "#d5b77a", -.04);
  drawGift(layout.x + giftSize * 1.9, layout.floor + 24, giftSize * .64, "#547765", "#ddc9a0", .06);
  ctx.globalAlpha = 1;
}

function render(time) {
  const delta = Math.min((time - lastFrame) / 1000 || 0, .05);
  lastFrame = time;
  ctx.clearRect(0, 0, width, height);
  if (opened) drawScene(time, delta);
  drawSnow(delta, time);
  frameId = requestAnimationFrame(render);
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
  startedAt = performance.now();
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
  rotation = 0;
  document.body.classList.remove("formed");
  createParticles();
});
window.addEventListener("resize", resize);
reducedMotion.addEventListener("change", resize);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    cancelAnimationFrame(frameId);
    stopMusic();
  } else {
    lastFrame = performance.now();
    frameId = requestAnimationFrame(render);
  }
});

applyGreeting();
resize();
frameId = requestAnimationFrame(render);
