// La surface autour du puits : chevalement en bois et sa molette, lanterne, cabane, wagonnet.

import { canvas } from "./pixel";
import { SHAFT_HALF } from "./terrain";

const WOOD = ["#2a1a10", "#46301c", "#684628", "#8b6136", "#a87a45"];
const STEEL = ["#2e323e", "#4b5162", "#6c7488", "#8a93a3", "#b9c1cd"];

type Ctx = CanvasRenderingContext2D;
const dot = (ctx: Ctx, x: number, y: number, c: string) => {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
};

/** Poutre de 3 px d'épaisseur entre deux points (tranche éclairée à gauche). */
function beam(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, cols: string[]) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n);
    const y = Math.round(y0 + ((y1 - y0) * i) / n);
    cols.forEach((c, k) => dot(ctx, x + k, y, c));
  }
}
function hbeam(ctx: Ctx, x0: number, x1: number, y: number) {
  for (let x = x0; x <= x1; x++) {
    dot(ctx, x, y, WOOD[4]);
    dot(ctx, x, y + 1, (x - x0) % 9 === 4 ? WOOD[1] : WOOD[2]);
    dot(ctx, x, y + 2, WOOD[0]);
  }
}

// Chevalement : 84×84, la base du puits au milieu de la dernière ligne.
const HF = 84;
const HC = 42;
let frame: HTMLCanvasElement | null = null;
function headframe() {
  if (frame) return frame;
  frame = canvas(HF, HF);
  const ctx = frame.getContext("2d")!;
  const B = HF - 1;
  const legL = (y: number) => HC - 24 + ((B - y) * 16) / 61; // abscisse de la jambe gauche à la hauteur y
  const legR = (y: number) => HC + 22 - ((B - y) * 16) / 61;
  beam(ctx, HC + 34, B, HC + 10, 30, [WOOD[2], WOOD[1], WOOD[0]]); // contrefiche arrière
  for (const [ya, yb] of [
    [65, 45],
    [45, 27],
  ]) {
    // croix de Saint-André entre deux traverses
    beam(ctx, legL(ya) + 3, ya, legR(yb) - 1, yb + 2, [WOOD[1]]);
    beam(ctx, legR(ya) - 1, ya, legL(yb) + 3, yb + 2, [WOOD[1]]);
  }
  beam(ctx, HC - 24, B, HC - 8, 22, [WOOD[4], WOOD[3], WOOD[1]]);
  beam(ctx, HC + 22, B, HC + 6, 22, [WOOD[3], WOOD[2], WOOD[0]]);
  for (const y of [65, 45, 27]) hbeam(ctx, Math.round(legL(y)), Math.round(legR(y)) + 2, y);
  hbeam(ctx, HC - 14, HC + 14, 20);
  for (let x = HC - 14; x <= HC + 14; x += 4) dot(ctx, x, 18, WOOD[2]); // garde-corps
  for (let x = HC - 14; x <= HC + 14; x++) dot(ctx, x, 17, WOOD[3]);
  for (let y = 13; y < 20; y++) {
    dot(ctx, HC - 1, y, STEEL[1]);
    dot(ctx, HC, y, STEEL[3]);
    dot(ctx, HC + 1, y, STEEL[0]);
  }
  return frame;
}

export type SurfaceLight = { x: number; y: number; r: number; color: string };

/** Dessine le chevalement, sa molette (qui tourne quand on creuse) et la lanterne. */
export function drawHeadframe(ctx: Ctx, cx: number, S: number, wheel: number, t: number, dug: boolean, lights: SurfaceLight[]) {
  // collerette de planches autour de l'entrée du puits (trappe fermée tant qu'on n'a pas creusé)
  const x0 = cx - SHAFT_HALF - 7;
  const x1 = cx + SHAFT_HALF + 7;
  for (let x = x0; x <= x1; x++) {
    if (dug && x > cx - SHAFT_HALF + 1 && x < cx + SHAFT_HALF - 1) continue;
    const seam = (x - x0) % 6 === 0;
    dot(ctx, x, S - 1, seam ? WOOD[1] : WOOD[4]);
    dot(ctx, x, S, seam ? WOOD[0] : WOOD[2]);
  }
  ctx.drawImage(headframe(), cx - HC, S - HF + 1);
  // la molette
  const wy = S - HF + 13;
  for (let a = 0; a < 64; a++) {
    const ang = (a / 64) * Math.PI * 2;
    const lit = Math.cos(ang + 2.3) > 0.3;
    dot(ctx, cx + Math.cos(ang) * 9, wy + Math.sin(ang) * 9, lit ? STEEL[4] : STEEL[2]);
    dot(ctx, cx + Math.cos(ang) * 8, wy + Math.sin(ang) * 8, STEEL[0]);
  }
  for (let k = 0; k < 6; k++) {
    const ang = wheel + (k * Math.PI) / 3;
    for (let r = 2; r < 8; r++) dot(ctx, cx + Math.cos(ang) * r, wy + Math.sin(ang) * r, STEEL[3]);
  }
  ctx.fillStyle = STEEL[4];
  ctx.fillRect(cx - 1, wy - 1, 3, 3);
  ctx.fillStyle = STEEL[0];
  ctx.fillRect(cx, wy, 1, 1);
  // la lanterne qui se balance au bout de la plateforme
  const sw = Math.round(Math.sin(t * 1.2) * 1);
  const lx = cx + 13 + sw;
  const ly = S - HF + 26;
  for (let y = 0; y < 4; y++) dot(ctx, cx + 13 + (y > 2 ? sw : 0), S - HF + 22 + y, STEEL[1]);
  ctx.fillStyle = STEEL[0];
  ctx.fillRect(lx - 2, ly, 5, 1);
  ctx.fillRect(lx - 2, ly + 6, 5, 1);
  ctx.fillStyle = "#ffcf6a";
  ctx.fillRect(lx - 2, ly + 1, 5, 5);
  ctx.fillStyle = "#fff3c4";
  ctx.fillRect(lx - 1, ly + 2, 3, 3);
  ctx.fillStyle = STEEL[1];
  ctx.fillRect(lx, ly + 1, 1, 5);
  lights.push({ x: lx + 0.5, y: ly + 3.5, r: 34, color: "255,196,110" });
  return { wheelX: cx - 9, wheelY: wy };
}

/** La cabane du mineur (fenêtre allumée, cheminée) et le wagonnet sur ses rails. */
export function drawProps(ctx: Ctx, cx: number, S: number, AW: number, lights: SurfaceLight[]) {
  const sx = cx - 82;
  let chimney: { x: number; y: number } | null = null;
  if (sx > 4) {
    // toit en ardoise, éclairé par la lune sur sa crête
    for (let r = 0; r < 9; r++) {
      const half = 4 + r * 2;
      for (let x = sx + 13 - half; x <= sx + 13 + half; x++) dot(ctx, x, S - 24 + r, r === 0 || x === sx + 13 - half ? "#58506a" : r % 3 === 2 ? "#221d2c" : "#322b40");
    }
    ctx.fillStyle = "#4a4553";
    ctx.fillRect(sx + 18, S - 28, 3, 7);
    ctx.fillStyle = "#6a6574";
    ctx.fillRect(sx + 18, S - 28, 1, 7);
    ctx.fillRect(sx + 17, S - 29, 5, 1);
    chimney = { x: sx + 19.5, y: S - 30 };
    for (let y = S - 15; y < S; y++) {
      for (let x = sx + 1; x <= sx + 25; x++) {
        const k = (x - sx - 1) % 4;
        dot(ctx, x, y, y === S - 1 ? WOOD[0] : k === 0 ? WOOD[1] : k === 1 ? WOOD[3] : WOOD[2]);
      }
    }
    ctx.fillStyle = WOOD[1];
    ctx.fillRect(sx + 4, S - 11, 6, 11);
    ctx.fillStyle = WOOD[0];
    ctx.fillRect(sx + 4, S - 11, 1, 11);
    dot(ctx, sx + 8, S - 6, "#ffd166");
    ctx.fillStyle = "#3a2618";
    ctx.fillRect(sx + 14, S - 12, 8, 7);
    ctx.fillStyle = "#ffcf7a";
    ctx.fillRect(sx + 15, S - 11, 6, 5);
    ctx.fillStyle = "#fff0c2";
    ctx.fillRect(sx + 15, S - 11, 2, 2);
    ctx.fillStyle = "#5a3a22";
    ctx.fillRect(sx + 17, S - 11, 1, 5);
    ctx.fillRect(sx + 15, S - 9, 6, 1);
    lights.push({ x: sx + 18, y: S - 8.5, r: 30, color: "255,190,100" });
  }
  const kx = cx + 30;
  if (kx + 34 < AW) {
    for (let x = kx - 6; x <= kx + 30; x++) {
      dot(ctx, x, S - 2, STEEL[3]);
      if ((x - kx) % 5 === 0) dot(ctx, x, S - 1, WOOD[1]);
    }
    for (let r = 0; r < 6; r++) {
      for (let x = kx + (r > 3 ? 1 : 0); x <= kx + 15 - (r > 3 ? 1 : 0); x++) {
        const c = r === 0 ? STEEL[4] : x === kx || (r > 3 && x === kx + 1) ? STEEL[3] : x >= kx + 14 ? STEEL[0] : r === 2 && (x - kx) % 4 === 2 ? STEEL[4] : STEEL[1];
        dot(ctx, x, S - 10 + r, c);
      }
    }
    for (const wx of [kx + 2, kx + 11]) {
      ctx.fillStyle = "#15161c";
      ctx.fillRect(wx, S - 4, 3, 3);
      dot(ctx, wx + 1, S - 3, STEEL[3]);
    }
    // le chargement : charbon et quelques gemmes
    const pile = [
      [1, 14, 11],
      [3, 12, 12],
      [6, 9, 13],
    ];
    for (const [a, b, y] of pile) for (let x = kx + a; x <= kx + b; x++) dot(ctx, x, S - y, (x + y) % 3 === 0 ? "#55536a" : "#2c2a35");
    dot(ctx, kx + 5, S - 12, "#43e094");
    dot(ctx, kx + 9, S - 13, "#ff5a86");
    dot(ctx, kx + 11, S - 11, "#ffd447");
    lights.push({ x: kx + 9, y: S - 12, r: 8, color: "255,120,160" });
  }
  return chimney;
}
