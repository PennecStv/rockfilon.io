// Outils du pixel art : bruit déterministe, cellules de Voronoï, couleurs, tampons de pixels.

/** Bruit déterministe dans [0, 1) : la même roche à chaque rendu. */
export function hash(x: number, y: number, seed = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed + 1, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Bruit de valeur lissé, dans [0, 1). */
export function noise(x: number, y: number, seed = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, seed);
  const b = hash(xi + 1, yi, seed);
  const c = hash(xi, yi + 1, seed);
  const d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Trois octaves de bruit : grandes taches et petit grain. */
export const fbm = (x: number, y: number, seed = 0) =>
  noise(x, y, seed) * 0.57 + noise(x * 2.03, y * 2.03, seed + 1) * 0.29 + noise(x * 4.1, y * 4.1, seed + 2) * 0.14;

/** Cellules de Voronoï (cailloux, cristaux, dalles). Résultat partagé pour ne rien allouer par pixel. */
export const cell = { d1: 0, d2: 0, id: 0, dx: 0, dy: 0 };
export function voronoi(x: number, y: number, size: number, seed: number) {
  const gx = Math.floor(x / size);
  const gy = Math.floor(y / size);
  let d1 = 1e9;
  let d2 = 1e9;
  for (let j = gy - 1; j <= gy + 1; j++) {
    for (let i = gx - 1; i <= gx + 1; i++) {
      const fx = (i + 0.15 + hash(i, j, seed) * 0.7) * size;
      const fy = (j + 0.15 + hash(i, j, seed + 7) * 0.7) * size;
      const dx = x - fx;
      const dy = y - fy;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        cell.id = hash(i, j, seed + 13);
        cell.dx = dx;
        cell.dy = dy;
      } else if (d < d2) d2 = d;
    }
  }
  cell.d1 = d1;
  cell.d2 = d2;
  return cell;
}

export type RGB = [number, number, number];
export const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const shade = (c: RGB, f: number): RGB => [c[0] * f, c[1] * f, c[2] * f];
/** Couleur empaquetée 0xRRGGBB (les tampons stockent ça, -1 = transparent). */
export const pack = (c: RGB) => (Math.round(c[0]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[2]);
export const hex = (s: string) => parseInt(s.slice(1), 16);
export const css = (c: number, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

/** Sprite : une ligne de texte par rangée de pixels, `.` = transparent. */
export type SpriteDef = { rows: string[]; colors: Record<string, string> };

export function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
}

/** Dessine un sprite texte dans un contexte, un pixel par caractère. */
export function stamp(ctx: CanvasRenderingContext2D, def: SpriteDef, x0: number, y0: number, flip = false) {
  const w = Math.max(...def.rows.map((r) => r.length));
  def.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === ".") continue;
      ctx.fillStyle = def.colors[ch];
      ctx.fillRect(x0 + (flip ? w - 1 - x : x), y0 + y, 1, 1);
    }
  });
}

/** Un sprite rendu une fois pour toutes dans un petit canvas. */
const baked = new WeakMap<SpriteDef, HTMLCanvasElement>();
export function bake(def: SpriteDef) {
  let c = baked.get(def);
  if (!c) {
    c = canvas(Math.max(...def.rows.map((r) => r.length)), def.rows.length);
    stamp(c.getContext("2d")!, def, 0, 0);
    baked.set(def, c);
  }
  return c;
}
