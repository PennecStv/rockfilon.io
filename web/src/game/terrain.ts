// Le sous-sol en pixel art détaillé : couches texturées, fossiles, cristaux, magma, et le puits boisé.
// Tout est généré par tranches de CHUNK lignes en coordonnées du monde, puis gardé en cache :
// la caméra ne fait que déplacer des images déjà prêtes.

import { STRATA } from "./geology";
import { canvas, cell, fbm, hash, hex, noise, voronoi } from "./pixel";

export const SHAFT_HALF = 16; // demi-largeur du puits, en px de scène
export const CHUNK = 64;
export const TIMBER = 46; // écart entre deux cadres de boisage

type Ramp = number[];
const R = (...c: string[]) => c.map(hex);
const RAMPS = STRATA.map((s) => s.ramp.map(hex));
const GRAVEL = R("#15110f", "#352e2a", "#544b45", "#766b62", "#9b8f84");
const PEBBLE = R("#3a2a22", "#6d5848", "#9a8168", "#c2a888", "#e0caa8");
const SANDSTONE = R("#55311f", "#9f6434", "#c08345", "#dca663", "#f0c98a");
const FELD = R("#5b3a3b", "#8c5c58", "#b9817a", "#d8a397");
const QUARTZ = R("#77737d", "#a9a6ae", "#d6d3d9", "#f1eff3");
const MICA = R("#0b080d", "#1f1922", "#3a3140");
const MAGMA = R("#7a1808", "#d9380f", "#ff7a1f", "#ffc04a", "#fff1b8");
export const WOOD = R("#2a1a10", "#46301c", "#684628", "#8b6136", "#a87a45");
const ROOT = R("#2a1a10", "#4a3020", "#6a4630");
const FOSSIL = R("#3b3329", "#6d6150", "#998b72", "#c4b597", "#e2d6bb");
const AMETHYST = R("#2a1440", "#5b2f91", "#8f5fd6", "#c9a6ff", "#f3e9ff");
const AQUA = R("#0c2c3d", "#1e6386", "#3fa6cf", "#8fe0f5", "#e6fcff");
const EMBER = R("#5a1006", "#c2300c", "#ff6a1a", "#ffb547", "#fff0b0");

const clampI = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

let glow = -1; // couleur émissive du pixel en cours (magma, paillettes), -1 sinon

function stone(r: number, ramp: Ramp) {
  const { d1, dx, dy } = cell;
  if (d1 > r) return -1;
  if (d1 > r - 0.85) return ramp[0];
  const lit = -(dx * 0.62 + dy * 0.78) / r;
  return ramp[lit > 0.42 ? 4 : lit > 0.02 ? 3 : lit > -0.42 ? 2 : 1];
}

// --- une fonction par roche : (x, y sous la surface, palette, mètres, position dans la couche) -> couleur

function humus(x: number, y: number, P: Ramp) {
  const n = fbm(x / 16, y / 9, 11);
  let t = n < 0.4 ? 1 : n < 0.55 ? 2 : n < 0.68 ? 3 : 2;
  const r = hash(x, y, 12);
  if (r < 0.06) t--;
  else if (r > 0.965) t++;
  if (y < 2) return P[r > 0.5 ? 1 : 0]; // lisière sombre sous l'herbe
  const v = voronoi(x, y * 1.25, 8, 13);
  if (v.id < 0.2) {
    const c = stone(2.3 + v.id * 4, GRAVEL);
    if (c >= 0) return c;
  }
  return P[clampI(t, 0, 5)];
}

function argile(x: number, y: number, P: Ramp, _m: number, rel: number) {
  const n = fbm(x / 34, y / 10, 21);
  const band = Math.sin(y * 0.55 + n * 7 + Math.sin(x / 47) * 1.3);
  let t = 3 + (band > 0.55 ? 1 : band < -0.65 ? -1 : 0) + (n > 0.63 ? 1 : n < 0.36 ? -1 : 0) - (rel > 0.72 ? 1 : 0);
  if (hash(x, y, 22) < 0.03) t++;
  const v = voronoi(x, y, 13, 23);
  if (v.id < 0.08) {
    const c = stone(2.2 + v.id * 12, PEBBLE);
    if (c >= 0) return c;
  }
  return P[clampI(t, 0, 5)];
}

function calcaire(x: number, y: number, P: Ramp) {
  const v = voronoi(x / 2.4, y, 6.5, 31);
  const e = v.d2 - v.d1;
  if (e < 0.5) return P[0];
  let t = 2 + Math.floor(v.id * 2.99);
  if (e < 1.15) t = v.dy < 0 ? 5 : 1; // dalles : arête haute éclairée, arête basse dans l'ombre
  const g = hash(x, y, 32);
  if (g < 0.05) t--;
  else if (g > 0.975) t++;
  if (fbm(x / 30, y / 30, 33) > 0.66) t--;
  return P[clampI(t, 0, 5)];
}

function gres(x: number, y: number, P: Ramp) {
  const yy = y + noise(x / 30, 0, 33) * 6;
  const set = Math.floor(yy / 13);
  if (yy - set * 13 < 1) return P[1]; // joint entre deux bancs
  const dir = hash(set, 0, 34) < 0.5 ? 1 : -1; // stratification entrecroisée
  const n = fbm(x / 22, y / 22, 35);
  const line = Math.sin(x * 0.32 * dir + y * 0.95 + n * 6);
  let t = 3 + (line > 0.72 ? 1 : line < -0.78 ? -1 : 0) + (n > 0.64 ? 1 : n < 0.34 ? -1 : 0);
  const g = hash(x, y, 36);
  if (g > 0.94) t++;
  else if (g < 0.05) t--;
  const v = voronoi(x, y, 17, 37);
  if (v.id < 0.06) {
    const c = stone(3.2, SANDSTONE);
    if (c >= 0) return c;
  }
  return P[clampI(t, 0, 5)];
}

function schiste(x: number, y: number, P: Ramp) {
  const s = y - x * 0.38 + noise(x / 25, y / 25, 41) * 4;
  const plate = Math.floor(s / 3.3);
  const f = s / 3.3 - plate;
  let t = 1 + Math.floor(hash(plate, Math.floor((x + plate * 7) / 19), 42) * 3);
  if (f < 0.3 && hash(plate, Math.floor(x / 31), 43) < 0.6) t = 0;
  else if (f > 0.72) t++;
  const g = hash(x, y, 44);
  if (g > 0.9955) {
    glow = 0xcfe3ff; // paillette de mica
    return P[5];
  }
  if (g < 0.0012) return 0xe8c35a; // pyrite
  if (Math.abs(fbm(x / 60, y / 60, 45) - 0.5) < 0.007) return 0xc9d1dc; // filon de quartz
  return P[clampI(t, 0, 5)];
}

function granite(x: number, y: number, P: Ramp) {
  if (Math.abs(noise(x / 38, y / 38, 52) - 0.5) < 0.011) return P[0]; // grande fracture
  const v = voronoi(x, y, 4.2, 51);
  if (v.d2 - v.d1 < 0.55) return P[1];
  const lit = -(v.dx * 0.62 + v.dy * 0.78) / 3;
  const s = lit > 0.35 ? 2 : lit > -0.3 ? 1 : 0;
  if (v.id < 0.12) return MICA[s];
  if (v.id < 0.34) return FELD[s + 1];
  if (v.id < 0.47) return QUARTZ[s + 1];
  return P[2 + s];
}

function magma(x: number, y: number, P: Ramp, m: number) {
  const depth = clamp01((m - 2200) / 1100);
  const n = fbm(x / 28, y / 28, 62);
  const vein = Math.abs(n - 0.5);
  const w = 0.006 + 0.03 * depth;
  if (vein < w) {
    const c = MAGMA[vein < w * 0.3 ? 4 : vein < w * 0.6 ? 3 : 2];
    glow = c;
    return c;
  }
  if (vein < w * 1.7) return MAGMA[0]; // croûte rougeoyante
  if (m > 2450) {
    const p = fbm(x / 44, y / 30, 63);
    if (p > 0.74 - 0.12 * depth) {
      const c = MAGMA[p > 0.8 - 0.1 * depth ? 3 : 2];
      glow = c;
      return c;
    }
  }
  const v = voronoi(x * 0.85, y * 0.5, 8, 61); // orgues basaltiques
  if (v.d2 - v.d1 < 0.5) return P[0];
  let t = 1 + Math.floor(v.id * 3);
  if (v.dx < -1.6) t++;
  if (hash(x, y, 64) < 0.04) t--;
  return P[clampI(t, 0, 5)];
}

const PATTERN = { humus, argile, calcaire, gres, schiste, granite, magma };

/** Limite supérieure de la couche i (i ≥ 1), ondulée, en px de scène sous la surface. */
function boundary(x: number, i: number, k: number) {
  const prev = STRATA[i - 1];
  const amp = Math.min(7, (prev.to - prev.from) * k * 0.12);
  return STRATA[i].from * k + amp * (Math.sin(x / 61 + i * 1.7) * 0.6 + Math.sin(x / 23 + i * 3.1) * 0.4) + (noise(x / 9, i, 5) - 0.5) * 2;
}

/** Bords du puits, irréguliers (le boisage, lui, reste droit). */
export const edgeL = (cx: number, y: number) => cx - SHAFT_HALF + Math.round(noise(0.5, y / 6, 81) * 3 - 1);
export const edgeR = (cx: number, y: number) => cx + SHAFT_HALF + Math.round(noise(1.5, y / 6, 82) * 3 - 1);

type Chunk = { img: HTMLCanvasElement; glow: HTMLCanvasElement | null };

/** Le terrain pour une largeur, une échelle et une position de puits données. */
export class Terrain {
  readonly bnd: Float32Array[];
  private rock = new Map<number, Chunk>();
  private shaftCache = new Map<number, HTMLCanvasElement>();
  readonly AW: number;
  readonly k: number;
  readonly cx: number;

  constructor(AW: number, k: number, cx: number) {
    this.AW = AW;
    this.k = k;
    this.cx = cx;
    this.bnd = STRATA.map((_, i) => Float32Array.from({ length: AW }, (_, x) => (i === 0 ? 0 : boundary(x, i, k))));
  }

  /** Index de la couche sous la colonne x, à y px sous la surface. */
  layer(x: number, y: number) {
    const xi = clampI(Math.round(x), 0, this.AW - 1);
    let i = 0;
    while (i + 1 < STRATA.length && y >= this.bnd[i + 1][xi]) i++;
    return i;
  }

  has(j: number) {
    return this.rock.has(j);
  }

  chunk(j: number): Chunk {
    let c = this.rock.get(j);
    if (!c) {
      c = this.build(j);
      this.rock.set(j, c);
    }
    return c;
  }

  private build(j: number): Chunk {
    const { AW, k, cx, bnd } = this;
    const y0 = j * CHUNK;
    const img = canvas(AW, CHUNK);
    const ctx = img.getContext("2d")!;
    const data = ctx.createImageData(AW, CHUNK);
    const px = new Uint32Array(data.data.buffer);
    const glowPx = new Uint32Array(AW * CHUNK);
    let glowing = false;
    const abgr = (c: number) => 0xff000000 | ((c & 0xff) << 16) | (c & 0xff00) | ((c >> 16) & 0xff);

    for (let r = 0; r < CHUNK; r++) {
      const y = y0 + r;
      const m = y / k;
      for (let x = 0; x < AW; x++) {
        let i = 0;
        while (i + 1 < STRATA.length && y >= bnd[i + 1][x]) i++;
        const top = bnd[i][x];
        const bottom = i + 1 < STRATA.length ? bnd[i + 1][x] : STRATA[i].to * k;
        // contact entre deux couches : un liseré sombre, quelques grains mélangés
        let li = i;
        if (i > 0 && y - top < 2.2 && hash(x, y, 3) < 0.45) li = i - 1;
        glow = -1;
        const P = RAMPS[li];
        const c = y - top < 1 && i > 0 ? P[0] : PATTERN[STRATA[li].pattern](x, y, P, m, (y - top) / Math.max(1, bottom - top));
        px[r * AW + x] = abgr(c);
        if (glow >= 0) {
          glowPx[r * AW + x] = abgr(glow);
          glowing = true;
        }
      }
    }

    // décor posé dans la roche, sur une grille du monde : jamais dans le puits
    const plot = (x: number, y: number, c: number, emissive = false) => {
      const r = y - y0;
      if (x < 0 || x >= AW || r < 0 || r >= CHUNK) return;
      px[r * AW + x] = abgr(c);
      if (emissive) {
        glowPx[r * AW + x] = abgr(c);
        glowing = true;
      }
    };
    if (j === 0) roots(plot, AW, cx);
    decorate(plot, this, y0, y0 + CHUNK);

    ctx.putImageData(data, 0, 0);
    let glowImg: HTMLCanvasElement | null = null;
    if (glowing) {
      glowImg = canvas(AW, CHUNK);
      const g = glowImg.getContext("2d")!;
      const gd = g.createImageData(AW, CHUNK);
      new Uint32Array(gd.data.buffer).set(glowPx);
      g.putImageData(gd, 0, 0);
    }
    return { img, glow: glowImg };
  }

  /** Le puits creusé : paroi du fond, boisage et échelle. Largeur fixe, centré sur cx. */
  shaft(j: number) {
    let c = this.shaftCache.get(j);
    if (c) return c;
    const { cx } = this;
    const W = 2 * (SHAFT_HALF + 3) + 1;
    const x0 = cx - SHAFT_HALF - 3;
    c = canvas(W, CHUNK);
    const ctx = c.getContext("2d")!;
    const data = ctx.createImageData(W, CHUNK);
    const px = new Uint32Array(data.data.buffer);
    const abgr = (col: number) => 0xff000000 | ((col & 0xff) << 16) | (col & 0xff00) | ((col >> 16) & 0xff);
    const Lf = cx - SHAFT_HALF; // le boisage suit une verticale parfaite
    const Rf = cx + SHAFT_HALF;
    for (let r = 0; r < CHUNK; r++) {
      const y = j * CHUNK + r;
      const L = edgeL(cx, y);
      const Rr = edgeR(cx, y);
      const P = RAMPS[this.layer(cx, y)];
      const beam = ((y % TIMBER) + TIMBER) % TIMBER;
      for (let i = 0; i < W; i++) {
        const x = x0 + i;
        if (x < L || x > Rr) continue;
        let col: number;
        if (x <= L + 1) col = x === L ? P[4] : P[3]; // tranche de la paroi gauche, éclairée
        else if (x >= Rr - 1) col = P[0]; // paroi droite, dans l'ombre
        else col = noise(x / 5, y / 5, 83) > 0.62 ? P[2] : hash(x, y, 84) < 0.08 ? P[0] : P[1]; // le fond du puits
        // montants verticaux
        if (x >= Lf + 2 && x <= Lf + 4) col = WOOD[[4, 3, 1][x - Lf - 2]];
        if (x >= Rf - 4 && x <= Rf - 2) col = WOOD[[3, 1, 0][x - Rf + 4]];
        // traverses, avec leurs clous
        if (beam < 3 && x > Lf + 4 && x < Rf - 4) col = WOOD[[4, 2, 0][beam]];
        if (beam === 1 && (x === Lf + 6 || x === Rf - 6)) col = 0xc9ced6;
        // l'échelle contre la paroi gauche
        if ((x === Lf + 7 || x === Lf + 11) && beam >= 3) col = WOOD[x === Lf + 7 ? 3 : 2];
        if (x > Lf + 7 && x < Lf + 11 && y % 6 === 0 && beam >= 3) col = WOOD[4];
        if ((x >= Lf + 2 && x <= Lf + 4) || (x >= Rf - 4 && x <= Rf - 2) || beam < 3) {
          if (hash(x, y, 85) < 0.06) col = WOOD[0]; // veinures
        }
        px[r * W + i] = abgr(col);
      }
    }
    ctx.putImageData(data, 0, 0);
    this.shaftCache.set(j, c);
    return c;
  }
}

/** Un seul terrain gardé par réglage d'écran : changer d'écran garde les autres prêts. */
const terrains = new Map<string, Terrain>();
export function terrainFor(AW: number, k: number, cx: number) {
  const key = `${AW}|${k.toFixed(4)}|${cx}`;
  let t = terrains.get(key);
  if (!t) {
    t = new Terrain(AW, k, cx);
    terrains.set(key, t);
    if (terrains.size > 4) terrains.delete(terrains.keys().next().value!);
  }
  return t;
}

// --- décor ------------------------------------------------------------------------------------

type Plot = (x: number, y: number, c: number, emissive?: boolean) => void;

/** Racines qui pendent sous l'herbe. */
function roots(plot: Plot, AW: number, cx: number) {
  for (let x = 0; x < AW; x++) {
    if (hash(x, 0, 71) > 0.09 || Math.abs(x - cx) < SHAFT_HALF + 6) continue;
    const L = 3 + Math.floor(hash(x, 1, 72) * 16);
    let rx = x;
    for (let y = 1; y <= L; y++) {
      if (hash(rx, y, 73) < 0.3) rx += hash(rx, y, 74) < 0.5 ? -1 : 1;
      plot(rx, y, ROOT[y < L / 2 ? 2 : 1]);
      if (y === Math.floor(L / 2) && hash(x, 2, 75) > 0.5) for (let b = 1; b <= 3; b++) plot(rx + b, y + b, ROOT[0]);
    }
  }
}

const BONE = ["..oo.......oo..", ".obbo.....obbo.", "..obbbbbbbbbo..", ".obBo.....oBBo.", "..oo.......oo.."];
const CHEST = ["..oooooooo..", ".owwwwwwwwo.", "owWWWWWWWWWo", "oyyyyggyyyyo", "owwwwgGwwwwo", "owWWWWWWWWWo", "owwwwwwwwwwo", "oyyyyyyyyyyo", ".oooooooooo."];

function sprite(plot: Plot, rows: string[], colors: Record<string, number>, x0: number, y0: number, emissive = "") {
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch !== ".") plot(x0 + x, y0 + y, colors[ch], emissive.includes(ch));
    }
  });
}

function ammonite(plot: Plot, cx: number, cy: number, Rad: number) {
  for (let dy = -Rad - 1; dy <= Rad + 1; dy++) {
    for (let dx = -Rad - 1; dx <= Rad + 1; dx++) {
      const r = Math.hypot(dx, dy);
      if (r > Rad + 0.3) continue;
      let c: number;
      if (r > Rad - 0.7) c = FOSSIL[0];
      else {
        const a = Math.atan2(dy, dx);
        const turns = Math.log2(Rad / Math.max(r, 0.6)) - a / (2 * Math.PI);
        if (turns - Math.floor(turns) < 0.17) c = FOSSIL[0];
        else {
          const lit = -(dx * 0.62 + dy * 0.78) / Rad;
          let t = lit > 0.3 ? 4 : lit > -0.1 ? 3 : lit > -0.5 ? 2 : 1;
          const rib = (a * 7) / (2 * Math.PI);
          if (r > Rad * 0.55 && rib - Math.floor(rib) < 0.22) t = Math.max(1, t - 1);
          c = FOSSIL[t];
        }
      }
      plot(Math.round(cx + dx), Math.round(cy + dy), c);
    }
  }
}

function crystals(plot: Plot, bx: number, by: number, ramp: Ramp, seed: number) {
  const n = 3 + Math.floor(hash(seed, 1, 201) * 2);
  for (let c = 0; c < n; c++) {
    const a = (hash(seed, c, 202) - 0.5) * 1.5;
    const L = 5 + Math.floor(hash(seed, c, 203) * 6);
    const sx = Math.sin(a);
    const sy = -Math.cos(a);
    const ox = bx + (c - n / 2) * 2;
    for (let s = 0; s <= L; s++) {
      const half = s > L - 2 ? 0 : 1;
      for (let w = -half; w <= half; w++) {
        const x = Math.round(ox + s * sx + w * Math.cos(a));
        const y = Math.round(by + s * sy + w * Math.sin(a));
        const tip = s >= L - 1;
        plot(x, y, tip ? ramp[4] : ramp[w < 0 ? 3 : w > 0 ? 1 : 2], tip || (w < 0 && s > L / 2));
      }
    }
  }
  for (let x = -3; x <= n * 2; x++) plot(bx + x - n, by + 1, ramp[0]); // la gangue
}

function decorate(plot: Plot, t: Terrain, y0: number, y1: number) {
  const CW = 52;
  const CH = 44;
  const { AW, k, cx } = t;
  for (let gj = Math.max(0, Math.floor((y0 - 30) / CH)); gj * CH <= y1; gj++) {
    for (let gi = 0; gi * CW < AW; gi++) {
      const x = gi * CW + Math.floor(hash(gi, gj, 91) * (CW - 16));
      const y = gj * CH + 6 + Math.floor(hash(gi, gj, 92) * (CH - 18));
      if (Math.abs(x + 6 - cx) < SHAFT_HALF + 30 || y < 14) continue;
      const pattern = STRATA[t.layer(x, y)].pattern;
      const r = hash(gi, gj, 93);
      const m = y / k;
      if ((pattern === "argile" && r < 0.2) || (pattern === "gres" && r < 0.08)) {
        sprite(plot, BONE, { o: 0x4f3f33, b: 0xd8c9ad, B: 0xb3a283 }, x, y);
      } else if ((pattern === "calcaire" && r < 0.34) || (pattern === "gres" && r < 0.22)) {
        ammonite(plot, x + 6, y + 5, r < 0.12 ? 6 : r < 0.24 ? 4 : 3);
      } else if (pattern === "schiste" && r < 0.22) {
        crystals(plot, x + 5, y + 10, AMETHYST, gi * 31 + gj);
      } else if (pattern === "granite" && r < 0.24) {
        crystals(plot, x + 5, y + 10, AQUA, gi * 31 + gj);
      } else if (pattern === "granite" && r < 0.265) {
        sprite(plot, CHEST, { o: 0x21140c, w: 0x8a5a33, W: 0x6b4225, y: 0xe0b13c, g: 0xffe07a, G: 0xa77816 }, x, y, "g");
      } else if (pattern === "magma" && r < 0.3 && m < 3300) {
        for (let i = 0; i < 14; i++) {
          const ex = x + Math.floor(hash(gi, i, 211) * 9);
          const ey = y + Math.floor(hash(gj, i, 212) * 6);
          plot(ex, ey, EMBER[1 + Math.floor(hash(ex, ey, 213) * 4)], true);
        }
      }
    }
  }
}
