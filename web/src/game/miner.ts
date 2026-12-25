// Le petit mineur : un pantin dessiné pixel par pixel à chaque image (corps, barbe, casque à lampe),
// dont la pioche suit un angle continu. Contour sombre ajouté automatiquement autour de la silhouette.

import { canvas } from "./pixel";

export type Mood = "idle" | "dig" | "cheer" | "out";

const OUT = 0x1a1020;
const HELMET = [0x9a5a14, 0xd98f22, 0xf5b73b, 0xffe08a];
const SKIN = [0xa35b44, 0xd98a68, 0xf2b48c];
const BEARD = [0x3a2216, 0x5e3a24, 0x7f5233];
const SHIRT = [0x7a1f2b, 0xb8323f, 0xe25563];
const OVERALL = [0x1e2a52, 0x2f4580, 0x4565ad, 0x6487cf];
const BOOT = [0x24160f, 0x3f2819, 0x5e3d26];
const HANDLE = [0x5a3418, 0x8a5528, 0xb9793f];
const STEEL = [0x4a5262, 0x7d8899, 0xb6c0cc, 0xe8eef4];
const GOLD = 0xffd166;
const BELT = 0x3a2618;

export const MINER_W = 44;
export const MINER_H = 46;
export const OX = 18; // les pieds au milieu, en bas du tampon
export const OY = 42;

export type Pose = { theta: number; crouch: number; lift: number; lamp: boolean; blink: boolean; armsUp: boolean };

const ease = {
  out: (t: number) => 1 - (1 - t) ** 3,
  in: (t: number) => t * t,
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const IDLE = 2.78; // pioche plantée devant les pieds
export const DIG_PERIOD = 0.34;
export const DIG_HIT = 0.78; // moment du coup dans le cycle

/** La pose à l'instant t (s), selon l'humeur et le moment où elle a commencé. */
export function pose(mood: Mood, t: number, since: number, nudgeAge: number): Pose {
  const blink = t % 3.7 < 0.12;
  const breathe = Math.sin(t * 2.1) > 0.4 ? 1 : 0;
  const base: Pose = { theta: IDLE, crouch: breathe, lift: 0, lamp: true, blink, armsUp: false };
  if (mood === "dig") {
    const p = ((t - since) / DIG_PERIOD) % 1;
    if (p < 0.5) return { ...base, theta: lerp(2.5, -0.55, ease.out(p / 0.5)), crouch: p < 0.25 ? 1 : 0 };
    if (p < 0.6) return { ...base, theta: -0.55, crouch: 0 };
    if (p < DIG_HIT) return { ...base, theta: lerp(-0.55, 2.5, ease.in((p - 0.6) / (DIG_HIT - 0.6))), crouch: 1 };
    return { ...base, theta: 2.5 - Math.sin(((p - DIG_HIT) / (1 - DIG_HIT)) * Math.PI) * 0.12, crouch: 2 };
  }
  if (nudgeAge >= 0 && nudgeAge < 0.6) {
    // réponse refusée : la pioche rebondit sur la roche
    const q = nudgeAge / 0.6;
    if (q < 0.35) return { ...base, theta: lerp(IDLE, -0.3, ease.out(q / 0.35)), crouch: 0 };
    if (q < 0.48) return { ...base, theta: lerp(-0.3, 2.3, ease.in((q - 0.35) / 0.13)), crouch: 1 };
    if (q < 0.75) return { ...base, theta: lerp(2.3, 1.3, ease.out((q - 0.48) / 0.27)), crouch: 1 };
    return { ...base, theta: lerp(1.3, IDLE, ease.out((q - 0.75) / 0.25)) };
  }
  if (mood === "cheer" && t - since < 1.5) {
    const q = (t - since) / 1.5;
    return { ...base, armsUp: true, theta: Math.PI / 2, lift: Math.round(Math.abs(Math.sin(q * Math.PI * 3)) * 6 * (1 - q)), crouch: 0 };
  }
  if (mood === "out") return { ...base, lamp: false, crouch: 1 };
  return base;
}

/** Rendu du mineur dans un petit canvas ; renvoie aussi où sont sa lampe et la pointe de sa pioche. */
export class Miner {
  readonly img = canvas(MINER_W, MINER_H);
  private ctx = this.img.getContext("2d")!;
  private data = this.ctx.createImageData(MINER_W, MINER_H);
  private px = new Uint32Array(this.data.data.buffer);
  private buf = new Int32Array(MINER_W * MINER_H);
  lamp = { x: 0, y: 0 };
  tip = { x: 0, y: 0 };
  back = { x: 0, y: 0 };

  private put(x: number, y: number, c: number) {
    const bx = OX + Math.round(x);
    const by = OY + Math.round(y);
    if (bx >= 0 && bx < MINER_W && by >= 0 && by < MINER_H) this.buf[by * MINER_W + bx] = c;
  }

  private line(x0: number, y0: number, x1: number, y1: number, c: number) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.5));
    for (let i = 0; i <= n; i++) this.put(lerp(x0, x1, i / n), lerp(y0, y1, i / n), c);
  }

  render(p: Pose) {
    this.buf.fill(-1);
    const dy = p.crouch - p.lift; // le corps descend quand il plie les genoux, monte quand il saute
    const fy = -p.lift;
    const shoulder = { x: 0, y: -14 + dy };
    const phi = p.theta * 0.85 + 0.25;
    const hand = p.armsUp ? { x: -1, y: -27 + dy } : { x: shoulder.x + 6.5 * Math.sin(phi), y: shoulder.y - 6.5 * Math.cos(phi) };
    const d = { x: Math.sin(p.theta), y: -Math.cos(p.theta) };
    const n = { x: Math.cos(p.theta), y: Math.sin(p.theta) };

    // bras arrière, derrière le corps
    this.line(shoulder.x - 1, shoulder.y, hand.x - 1, hand.y, SHIRT[0]);
    // jambes et bottes
    for (let y = -7 + dy; y <= -2 + fy; y++) {
      for (let x = -3; x <= -1; x++) this.put(x, y, OVERALL[0]);
      for (let x = 1; x <= 3; x++) this.put(x, y, x === 1 ? OVERALL[2] : OVERALL[1]);
    }
    for (let x = -4; x <= -1; x++) for (let y = -1; y <= 0; y++) this.put(x, y + fy, BOOT[0]);
    for (let x = 1; x <= 4; x++) for (let y = -1; y <= 0; y++) this.put(x, y + fy, y === -1 && x < 4 ? BOOT[2] : BOOT[1]);
    // torse : chemise rouge, salopette à bretelles, ceinture
    for (let y = -15; y <= -7; y++) {
      for (let x = -5; x <= 3; x++) {
        if ((x === -5 || x === 3) && y === -15) continue;
        let c: number;
        if (y <= -13 && x !== -3 && x !== 1) c = x === -5 ? SHIRT[2] : x === 3 ? SHIRT[0] : SHIRT[1];
        else c = x === -5 ? OVERALL[3] : x <= -2 ? OVERALL[2] : x === 3 ? OVERALL[0] : OVERALL[1];
        if ((x === -3 || x === 1) && y <= -12) c = OVERALL[2];
        if ((x === -3 || x === 1) && y === -12) c = GOLD;
        if (y === -10 && x >= -2 && x <= 0) c = OVERALL[0];
        if (y === -8) c = x === -1 ? GOLD : BELT;
        this.put(x, y + dy, c);
      }
    }
    // tête, barbe, nez, œil
    for (let y = -24; y <= -15; y++) {
      for (let x = -4; x <= 5; x++) {
        const hx = x - 0.5;
        const hy = y + 19.5;
        if (hx * hx + hy * hy > 17) continue;
        const lit = -(hx * 0.6 + hy * 0.8) / 4;
        this.put(x, y + dy, SKIN[lit > 0.3 ? 2 : lit > -0.3 ? 1 : 0]);
      }
    }
    for (let y = -19; y <= -13; y++) {
      for (let x = -1; x <= 5; x++) {
        const ex = (x - 2) / 3.6;
        const ey = (y + 16.2) / 3.2;
        if (ex * ex + ey * ey > 1) continue;
        this.put(x, y + dy, BEARD[ey < -0.3 ? 2 : ex > 0.4 || ey > 0.5 ? 0 : 1]);
      }
    }
    this.put(4, -20 + dy, SKIN[2]);
    this.put(5, -20 + dy, SKIN[2]);
    this.put(5, -19 + dy, SKIN[1]);
    this.put(4, -19 + dy, BEARD[1]);
    this.put(3, -19 + dy, BEARD[1]);
    this.put(-2, -19 + dy, SKIN[0]); // oreille
    this.put(2, -21 + dy, p.blink ? SKIN[0] : OUT);
    // casque et lampe frontale
    for (let y = -29; y <= -22; y++) {
      for (let x = -5; x <= 6; x++) {
        const hx = (x - 0.5) / 5.4;
        const hy = (y + 22.5) / 5.6;
        if (y < -22 && hx * hx + hy * hy > 1) continue;
        if (y === -22 && (x < -5 || x > 6)) continue;
        const lit = -(hx * 0.6 + hy * 0.7);
        let c = HELMET[lit > 0.55 ? 3 : lit > 0.1 ? 2 : lit > -0.3 ? 1 : 0];
        if (y === -22) c = x === 6 ? HELMET[0] : HELMET[1];
        if (x === 0 && y < -23 && y > -28) c = HELMET[3];
        this.put(x, y + dy, c);
      }
    }
    this.put(5, -25 + dy, STEEL[1]);
    this.put(5, -24 + dy, STEEL[0]);
    this.put(6, -25 + dy, p.lamp ? 0xfff6cf : 0x4a4652);
    this.put(6, -24 + dy, p.lamp ? 0xffd77a : 0x3a3642);
    this.lamp = { x: 6.5, y: -24.5 + dy };
    this.back = { x: -5, y: -13 + dy };

    // la pioche : manche, puis fer recourbé
    this.line(hand.x - d.x * 2.5, hand.y - d.y * 2.5, hand.x + d.x * 8, hand.y + d.y * 8, HANDLE[1]);
    this.line(hand.x - d.x * 2.5 + n.x * 0.6, hand.y - d.y * 2.5 + n.y * 0.6, hand.x + d.x * 3, hand.y + d.y * 3, HANDLE[2]);
    const J = { x: hand.x + d.x * 8, y: hand.y + d.y * 8 };
    let tip = J;
    for (let s = -5; s <= 5; s += 0.5) {
      const bend = s * s * 0.09;
      const x = J.x + s * n.x - bend * d.x;
      const y = J.y + s * n.y - bend * d.y;
      const c = Math.abs(s) > 3.5 ? STEEL[1] : s > -1.5 && s < 0.5 ? STEEL[3] : STEEL[2];
      this.put(x, y, c);
      if (Math.abs(s) <= 2) this.put(x + d.x * 0.9, y + d.y * 0.9, STEEL[0]);
      if (y > tip.y) tip = { x, y };
    }
    this.tip = tip;
    // bras avant et mains
    this.line(shoulder.x + 1, shoulder.y, hand.x, hand.y, SHIRT[1]);
    this.line(shoulder.x + 1, shoulder.y + 1, hand.x, hand.y + 1, SHIRT[0]);
    this.put(hand.x, hand.y, SKIN[2]);
    this.put(hand.x + 1, hand.y, SKIN[1]);
    this.put(hand.x, hand.y + 1, SKIN[1]);
    if (p.armsUp) {
      this.put(hand.x + 5, hand.y, SKIN[2]);
      this.line(shoulder.x - 2, shoulder.y, hand.x + 5, hand.y + 1, SHIRT[1]);
    }

    // contour sombre autour de la silhouette
    const b = this.buf;
    const out = this.px;
    for (let y = 0; y < MINER_H; y++) {
      for (let x = 0; x < MINER_W; x++) {
        const i = y * MINER_W + x;
        let c = b[i];
        if (c < 0) {
          const near = (x > 0 && b[i - 1] >= 0) || (x < MINER_W - 1 && b[i + 1] >= 0) || (y > 0 && b[i - MINER_W] >= 0) || (y < MINER_H - 1 && b[i + MINER_W] >= 0);
          if (!near) {
            out[i] = 0;
            continue;
          }
          c = OUT;
        }
        out[i] = 0xff000000 | ((c & 0xff) << 16) | (c & 0xff00) | ((c >> 16) & 0xff);
      }
    }
    this.ctx.putImageData(this.data, 0, 0);
  }
}
