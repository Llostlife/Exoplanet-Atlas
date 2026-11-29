import "./style.css";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { scaleLog, scaleLinear } from "d3";

gsap.registerPlugin(ScrollTrigger);

const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");

let w = 0;
let h = 0;
let dots = [];
let alphas = { timeline: 1, period: 0, habitable: 0 };
let hovered = null;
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

const scenes = ["timeline", "period", "habitable"];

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

const placers = { timeline: placeTimeline, period: placePeriod, habitable: placeHabitable };

function layoutAll() {
  for (const s of scenes) placers[s]();
}

function drawSceneAxes(axis, alpha) {
  if (alpha < 0.01) return;
  axis.under?.(alpha);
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
  ctx.font = "12px system-ui, sans-serif";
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
  const f = t * (scenes.length - 1);
  const i = Math.min(Math.floor(f), scenes.length - 2);
  const p = clamp01((f - i - 0.25) / 0.5);
  const e = ease(p);
  const from = scenes[i];
  const to = scenes[i + 1];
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
  layoutAll();
  render(progress.t);
}

async function main() {
  const res = await fetch("/api/planets");
  const planets = await res.json();
  dots = planets.map(p => ({ planet: p, x: 0, y: 0, r: 0, ring: 0, pos: {} }));
  for (const d of dots) groups[d.planet.method_group]?.push(d);
  layoutAll();
  render(progress.t);
  const zones = await (await fetch("/api/zones")).json();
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

window.addEventListener("pointermove", e => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.active = !e.target.closest(".card, #legend");
  render(progress.t);
});
document.documentElement.addEventListener("mouseleave", () => {
  mouse.active = false;
  render(progress.t);
});

resize();
window.addEventListener("resize", resize);
main();