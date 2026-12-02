// Fig 1 · How the audience builder filters companies.
// A sorting rail: company tokens feed from a magazine, pass four reader bridges
// (country, category, size, revenue) and are diverted into reject bins when they
// fail a gate. The logic mirrors buildBusinessFilters() in src/lib/business.ts.
//
//   node docs/figures/company-filter/build.mjs [--light]
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../../.claude/skills/anatomy/kit/iso-kit.mjs";
import { kitScript } from "../../../.claude/skills/anatomy/scripts/inline-kit.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";

const WIDTH = 720;
const HEIGHT = 420;

// ---------------------------------------------------------------- the model
// Filter groups, in the order the panel shows them. Values come from
// src/types/filters.ts (size and revenue) and the panel's quick picks (country).
const GROUPS = [
  { id: "country", field: "country_code", values: ["us", "gb", "ca", "other"] },
  { id: "category", field: "google_category | naics_category", values: [] },
  { id: "size", field: "company_size", values: ["1-10", "11-50", "51-200", "201-500", "501-1000", "1001-5000", "5001+"] },
  { id: "revenue", field: "company_revenue", values: ["0-500K", "500K-1M", "1M-5M", "5M-10M", "10M-25M", "25M-75M", "75M-200M", "200M-500M", "500M-1B", "1B-10B", "10B-100B"] },
];
const GOOGLE = 4;
const NAICS = 4;
const N = 240;

// A fixed, seeded sample of companies so the gates have something true to sort.
function sample() {
  let seed = 0x5eed1234;
  const rand = () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = (weights) => {
    let r = rand() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r <= 0) return i; }
    return weights.length - 1;
  };
  return Array.from({ length: N }, () => [
    pick([55, 15, 10, 20]),
    pick([30, 30, 20, 20]),
    pick([25, 25, 25, 25]),
    pick([35, 30, 15, 8, 5, 5, 2]),
    pick([25, 15, 20, 10, 10, 7, 5, 3, 2, 2, 1]),
  ]);
}
const COMPANIES = sample();

// ---------------------------------------------------------------- the world
const PLATE = { x: -182, y: -54, w: 346, d: 110, r: 8 };
const PLATE_H = 12;
const FOOT_H = 5;

const RZ = 24; // rail floor top
const RY = -20; // token path
const RAIL_X0 = -174;
const RAIL_X1 = 102;
const TOKEN_R = 4.2;
const TOKEN_H = 3.6;
const WALL_H = 2.4;

const PIVOTS = [-108, -52, 4, 60]; // diverter pivot x per station
const PIVOT_Y = -27;
const ARM_L = 24;
const ARM_OPEN = (50 * Math.PI) / 180;
const SLIDE = TOKEN_R + 0.8; // token centre to arm centreline when it rides the arm
const ARM_U = [Math.cos(ARM_OPEN), Math.sin(ARM_OPEN)];
const ARM_N = [-Math.sin(ARM_OPEN), Math.cos(ARM_OPEN)];
const tAt = (y) => (y - PIVOT_Y - SLIDE * ARM_N[1]) / ARM_U[1];
const ARM_T0 = tAt(RY);
const ARM_T1 = tAt(-9);
const armPoint = (px, t) => [px + t * ARM_U[0] + SLIDE * ARM_N[0], PIVOT_Y + t * ARM_U[1] + SLIDE * ARM_N[1]];
const CONTACT = PIVOTS.map((px) => armPoint(px, ARM_T0)[0]);
const EXIT = PIVOTS.map((px) => armPoint(px, ARM_T1)[0]);
const READER = PIVOTS.map((px) => px - 15);
const BRIDGE = PIVOTS.map((px) => px - 20);

const BIN_Y = 12;
const BIN_D = 30;
const BIN_H = 16;
const BIN_W = 26;
const BINS = EXIT.map((cx) => ({ x: cx - BIN_W / 2, y: BIN_Y, w: BIN_W, d: BIN_D, r: 1.2 }));
const RACK = { x: 108, y: -40, w: 46, d: 34, r: 3 };
const RACK_H = 13;
const SLOTS = [];
for (let row = 0; row < 2; row++) for (let i = 0; i < 5; i++) SLOTS.push([114.5 + i * 8.5, -30 + row * 13]);
const TALLY = { x: 108, y: BIN_Y, w: 46, d: BIN_D, r: 1.2 };

const MAG = [-160, RY];
const MAG_Z0 = RZ + 4.4;
const MAG_Z1 = RZ + 44;
const GATE_X = -147;
const GATE_LIFT = 6.4;

const CROSS_Z = 54;
const KEY_Z = CROSS_Z + 4;
const KEY_UP = 2.2;
const KEY_DOWN = 0.7;
const CAT_BANKS = [[-42, -24], [-2, 16]]; // google, naics
const SHUTTER = { y0: -22, d: 18 };
const SHUTTER_AT = { park: 0, google: CAT_BANKS[0][0] - SHUTTER.y0, naics: CAT_BANKS[1][0] - SHUTTER.y0 };

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [MAG[0], MAG[1], MAG_Z1 + 2], [BRIDGE[1], -44, KEY_Z + 6], [BRIDGE[1] + 10, 20, KEY_Z + 6], [BRIDGE[0], -42, KEY_Z + 3]],
  WIDTH,
  HEIGHT,
  { pad: 26, azimuth: 58 },
);

const at = (point) => k.iso(point, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const slab = (plan, z, h, steps = 3, bevel = 0) => k.slabOf(plan, z, h, P, steps, bevel);
const depth = ([x, y, z = 0]) => k.depthOf([x, y, z], P);
const byDepth = (points) => [...points].sort((a, b) => depth(a) - depth(b));

// ---------------------------------------------------------------- parts
function plate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 22))) {
    out.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  // ruler strip along the front edge
  const strip = { x: -164, y: PLATE.y + PLATE.d - 13, w: 310, d: 6, r: 1 };
  out.push(S(slab(strip, 0, 0.6), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 4, 5, strip.y + 0.8, 0.6, [1.8, 3.4], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(D([at([strip.x + 2, strip.y + 3, 0.6]), at([strip.x + strip.w - 2, strip.y + 3, 0.6])], { size: 0.45 }));
  // label plate, front left
  const label = { x: -168, y: 14, w: 40, d: 22, r: 1.5 };
  out.push(S(slab(label, 0, 0.8, 4), { tone: "lo" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P, 4), { tone: "faint" }));
  out.push(L([0, 1, 2].map((i) => k.lineOnTop([label.x + 5, label.y + 6 + i * 5], [label.x + 5 + [28, 22, 14][i], label.y + 6 + i * 5], 0.8, P)).join(""), { tone: "lo", free: true }));
  out.push(D([at([label.x + label.w - 4, label.y + 4, 0.8]), at([label.x + label.w - 4, label.y + label.d - 4, 0.8])], { size: 0.45 }));
  return out.join("");
}

function legs() {
  const out = [];
  for (const lx of [-166, -84, -28, 30, 92]) {
    out.push(S(slab({ x: lx - 6, y: -29, w: 12, d: 18, r: 1 }, 0, 1.4), { tone: "lo" }));
    out.push(S(slab({ x: lx - 4, y: -26, w: 8, d: 12, r: 1 }, 1.4, RZ - 3 - 1.4, 3, 0.4), { tone: "mid" }));
    out.push(D([at([lx - 4.4, -27.5, 1.4]), at([lx + 4.4, -12.5, 1.4])], { size: 0.4 }));
  }
  return out.join("");
}

// magazine post behind the rail, with two arms that clamp the tube
function magazinePost() {
  const [mx] = MAG;
  const out = [];
  out.push(S(k.cylinder(mx, -44, 5, 0, 1.6, P, 24), { tone: "lo" }));
  out.push(S(k.cylinder(mx, -44, 2.6, 1.6, MAG_Z1 - 4 - 1.6, P, 24), { tone: "mid", crease: "none" }));
  out.push(L([12, 30, 48].map((z) => k.sideArc(mx, -44, 2.6, z, P, 12)).join(""), { tone: "faint" }));
  out.push(S(k.cylinder(mx, -44, 3.2, MAG_Z1 - 4, 1.4, P, 24), { tone: "mid" }));
  for (const z of [RZ + 12, RZ + 34]) {
    out.push(S(slab({ x: mx - 2, y: -44, w: 4, d: 18, r: 0.8 }, z, 3, 2, 0.3), { tone: "mid" }));
    out.push(D([at([mx, -41.5, z + 3])], { size: 0.4 }));
  }
  return out.join("");
}

function magazine() {
  const [mx, my] = MAG;
  const out = [];
  out.push(S(k.cylinder(mx, my, 6, MAG_Z0, MAG_Z1 - MAG_Z0, P, 40, 0.6), {
    tone: "mid",
    inner: L([RZ + 8, RZ + 20, RZ + 28, RZ + 40].map((z) => k.sideArc(mx, my, 6, z, P, 24)).join(""), { tone: "faint" }),
  }));
  for (const z of [RZ + 12, RZ + 34]) {
    out.push(S(k.cylinder(mx, my, 7, z, 3, P, 40), { tone: "mid" }));
  }
  out.push(L(k.ring(mx, my, 4.6, MAG_Z1, P, 32), { tone: "lo" }));
  out.push(L(k.ring(mx, my, 3.4, MAG_Z1, P, 32), { tone: "faint" }));
  return out.join("");
}

function railFloor() {
  const out = [];
  out.push(S(slab({ x: RAIL_X0, y: -32, w: RAIL_X1 - RAIL_X0, d: 24, r: 1 }, RZ - 3, 3, 3, 0.4), { tone: "mid" }));
  out.push(L(k.lineOnTop([RAIL_X0, RY - 6], [RAIL_X1, RY - 6], RZ, P) + k.lineOnTop([RAIL_X0, RY + 6], [RAIL_X1, RY + 6], RZ, P), { tone: "faint" }));
  return out.join("");
}

function backWall() {
  const out = [S(slab({ x: RAIL_X0, y: -32, w: RAIL_X1 - RAIL_X0, d: 2, r: 0.4 }, RZ, WALL_H, 2), { tone: "mid" })];
  out.push(D([-170, -132, -80, -24, 32, 96].map((x) => at([x, -31, RZ + WALL_H])), { size: 0.4 }));
  return out.join("");
}

function frontWalls() {
  const edges = [RAIL_X0, ...EXIT.flatMap((cx) => [cx - 10, cx + 10]), RAIL_X1];
  const out = [];
  for (let i = 0; i < edges.length; i += 2) {
    const plan = { x: edges[i], y: -10, w: edges[i + 1] - edges[i], d: 2, r: 0.4 };
    out.push(S(slab(plan, RZ, WALL_H, 2), { tone: "mid" }));
    out.push(D([at([plan.x + 3, -9, RZ + WALL_H]), at([plan.x + plan.w - 3, -9, RZ + WALL_H])], { size: 0.4 }));
  }
  return out.join("");
}

// diverter actuator: pedestal and housing behind the back wall, with a link to the pivot pin
function actuators() {
  const out = [];
  for (const px of PIVOTS) {
    out.push(S(slab({ x: px - 5, y: -46, w: 10, d: 9, r: 1 }, 0, 1.2), { tone: "lo" }));
    out.push(S(slab({ x: px - 3.5, y: -44.5, w: 7, d: 6, r: 0.8 }, 1.2, RZ - 0.7, 3, 0.3), { tone: "mid" }));
    const box = { x: px - 5, y: -45, w: 10, d: 9, r: 1.2 };
    out.push(S(slab(box, RZ + 0.5, 6.5, 3, 0.5), { tone: "mid", inner: L(k.sideSeam(box, RZ + 3, P, 3), { tone: "faint" }) }));
    out.push(L(k.planOutline(k.insetPlan(box, 1.6), RZ + 7, P, 3), { tone: "faint" }));
    out.push(D([at([px - 3.2, -43.2, RZ + 7]), at([px + 3.2, -43.2, RZ + 7])], { size: 0.4 }));
    out.push(S(k.cylinder(px, -40, 1.8, RZ + 7, 1.6, P, 18), { tone: "mid" }));
  }
  return out.join("");
}

function links() {
  return PIVOTS.map((px) => S(slab({ x: px - 1.1, y: -40, w: 2.2, d: 13, r: 1 }, RZ + 7.4, 1, 2), { tone: "mid" })).join("");
}

const armRing = (px, angle) => {
  const u = [Math.cos(angle), Math.sin(angle)];
  const n = [-u[1], u[0]];
  const pts = [[-2, -0.8], [ARM_L, -0.8], [ARM_L, 0.8], [-2, 0.8]];
  return pts.map(([a, b]) => [px + u[0] * a + n[0] * b, PIVOT_Y + u[1] * a + n[1] * b]);
};
const armSvg = (px, angle) => S(k.extrude(armRing(px, angle), RZ, 3, P), { tone: "mid" });

function pivots() {
  const out = [];
  for (const px of PIVOTS) {
    out.push(S(k.cylinder(px, PIVOT_Y, 2, RZ + 3, 4.4, P, 20), { tone: "mid", crease: "none" }));
    out.push(S(k.cylinder(px, PIVOT_Y, 2.6, RZ + 7.4, 1, P, 20), { tone: "mid" }));
    out.push(D([at([px, PIVOT_Y, RZ + 8.4])], { size: 0.45 }));
  }
  return out.join("");
}

function gateGuides(front) {
  const y = front ? -10.6 : -33.4;
  return S(slab({ x: GATE_X - 2.5, y, w: 5, d: 3, r: 0.6 }, RZ - 3, WALL_H + 3 + 11, 2, 0.3), { tone: "mid" }) +
    D([at([GATE_X, y + 1.5, RZ + WALL_H + 11])], { size: 0.4 });
}

function gate() {
  const plan = { x: GATE_X - 1, y: -31, w: 2, d: 22, r: 0.4 };
  return S(slab(plan, RZ + 0.2, 9, 2), { tone: "mid" }) +
    S(k.cylinder(GATE_X, RY, 1.4, RZ + 9.2, 3, P, 16), { tone: "mid" }) +
    S(k.cylinder(GATE_X, RY, 2.4, RZ + 12.2, 1.6, P, 20), { tone: "mid" }) +
    L(k.knurl(GATE_X, RY, 2.4, RZ + 12.2, RZ + 13.8, 14, P), { tone: "lo" });
}

function bridgeBackPosts() {
  return BRIDGE.map((bx) => post(bx, -40)).join("");
}
function bridgeFrontPosts() {
  return BRIDGE.map((bx) => post(bx, -6)).join("");
}
function post(bx, y) {
  return S(slab({ x: bx + 1.5, y: y - 1.5, w: 7, d: 7, r: 1 }, 0, 1.4), { tone: "lo" }) +
    S(slab({ x: bx + 3, y, w: 4, d: 4, r: 0.6 }, 1.4, CROSS_Z - 1.4, 2, 0.3), { tone: "mid" }) +
    D([at([bx + 2.3, y - 0.8, 1.4]), at([bx + 7.7, y + 4.8, 1.4])], { size: 0.4 });
}

function probes() {
  const out = [];
  for (const bx of BRIDGE) {
    const px = bx + 5;
    out.push(S(k.cylinder(px, RY, 2.6, CROSS_Z - 4, 4, P, 20), { tone: "mid" }));
    out.push(S(k.cylinder(px, RY, 1.3, RZ + 8, CROSS_Z - 4 - RZ - 8, P, 16), { tone: "mid", crease: "none" }));
    out.push(L(k.sideArc(px, RY, 1.3, RZ + 20, P, 10), { tone: "faint" }));
    out.push(S(k.cylinder(px, RY, 2.4, RZ + 6.4, 1.6, P, 20), { tone: "lo" }));
  }
  return out.join("");
}

function crossbar(s) {
  const bx = BRIDGE[s];
  const [y0, y1] = s === 1 ? [-44, 20] : [-42, 0];
  const plan = { x: bx, y: y0, w: 10, d: y1 - y0, r: 1.2 };
  const out = [S(slab(plan, CROSS_Z, 4, 3, 0.5), { tone: "mid", inner: L(k.sideSeam(plan, CROSS_Z + 1.4, P, 3), { tone: "faint" }) })];
  out.push(D([at([bx + 5, y0 + 1.4, KEY_Z]), at([bx + 5, y1 - 1.4, KEY_Z])], { size: 0.45 }));
  if (s === 1) {
    // shutter rails along both long edges
    for (const x of [bx + 0.2, bx + 8.4]) out.push(S(slab({ x, y: y0 + 3, w: 1.4, d: y1 - y0 - 6, r: 0.4 }, KEY_Z, 1.2, 2), { tone: "mid" }));
  }
  return out.join("");
}

// keys: one per filter value, raised and lit when selected
function keyLayout(s) {
  if (s === 1) {
    const banks = [];
    CAT_BANKS.forEach(([a, b], bank) => {
      const n = bank === 0 ? GOOGLE : NAICS;
      const pitch = (b - a) / n;
      for (let j = 0; j < n; j++) banks.push({ group: bank === 0 ? "google" : "naics", value: j, y: a + j * pitch, d: pitch });
    });
    return banks;
  }
  const n = GROUPS[s].values.length;
  const pitch = 38 / n;
  return GROUPS[s].values.map((value, j) => ({ group: GROUPS[s].id, value: j, y: -40 + j * pitch, d: pitch }));
}

function keys(s) {
  const bx = BRIDGE[s];
  return keyLayout(s)
    .map((key) => {
      const plan = { x: bx + 2, y: key.y + 0.35, w: 6, d: key.d - 0.7, r: 0.35 };
      const up = S(slab(plan, KEY_Z, KEY_UP, 2, 0.25), { tone: "hi", crease: "lo", lit: true });
      const down = S(slab(plan, KEY_Z, KEY_DOWN, 2), { tone: "lo" });
      return `<g data-key="${key.group}:${key.value}" class="cf-key"><g data-up style="display:none">${up}</g><g data-down>${down}</g></g>`;
    })
    .join("");
}

function shutter() {
  const bx = BRIDGE[1];
  const plan = { x: bx + 0.6, y: SHUTTER.y0, w: 8.8, d: SHUTTER.d, r: 0.8 };
  const z = KEY_Z + 2.6;
  return S(slab(plan, z, 1.2, 3, 0.3), { tone: "mid" }) +
    L(k.planOutline(k.insetPlan(plan, 1.4), z + 1.2, P, 3), { tone: "faint" }) +
    S(k.cylinder(bx + 5, SHUTTER.y0 + SHUTTER.d / 2, 1.8, z + 1.2, 2.4, P, 18), { tone: "mid" }) +
    L(k.knurl(bx + 5, SHUTTER.y0 + SHUTTER.d / 2, 1.8, z + 1.2, z + 3.6, 14, P), { tone: "lo" });
}

function ledges() {
  const out = [];
  for (const cx of EXIT) {
    out.push(S(slab({ x: cx - 1, y: -8, w: 2, d: 12, r: 0.4 }, RZ - 13, 10, 2), { tone: "mid" }));
    out.push(S(slab({ x: cx - 10, y: -10, w: 20, d: 19, r: 1 }, RZ - 3, 3, 3, 0.4), { tone: "mid" }));
    for (const x of [cx - 10, cx + 8.6]) out.push(S(slab({ x, y: -8, w: 1.4, d: 17, r: 0.4 }, RZ, 2, 2), { tone: "mid" }));
    out.push(D([at([cx - 6, 7, RZ]), at([cx + 6, 7, RZ])], { size: 0.4 }));
  }
  return out.join("");
}

// a bin: floor, back wall and far side wall first, contents, then near side and front
function binBack(plan) {
  const out = [`<path class="iso-halo" d="${k.haloOf(plan, 0, 1, P)}" style="opacity:.5"/>`];
  out.push(S(slab(plan, 0, 1.6, 3), { tone: "lo" }));
  out.push(S(slab({ x: plan.x, y: plan.y, w: plan.w, d: 1.6, r: 0.4 }, 1.6, BIN_H - 1.6, 2), { tone: "mid" }));
  const far = depth([plan.x, plan.y + plan.d / 2]) < depth([plan.x + plan.w, plan.y + plan.d / 2]) ? plan.x : plan.x + plan.w - 1.6;
  out.push(S(slab({ x: far, y: plan.y, w: 1.6, d: plan.d, r: 0.4 }, 1.6, BIN_H - 1.6, 2), { tone: "mid" }));
  return out.join("");
}
function binFront(plan) {
  const out = [];
  const near = depth([plan.x, plan.y + plan.d / 2]) < depth([plan.x + plan.w, plan.y + plan.d / 2]) ? plan.x + plan.w - 1.6 : plan.x;
  out.push(S(slab({ x: near, y: plan.y, w: 1.6, d: plan.d, r: 0.4 }, 1.6, BIN_H - 1.6, 2), { tone: "mid" }));
  const front = { x: plan.x, y: plan.y + plan.d - 1.6, w: plan.w, d: 1.6, r: 0.4 };
  out.push(S(slab(front, 1.6, BIN_H - 1.6, 2), { tone: "mid", inner: L(k.sideSeam(front, BIN_H - 4, P, 2), { tone: "faint" }) }));
  out.push(D([at([plan.x + 2.4, plan.y + plan.d - 0.8, BIN_H]), at([plan.x + plan.w - 2.4, plan.y + plan.d - 0.8, BIN_H])], { size: 0.4 }));
  return out.join("");
}
const levelPlan = (plan) => k.insetPlan({ ...plan, r: 0.4 }, 1.8);

function rack() {
  const out = [`<path class="iso-halo" d="${k.haloOf(RACK, 0, 1, P)}" style="opacity:.6"/>`];
  out.push(S(slab(RACK, 0, RACK_H, 4, 0.8), { tone: "mid", inner: L(k.sideSeam(RACK, 4, P, 4), { tone: "faint" }) }));
  out.push(L(SLOTS.map(([x, y]) => k.ring(x, y, TOKEN_R + 0.6, RACK_H, P, 32)).join(""), { tone: "lo" }));
  out.push(L(SLOTS.map(([x, y]) => k.ring(x, y, TOKEN_R - 0.6, RACK_H, P, 28)).join(""), { tone: "faint" }));
  out.push(D(k.corners(RACK, 3).map(([x, y]) => at([x, y, RACK_H])), { size: 0.45 }));
  return out.join("");
}

const tokenSvg = (lit) => S(k.cylinder(0, 0, TOKEN_R, 0, TOKEN_H, P, 28, 0.4), { tone: "hi", crease: "lo", lit }) + L(k.ring(0, 0, TOKEN_R - 1.6, TOKEN_H, P, 24), { tone: "faint" });

// ---------------------------------------------------------------- assemble
const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "A sorting rail on a bench. Company tokens drop from a magazine, pass a feed gate, and run under four reader bridges: country, category, company size and revenue. Each bridge has one key per filter value. Behind each bridge a diverter arm swings across the rail and pushes any token that fails that gate into a reject bin. Tokens that pass all four gates land in a rack of ten preview slots; the rest of the matches drop into a tally bin.",
  body: [
    plate(),
    legs(),
    magazinePost(),
    bridgeBackPosts(),
    actuators(),
    railFloor(),
    backWall(),
    links(),
    `<g data-part="arms">${PIVOTS.map((px, s) => `<g data-arm="${s}">${armSvg(px, 0)}</g>`).join("")}</g>`,
    pivots(),
    gateGuides(false),
    `<g data-layer="rail"></g>`,
    frontWalls(),
    `<g data-part="gate">${gate()}</g>`,
    gateGuides(true),
    magazine(),
    probes(),
    bridgeFrontPosts(),
    PIVOTS.map((_, s) => crossbar(s) + `<g data-keys="${s}">${keys(s)}</g>`).join(""),
    `<g data-part="shutter">${shutter()}</g>`,
    ledges(),
    BINS.map((plan, s) => binBack(plan) + `<g data-level="${s}"></g>`).join(""),
    binBack(TALLY) + `<g data-level="4"></g>`,
    `<g data-layer="kick"></g>`,
    BINS.map(binFront).join(""),
    rack(),
    `<g data-layer="out"></g>`,
    binFront(TALLY),
    `<defs><g id="cf-token">${tokenSvg(false)}</g><g id="cf-token-lit">${tokenSvg(true)}</g></defs>`,
  ],
});

// ---------------------------------------------------------------- live
const live = `
const P = ${JSON.stringify(P)};
const COMPANIES = ${JSON.stringify(COMPANIES)};
const N = ${N};
const RZ = ${RZ}, RY = ${RY}, RAIL_X0 = ${RAIL_X0}, RAIL_X1 = ${RAIL_X1}, TOKEN_H = ${TOKEN_H};
const PIVOTS = ${JSON.stringify(PIVOTS)}, PIVOT_Y = ${PIVOT_Y}, ARM_L = ${ARM_L}, ARM_OPEN = ${ARM_OPEN};
const ARM_U = ${JSON.stringify(ARM_U)}, ARM_N = ${JSON.stringify(ARM_N)}, SLIDE = ${SLIDE}, ARM_T0 = ${ARM_T0}, ARM_T1 = ${ARM_T1};
const CONTACT = ${JSON.stringify(CONTACT)}, EXIT = ${JSON.stringify(EXIT)}, READER = ${JSON.stringify(READER)};
const BINS = ${JSON.stringify(BINS)}, TALLY = ${JSON.stringify(TALLY)}, BIN_H = ${BIN_H};
const SLOTS = ${JSON.stringify(SLOTS)}, RACK_H = ${RACK_H};
const MAG = ${JSON.stringify(MAG)}, GATE_LIFT = ${GATE_LIFT};
const SHUTTER_AT = ${JSON.stringify(SHUTTER_AT)};
const VALUES = ${JSON.stringify(GROUPS.map((g) => g.values))};
const armRing = ${armRing.toString()};
const levelPlan = ${levelPlan.toString().replace("k.insetPlan", "insetPlan")};

const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const layer = (name) => svg.querySelector('[data-layer="' + name + '"]');
const LAYERS = { rail: layer("rail"), kick: layer("kick"), out: layer("out") };
const arms = [...svg.querySelectorAll("[data-arm]")];
const levels = [...svg.querySelectorAll("[data-level]")];
const gateEl = svg.querySelector('[data-part="gate"]');
const shutterEl = svg.querySelector('[data-part="shutter"]');
const keyEls = [...svg.querySelectorAll("[data-key]")];
const NS = "http://www.w3.org/2000/svg";

// ---- filter state, same rules as buildBusinessFilters()
const blank = () => ({ country: new Set(), google: new Set(), naics: new Set(), size: new Set(), revenue: new Set() });
let sel = blank();
const has = (set) => set.size > 0;
const activeGroups = () => ["country", "google", "naics", "size", "revenue"].filter((g) => has(sel[g])).length;
const categoryMode = () => (has(sel.google) ? "google" : has(sel.naics) ? "naics" : null);
function passes(c, s) {
  if (s === 0) return !has(sel.country) || sel.country.has(c[0]);
  if (s === 1) {
    if (has(sel.google)) return sel.google.has(c[1]);
    if (has(sel.naics)) return sel.naics.has(c[2]);
    return true;
  }
  if (s === 2) return !has(sel.size) || sel.size.has(c[3]);
  return !has(sel.revenue) || sel.revenue.has(c[4]);
}
const matchCount = () => COMPANIES.filter((c) => [0, 1, 2, 3].every((s) => passes(c, s))).length;

// ---- the tour: each step is a search someone might build
const TOUR = [
  {},
  { country: [0] },
  { country: [0, 1] },
  { country: [0, 1], size: [1, 2] },
  { country: [0, 1], size: [1, 2], revenue: [2, 3] },
  { country: [0, 1], size: [1, 2], revenue: [2, 3], google: [0, 1] },
];
const DWELL = 13;

// ---- tokens
const pool = [];
function makeToken() {
  const g = document.createElementNS(NS, "g");
  const use = document.createElementNS(NS, "use");
  use.setAttribute("href", "#cf-token");
  g.appendChild(use);
  return { el: g, use, phase: "rail", x: 0, y: RY, z: RZ, s: 0, verdict: null, t: 0, c: null, lit: false };
}
let tokens = [];
let feedIndex = 0, spawnClock = 0;
const SPEED = 62, SPAWN = 0.38;
let rejects = [0, 0, 0, 0], matched = 0, tally = 0;
const levelNow = [0, 0, 0, 0, 0];
const armAngle = [0, 0, 0, 0];
let gateLift = 0, shutterAt = 0;

function spawn() {
  const t = pool.pop() || makeToken();
  Object.assign(t, { phase: "rail", x: MAG[0], y: RY, z: RZ, s: 0, verdict: null, t: 0, c: COMPANIES[feedIndex % N], lit: false, slot: -1 });
  feedIndex++;
  t.use.setAttribute("href", "#cf-token");
  LAYERS.rail.appendChild(t.el);
  tokens.push(t);
}
function retire(t) {
  t.phase = "gone";
  t.el.remove();
  pool.push(t);
}
function setLayer(t, name) {
  if (t.el.parentNode !== LAYERS[name]) LAYERS[name].appendChild(t.el);
}

function resetRun() {
  rejects = [0, 0, 0, 0]; matched = 0; tally = 0;
  for (const t of tokens) if (t.phase === "rack" || t.phase === "binned") retire(t);
  tokens = tokens.filter((t) => t.phase !== "gone");
}

function apply(step) {
  sel = blank();
  for (const [g, list] of Object.entries(step)) for (const v of list) sel[g].add(v);
  resetRun();
  syncKeys();
}
function syncKeys() {
  for (const el of keyEls) {
    const [g, v] = el.dataset.key.split(":");
    const on = sel[g].has(Number(v));
    el.querySelector("[data-up]").style.display = on ? "" : "none";
    el.querySelector("[data-down]").style.display = on ? "none" : "";
  }
  say();
}
function say() {
  const n = activeGroups();
  const text = n === 0 ? "no filters · Search is off" : n + (n === 1 ? " filter" : " filters") + " · " + matchCount() + " of " + N + " pass";
  if (readout.textContent !== text) readout.textContent = text;
  stage.setAttribute("aria-valuetext", text);
}

const ease = (now, target, dt, tau, calm) => (calm ? target : now + (target - now) * (1 - Math.exp(-dt / tau)));
const armPoint = (s, t) => [PIVOTS[s] + t * ARM_U[0] + SLIDE * ARM_N[0], PIVOT_Y + t * ARM_U[1] + SLIDE * ARM_N[1]];

function step(dt) {
  const feeding = activeGroups() > 0;
  // feed
  if (feeding && gateLift > GATE_LIFT * 0.95) {
    spawnClock += dt;
    const lastOnRail = tokens.filter((t) => t.phase === "rail").reduce((m, t) => Math.min(m, t.x), Infinity);
    if (spawnClock >= SPAWN && lastOnRail > MAG[0] + 20) { spawnClock = 0; spawn(); }
  }
  for (const t of tokens) {
    if (t.phase === "rail") {
      const before = t.x;
      t.x += SPEED * dt;
      if (t.s < 4 && t.verdict === null && t.x >= READER[t.s]) t.verdict = passes(t.c, t.s);
      if (t.s < 4 && t.x >= CONTACT[t.s]) {
        if (t.verdict === false) { t.phase = "arm"; t.t = ARM_T0; t.x = CONTACT[t.s]; }
        else { t.s++; t.verdict = null; }
      }
      if (t.s >= 4 && t.x >= RAIL_X1) {
        t.phase = "hop"; t.t = 0; t.from = [RAIL_X1, RY, RZ];
        if (matched < 10) { t.slot = matched; t.to = [SLOTS[matched][0], SLOTS[matched][1], RACK_H]; }
        else { t.slot = -1; t.to = [TALLY.x + TALLY.w / 2, TALLY.y + TALLY.d / 2, 1.6 + levelNow[4]]; }
        matched++;
        setLayer(t, "out");
      }
    } else if (t.phase === "arm") {
      t.t += SPEED * dt;
      const [x, y] = armPoint(t.s, Math.min(t.t, ARM_T1));
      t.x = x; t.y = y;
      if (t.y > -10) setLayer(t, "kick");
      if (t.t >= ARM_T1) { t.phase = "ledge"; t.x = EXIT[t.s]; }
    } else if (t.phase === "ledge") {
      t.y += SPEED * dt;
      if (t.y >= 8) { t.phase = "fall"; t.t = 0; t.y = 8; }
    } else if (t.phase === "fall") {
      t.t += dt;
      const T = 0.34, u = Math.min(1, t.t / T);
      const bin = BINS[t.s];
      const floor = 1.6 + levelNow[t.s];
      t.y = 8 + (bin.y + bin.d * 0.5 - 8) * u;
      t.z = RZ - (RZ - floor) * u * u;
      if (u >= 1) { rejects[t.s]++; retire(t); }
    } else if (t.phase === "hop") {
      t.t += dt;
      const T = 0.42, u = Math.min(1, t.t / T);
      t.x = t.from[0] + (t.to[0] - t.from[0]) * u;
      t.y = t.from[1] + (t.to[1] - t.from[1]) * u;
      t.z = t.from[2] + (t.to[2] - t.from[2]) * u + 9 * Math.sin(Math.PI * u);
      if (u >= 1) {
        if (t.slot >= 0) { t.phase = "rack"; t.use.setAttribute("href", "#cf-token-lit"); }
        else { tally++; retire(t); }
      }
    }
  }
  tokens = tokens.filter((t) => t.phase !== "gone");
  // diverters: open for a failing token between the reader and the end of the arm
  for (let s = 0; s < 4; s++) {
    const want = tokens.some((t) => t.s === s && ((t.phase === "rail" && t.verdict === false) || (t.phase === "arm"))) ? ARM_OPEN : 0;
    armAngle[s] = ease(armAngle[s], want, dt, 0.05, false);
  }
  gateLift = ease(gateLift, feeding ? GATE_LIFT : 0, dt, 0.18, false);
  const mode = categoryMode();
  shutterAt = ease(shutterAt, mode === "google" ? SHUTTER_AT.naics : mode === "naics" ? SHUTTER_AT.google : SHUTTER_AT.park, dt, 0.22, false);
  // bin levels: a full bin holds the whole sample
  const per = (BIN_H - 4) / N * 2.2;
  [...rejects, tally].forEach((count, i) => { levelNow[i] = ease(levelNow[i], Math.min(BIN_H - 4, count * per), dt, 0.25, false); });
}

const shown = { arm: [-1, -1, -1, -1], level: [-1, -1, -1, -1, -1] };
function draw() {
  for (const t of tokens) t.el.setAttribute("transform", translateAlong(P, [t.x, t.y, t.z]));
  for (const name of ["rail", "kick", "out"]) {
    const list = [...LAYERS[name].children];
    const sorted = [...list].sort((a, b) => depthOfToken(a) - depthOfToken(b));
    if (sorted.some((el, i) => el !== list[i])) sorted.forEach((el) => LAYERS[name].appendChild(el));
  }
  arms.forEach((el, s) => {
    if (Math.abs(shown.arm[s] - armAngle[s]) < 0.002) return;
    shown.arm[s] = armAngle[s];
    el.innerHTML = solidSvg(extrude(armRing(PIVOTS[s], armAngle[s]), RZ, 3, P), { tone: "mid" });
  });
  levels.forEach((el, i) => {
    const h = levelNow[i];
    if (Math.abs(shown.level[i] - h) < 0.04) return;
    shown.level[i] = h;
    const plan = levelPlan(i < 4 ? BINS[i] : TALLY);
    el.innerHTML = h < 0.15 ? "" : solidSvg(slabOf(plan, 1.6, h, P, 3), { tone: "hi", crease: "lo" }) + lineSvg(planOutline(insetPlan(plan, 2), 1.6 + h, P, 3), { tone: "faint" });
  });
  gateEl.setAttribute("transform", translateAlong(P, [0, 0, gateLift]));
  shutterEl.setAttribute("transform", translateAlong(P, [0, shutterAt, 0]));
}
function depthOfToken(el) {
  const t = tokens.find((x) => x.el === el);
  return t ? depthOf([t.x, t.y, t.z], P) : 0;
}

// a still picture for reduced motion: the finished run of the current search
function settleStill() {
  for (const t of tokens) t.el.remove();
  tokens = [];
  resetRun();
  const n = activeGroups();
  gateLift = n ? GATE_LIFT : 0;
  const mode = categoryMode();
  shutterAt = mode === "google" ? SHUTTER_AT.naics : mode === "naics" ? SHUTTER_AT.google : SHUTTER_AT.park;
  armAngle.fill(0);
  if (n) {
    for (const c of COMPANIES.slice(0, 60)) {
      const fail = [0, 1, 2, 3].find((s) => !passes(c, s));
      if (fail !== undefined) rejects[fail]++;
      else if (matched < 10) {
        const t = makeToken();
        Object.assign(t, { phase: "rack", x: SLOTS[matched][0], y: SLOTS[matched][1], z: RACK_H, c, slot: matched });
        t.use.setAttribute("href", "#cf-token-lit");
        LAYERS.out.appendChild(t.el); tokens.push(t); matched++;
      } else { matched++; tally++; }
    }
  }
  const per = (BIN_H - 4) / N * 2.2;
  [...rejects, tally].forEach((count, i) => { levelNow[i] = Math.min(BIN_H - 4, count * per); });
  draw();
}

let frame = 0, last = 0, visible = false, touring = true, clock = 0, tourIndex = 0, idleTimer = 0;
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  if (touring) {
    clock += dt;
    if (clock >= DWELL) { clock = 0; tourIndex = (tourIndex + 1) % TOUR.length; apply(TOUR[tourIndex]); }
  }
  step(dt);
  draw();
  frame = visible && !still.matches ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (still.matches) { settleStill(); return; } if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const hold = () => { touring = false; clearTimeout(idleTimer); idleTimer = setTimeout(() => { touring = true; clock = 0; }, 12000); };
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);

svg.addEventListener("click", (event) => {
  const key = event.target.closest("[data-key]");
  if (!key) return;
  const [g, v] = key.dataset.key.split(":");
  const value = Number(v);
  // only one category filter per request: the shutter covers the other bank
  if ((g === "google" && has(sel.naics)) || (g === "naics" && has(sel.google))) return;
  hold();
  if (sel[g].has(value)) sel[g].delete(value); else sel[g].add(value);
  resetRun();
  syncKeys();
  run();
});
stage.addEventListener("keydown", (event) => {
  let to = null;
  if (event.key === "ArrowRight" || event.key === "ArrowUp") to = Math.min(TOUR.length - 1, tourIndex + 1);
  if (event.key === "ArrowLeft" || event.key === "ArrowDown") to = Math.max(0, tourIndex - 1);
  if (event.key === "Home") to = 0;
  if (event.key === "End") to = TOUR.length - 1;
  if (to === null) return;
  event.preventDefault();
  hold();
  tourIndex = to;
  apply(TOUR[tourIndex]);
  run();
});
if (still.matches) { touring = false; tourIndex = 4; }
apply(TOUR[tourIndex]);
draw();
`;

const css = `<style>
.cf-key{cursor:pointer}
.iso-stage:focus-visible{outline:1px solid var(--anatomy-muted);outline-offset:6px}
.iso-stage{touch-action:pan-y}
</style>`;

const body = k.plateHtml({
  fig: "Fig 1",
  title: "Company filter",
  hint: "Click keys · ←/→ for the tour",
  readout: "no filters · Search is off",
  keys: [
    { mark: "lit", label: "Picked values, and the 10 companies in the preview rack" },
    { mark: "raised", label: "Company tokens: a fixed sample of 240" },
  ],
  caption:
    "Each bridge is one filter: country, category, size, revenue. Picking more keys on one bridge lets more tokens through it (any of these values); setting another bridge adds a second gate they must also pass (all of these filters). A bridge with nothing picked is left out of the request, and with no keys picked at all the feed gate stays shut, as the Search button does. Google and NAICS categories share one shutter, so only one can be used per request. The API returns the total count and a first page of 10, the rack.",
  body: `${css}<div class="iso-stage" tabindex="0" role="slider" aria-label="Company filter: click keys to pick filter values; arrow keys step through example searches" aria-valuemin="0" aria-valuemax="${N}">${svg}</div>`,
});

const file = theme === "light" ? "company-filter-light.html" : "company-filter.html";
writeFileSync(join(HERE, file), k.pageHtml({ title: "Company filter", theme, body, script: kitScript() + live, width: 760 }));
console.log("wrote", file);
