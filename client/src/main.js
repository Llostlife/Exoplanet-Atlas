import "./style.css";
import "@fontsource-variable/inter";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { scaleLog, scaleLinear, rgb } from "d3";
import { createPlanets } from "./planets3d.js";

gsap.registerPlugin(ScrollTrigger);

const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");
let planets3d = { render() {}, resize() {}, setScene() {} };
try {
  planets3d = createPlanets(document.getElementById("planets"));
} catch (error) {
  console.warn("3D planets skipped:", error);
}
const FONT = "'Inter Variable', system-ui, sans-serif";
const source = import.meta.env.DEV
  ? { planets: "/api/planets", zones: "/api/zones" }
  : { planets: import.meta.env.BASE_URL + "data/planets.json", zones: import.meta.env.BASE_URL + "data/zones.json" };

const FEATURED_HOST = "TRAPPIST-1";
const DAYS_PER_SECOND = 0.6;
const FULL_LABELS = true;
const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

let w = 0;
let h = 0;
let dots = [];
let alphas = { timeline: 1, period: 0, habitable: 0, orbit: 0 };
let hovered = null;
let orbitInfo = null;
let clock = 0;
const progress = { t: 0 };
const mouse = { x: -1, y: -1, active: false };
const tip = document.getElementById("tip");
const grid = { cols: 1, cell: 4 };

const colors = {
  "Transit": "#5cc8ff",
  "Radial Velocity": "#ffb454",
  "Microlensing": "#b58cff",
  "Imaging": "#6ee7a0",
  "Other": "#ff6b8b"
};
const methodOrder = Object.keys(colors);
const groups = Object.fromEntries(methodOrder.map(m => [m, []]));

const HZ = { outer: 0.36, inner: 1.1 };
const worlds = [
  { name: "Mars", flux: 0.43, radius: 0.53 },
  { name: "Earth", flux: 1, radius: 1 },
  { name: "Venus", flux: 1.9, radius: 0.95 }
];

const xTimeline = scaleLinear().domain([1991.5, 2026.5]);
const xPeriod = scaleLog().domain([0.1, 1e5]).clamp(true);
const xFlux = scaleLog().domain([0.001, 1e4]).clamp(true);
const yRadius = scaleLog().domain([0.3, 30]).clamp(true);
const yCount = c => h - 60 - (c / grid.cols) * grid.cell;
const starColor = scaleLinear()
  .domain([2500, 4000, 5800, 7500])
  .range(["#ff6a3d", "#ffb347", "#fff1c1", "#cfe3ff"])
  .clamp(true);

const scenes = ["timeline", "period", "habitable", "orbit"];
const orbitStart = (scenes.length - 2) / (scenes.length - 1);

const sceneNames = {
  timeline: "Discovery timeline",
  period: "Size vs orbit",
  habitable: "Habitable zone",
  orbit: FEATURED_HOST + " system"
};
const nav = document.getElementById("progress");
const stars = document.getElementById("stars");
const hint = document.getElementById("hint");
const baseTitle = document.title;
nav.innerHTML = scenes
  .map((s, i) => `<button type="button" data-scene="${i}" aria-label="${sceneNames[s]}"><span>${sceneNames[s]}</span></button>`)
  .join("");
nav.addEventListener("click", e => {
  const button = e.target.closest("button");
  if (!button) return;
  window.scrollTo({ top: Number(button.dataset.scene) * 2 * window.innerHeight, behavior: "smooth" });
});
let activeScene = -1;

function updateNav(t) {
  const i = Math.round(t * (scenes.length - 1));
  if (i === activeScene) return;
  activeScene = i;
  document.title = i === 0 ? baseTitle : sceneNames[scenes[i]] + " \u00b7 Exoplanet Atlas";
  nav.querySelectorAll("button").forEach((b, k) => {
    b.classList.toggle("active", k === i);
    b.setAttribute("aria-current", k === i ? "true" : "false");
  });
}

const shortNumber = n => (n >= 1000 ? n / 1000 + "k" : String(n));

const axes = {
  timeline: {
    xScale: xTimeline, xTicks: [1995, 2000, 2005, 2010, 2015, 2020, 2025], xFormat: String, xTitle: "Discovery year",
    yScale: yCount, yTicks: [100, 250, 500, 1000, 1500], yFormat: String, yTitle: "Planets discovered per year"
  },
  period: {
    xScale: xPeriod, xTicks: [0.1, 1, 10, 100, 1000, 1e4, 1e5], xFormat: shortNumber, xTitle: "Orbital period (days)",
    yScale: yRadius, yTicks: [0.5, 1, 2, 5, 10, 20], yFormat: String, yTitle: "Planet radius (Earth = 1)"
  },
  habitable: {
    xScale: xFlux, xTicks: [0.001, 0.01, 0.1, 1, 10, 100, 1000, 1e4], xFormat: shortNumber, xTitle: "Starlight received (Earth = 1)",
    yScale: yRadius, yTicks: [0.5, 1, 2, 5, 10, 20], yFormat: String, yTitle: "Planet radius (Earth = 1)",
    under(alpha) {
      const x1 = xFlux(HZ.outer);
      const x2 = xFlux(HZ.inner);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(110, 231, 160, 0.10)";
      ctx.fillRect(x1, 40, x2 - x1, h - 100);
      ctx.strokeStyle = "rgba(110, 231, 160, 0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x1, 40);
      ctx.lineTo(x1, h - 60);
      ctx.moveTo(x2, 40);
      ctx.lineTo(x2, h - 60);
      ctx.stroke();
      ctx.textBaseline = "top";
      ctx.fillStyle = "#6ee7a0";
      ctx.textAlign = "center";
      ctx.fillText("habitable zone", (x1 + x2) / 2, 48);
      ctx.fillStyle = "#8a93b2";
      ctx.textAlign = "right";
      ctx.fillText("too cold", x1 - 8, 48);
      ctx.textAlign = "left";
      ctx.fillText("too hot", x2 + 8, 48);
    },
    over(alpha) {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = "#ffffff";
      ctx.fillStyle = "#ffffff";
      ctx.lineWidth = 1.2;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      for (const world of worlds) {
        const x = xFlux(world.flux);
        const y = yRadius(world.radius);
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillText(world.name, x, y - 9);
      }
    }
  },
  orbit: {
    under(alpha) {
      if (!orbitInfo) return;
      const { cx, cy, zoneInner, zoneOuter, system, teff } = orbitInfo;
      ctx.globalAlpha = alpha;
      if (zoneOuter > 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, zoneOuter, 0, Math.PI * 2);
        ctx.arc(cx, cy, zoneInner, 0, Math.PI * 2, true);
        ctx.fillStyle = "rgba(110, 231, 160, 0.10)";
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(138, 147, 178, 0.28)";
      ctx.lineWidth = 1;
      for (const d of system) {
        ctx.beginPath();
        ctx.arc(cx, cy, d.orbit.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      const color = starColor(teff || 5800);
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 48);
      glow.addColorStop(0, color);
      glow.addColorStop(0.2, color);
      glow.addColorStop(1, rgb(color).copy({ opacity: 0 }).formatRgb());
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.fill();
    },
    over(alpha) {
      if (!orbitInfo) return;
      const { system, cx, cy, unit, earthX } = orbitInfo;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#c9d0e8";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      for (const d of system) ctx.fillText(FULL_LABELS ? d.planet.name : d.planet.name.split(" ").pop(), d.x, d.y - d.r - 5);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(earthX, cy, unit, 0, Math.PI * 2);
      ctx.stroke();
      ctx.textBaseline = "top";
      ctx.fillText("Earth, for scale", earthX, cy + unit + 8);
      ctx.fillStyle = "#8a93b2";
      ctx.fillText(FEATURED_HOST + " system. Planet sizes are to scale, the star and orbits are not. 1 second = " + DAYS_PER_SECOND + " days", cx, h - 28);
    }
  }
};

const clamp01 = x => Math.min(1, Math.max(0, x));
const ease = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

function placeTimeline() {
  const left = 60;
  const right = w - 40;
  const top = 40;
  const bottom = h - 60;
  const slot = (right - left) / 35;
  const byYear = new Map();
  for (const d of dots) {
    if (!byYear.has(d.planet.year)) byYear.set(d.planet.year, []);
    byYear.get(d.planet.year).push(d);
  }
  const tallest = Math.max(...[...byYear.values()].map(list => list.length));
  let cell = 6;
  let cols = 1;
  for (; cell > 0.8; cell -= 0.1) {
    cols = Math.max(1, Math.floor((slot * 0.85) / cell));
    if (Math.ceil(tallest / cols) * cell <= bottom - top) break;
  }
  grid.cols = cols;
  grid.cell = cell;
  const r = Math.min(2.6, cell * 0.42);
  for (const [year, list] of byYear) {
    list.sort((a, b) => methodOrder.indexOf(a.planet.method_group) - methodOrder.indexOf(b.planet.method_group));
    const x0 = xTimeline(year) - (cols * cell) / 2;
    list.forEach((d, k) => {
      d.pos.timeline = {
        x: x0 + ((k % cols) + 0.5) * cell,
        y: bottom - (Math.floor(k / cols) + 0.5) * cell,
        r,
        ring: 0
      };
    });
  }
}

function placePeriod() {
  for (const d of dots) {
    const p = d.planet;
    d.pos.period = p.period_days > 0 && p.radius_earth > 0
      ? { x: xPeriod(p.period_days), y: yRadius(p.radius_earth), r: 2, ring: 0 }
      : null;
  }
}

function placeHabitable() {
  for (const d of dots) {
    const p = d.planet;
    const inZone = p.zone === "habitable";
    d.pos.habitable = p.insolation_earth > 0 && p.radius_earth > 0
      ? { x: xFlux(p.insolation_earth), y: yRadius(p.radius_earth), r: inZone ? 3.2 : 1.6, ring: inZone ? 1 : 0 }
      : null;
  }
}

function placeOrbit() {
  for (const d of dots) d.pos.orbit = null;
  orbitInfo = null;
  const system = dots.filter(d => d.planet.host === FEATURED_HOST && d.planet.semi_major_au > 0 && d.planet.period_days > 0);
  if (!system.length) return;
  const maxA = Math.max(...system.map(d => d.planet.semi_major_au));
  const pxPerAU = (0.42 * Math.min(w, h)) / maxA;
  const unit = Math.min(6, 22 / Math.max(...system.map(d => d.planet.radius_earth || 1)));
  const lums = system
    .filter(d => d.planet.insolation_earth > 0)
    .map(d => d.planet.insolation_earth * d.planet.semi_major_au ** 2)
    .sort((a, b) => a - b);
  const lum = lums.length ? lums[Math.floor(lums.length / 2)] : 0;
  const cx = w * 0.62;
  orbitInfo = {
    system,
    unit,
    cx,
    cy: h * 0.5,
    earthX: Math.min(cx + maxA * pxPerAU + 56, w - 90),
    teff: system[0].planet.star_teff_k,
    zoneInner: lum ? Math.sqrt(lum / HZ.inner) * pxPerAU : 0,
    zoneOuter: lum ? Math.sqrt(lum / HZ.outer) * pxPerAU : 0
  };
  system.forEach((d, i) => {
    d.orbit = { radius: d.planet.semi_major_au * pxPerAU, phase: i * 2.4 };
    d.pos.orbit = {
      x: cx,
      y: orbitInfo.cy,
      r: unit * (d.planet.radius_earth || 1),
      ring: d.planet.zone === "habitable" ? 1 : 0
    };
  });
}

function updateOrbits() {
  if (!orbitInfo) return;
  for (const d of orbitInfo.system) {
    const angle = d.orbit.phase + (2 * Math.PI * clock * DAYS_PER_SECOND) / d.planet.period_days;
    d.pos.orbit.x = orbitInfo.cx + d.orbit.radius * Math.cos(angle);
    d.pos.orbit.y = orbitInfo.cy + d.orbit.radius * Math.sin(angle);
  }
}

const placers = { timeline: placeTimeline, period: placePeriod, habitable: placeHabitable, orbit: placeOrbit };

function layoutAll() {
  for (const s of scenes) placers[s]();
}

function drawSceneAxes(axis, alpha) {
  if (alpha < 0.01) return;
  axis.under?.(alpha);
  if (!axis.xScale) return;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "#8a93b2";
  ctx.strokeStyle = "rgba(138, 147, 178, 0.15)";
  ctx.lineWidth = 1;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const v of axis.yTicks) {
    const y = axis.yScale(v);
    if (y < 40 || y > h - 60) continue;
    ctx.beginPath();
    ctx.moveTo(60, y);
    ctx.lineTo(w - 40, y);
    ctx.stroke();
    ctx.fillText(axis.yFormat(v), 52, y);
  }
  ctx.save();
  ctx.translate(16, h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center";
  ctx.fillText(axis.yTitle, 0, 0);
  ctx.restore();
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const v of axis.xTicks) ctx.fillText(axis.xFormat(v), axis.xScale(v), h - 48);
  ctx.fillText(axis.xTitle, (60 + w - 40) / 2, h - 28);
}

function findHovered() {
  if (!mouse.active) return null;
  let best = null;
  let bestDist = Infinity;
  for (const d of dots) {
    if (d.r < 0.5) continue;
    const dx = d.x - mouse.x;
    const dy = d.y - mouse.y;
    const dist = dx * dx + dy * dy;
    const reach = Math.max(8, d.r + 4);
    if (dist < reach * reach && dist < bestDist) {
      best = d;
      bestDist = dist;
    }
  }
  return best;
}

function showTip() {
  canvas.style.cursor = hovered ? "pointer" : "default";
  if (!hovered) {
    tip.style.display = "none";
    return;
  }
  const p = hovered.planet;
  const lines = [[p.name, true], ["Star: " + p.host], ["Found " + p.year + " by " + p.method_group]];
  if (p.radius_earth) lines.push(["Radius: " + p.radius_earth.toFixed(2) + " Earths"]);
  if (p.period_days) lines.push(["Orbit: " + p.period_days.toLocaleString(undefined, { maximumFractionDigits: 1 }) + " days"]);
  if (p.insolation_earth) lines.push(["Starlight: " + Number(p.insolation_earth.toPrecision(3)).toLocaleString() + " x Earth"]);
  if (p.zone === "habitable") lines.push(["In the habitable zone"]);
  tip.replaceChildren(...lines.map(([text, bold]) => {
    const el = document.createElement(bold ? "b" : "div");
    el.textContent = text;
    return el;
  }));
  tip.style.display = "block";
  const x = Math.min(mouse.x + 16, w - tip.offsetWidth - 8);
  const y = Math.min(mouse.y + 16, h - tip.offsetHeight - 8);
  tip.style.transform = "translate(" + x + "px, " + y + "px)";
}

function draw() {
  ctx.clearRect(0, 0, w, h);
  ctx.font = "12px " + FONT;
  for (const s of scenes) drawSceneAxes(axes[s], alphas[s]);
  ctx.globalAlpha = 0.7;
  for (const method of methodOrder) {
    ctx.fillStyle = colors[method];
    for (const d of groups[method]) {
      if (d.r < 0.05) continue;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.strokeStyle = "#c8ffd9";
  ctx.lineWidth = 1;
  for (const d of dots) {
    if (d.ring < 0.05) continue;
    ctx.globalAlpha = d.ring * 0.9;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r + 2.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const s of scenes) {
    if (alphas[s] >= 0.01) axes[s].over?.(alphas[s]);
  }
  if (hovered) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(hovered.x, hovered.y, hovered.r + 3, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function render(t) {
  updateNav(t);
  updateOrbits();
  const f = t * (scenes.length - 1);
  const i = Math.min(Math.floor(f), scenes.length - 2);
  const p = clamp01((f - i - 0.25) / 0.5);
  const e = ease(p);
  const from = scenes[i];
  const to = scenes[i + 1];
  planets3d.setScene(from, to, e, t);
  for (const d of dots) {
    const pa = d.pos[from];
    const pb = d.pos[to];
    if (!pa && !pb) {
      d.r = 0;
      d.ring = 0;
      continue;
    }
    const a = pa ?? { x: pb.x, y: pb.y, r: 0, ring: 0 };
    const b = pb ?? { x: pa.x, y: pa.y, r: 0, ring: 0 };
    d.x = a.x + (b.x - a.x) * e;
    d.y = a.y + (b.y - a.y) * e;
    d.r = a.r + (b.r - a.r) * e;
    d.ring = a.ring + (b.ring - a.ring) * e;
  }
  alphas = Object.fromEntries(scenes.map(s => [s, 0]));
  alphas[from] = 1 - clamp01(p / 0.4);
  alphas[to] = clamp01((p - 0.6) / 0.4);
  stars.style.opacity = alphas.orbit * 0.6;
  hint.classList.toggle("gone", t > 0.01);
  hovered = findHovered();
  draw();
  showTip();
}

function resize() {
  const dpr = window.devicePixelRatio || 1;
  w = window.innerWidth;
  h = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = w + "px";
  canvas.style.height = h + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  xTimeline.range([60, w - 40]);
  xPeriod.range([60, w - 40]);
  xFlux.range([60, w - 40]);
  yRadius.range([h - 60, 40]);
  planets3d.resize();
  layoutAll();
  render(progress.t);
}

async function main() {
  const res = await fetch(source.planets);
  const planets = await res.json();
  dots = planets.map(p => ({ planet: p, x: 0, y: 0, r: 0, ring: 0, pos: {} }));
  for (const d of dots) groups[d.planet.method_group]?.push(d);
  layoutAll();
  render(progress.t);
   const zones = await (await fetch(source.zones)).json();
  const habitable = zones.find(z => z.zone === "habitable");
  document.getElementById("hz-count").textContent = habitable ? habitable.count : "many";
}

document.getElementById("legend").innerHTML = Object.entries(colors)
  .map(([method, color]) => `<div><i style="background:${color}"></i>${method}</div>`)
  .join("");

gsap.to(progress, {
  t: 1,
  ease: "none",
  scrollTrigger: { trigger: "#story", start: "top top", end: "bottom bottom", scrub: 0.8 },
  onUpdate: () => render(progress.t)
});

gsap.ticker.add(time => {
  if (!reduceMotion) clock = time;
  if (progress.t > orbitStart) render(progress.t);
  planets3d.render(time, reduceMotion);
});

window.addEventListener("pointermove", e => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.active = !e.target.closest(".card, #legend, #progress");
  render(progress.t);
});
document.documentElement.addEventListener("mouseleave", () => {
  mouse.active = false;
  render(progress.t);
});

document.fonts?.load("12px 'Inter Variable'").then(() => render(progress.t));

document.getElementById("top").addEventListener("click", e => {
  e.preventDefault();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

resize();
window.addEventListener("resize", resize);
main();