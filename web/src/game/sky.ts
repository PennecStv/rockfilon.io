// Le ciel de nuit au-dessus de la mine : étoiles qui scintillent, lune, voie lactée, nuages, montagnes,
// et de temps en temps une étoile filante, un bolide, une comète, des oiseaux ou des chauves-souris.
// Tout se dessine en coordonnées de scène (1 unité = 1 pixel d'art), la surface du sol à y = S.

import { canvas, fbm, hash, noise } from "./pixel";

const LAND = 110; // hauteur du paysage au-dessus de l'horizon
const STAR_COLORS = ["255,255,255", "207,224,255", "255,233,196", "255,208,224", "191,230,255"];

type Star = { x: number; y: number; kind: 0 | 1 | 2; a: number; sp: number; ph: number; c: string };
type Streak = { x: number; y: number; vx: number; vy: number; age: number; life: number; kind: "star" | "bolide" | "comet" };
type Spark = { x: number; y: number; vx: number; vy: number; age: number; life: number };
type Flock = { x: number; y: number; dir: 1 | -1; speed: number; birds: { dx: number; dy: number; ph: number }[] };
type Bat = { age: number; life: number; ph: number; r: number };
type Cloud = { img: HTMLCanvasElement; x: number; y: number; v: number };

const rand = Math.random;
const between = (a: number, b: number) => a + rand() * (b - a);

// oiseaux 7×4 sur trois images (ailes hautes, à plat, basses)
const BIRD = [
  ["o.....o", ".o...o.", "..o.o..", "...o..."],
  [".......", "oo...oo", "..ooo..", "...o..."],
  [".......", "...o...", "..ooo..", ".o...o."],
];
const BAT = [
  ["o.....o", "oo.o.oo", ".ooooo.", "...o..."],
  [".......", "...o...", "ooooooo", "o.....o"],
];

export class Sky {
  readonly AW: number;
  private stars: Star[] = [];
  private milky: HTMLCanvasElement;
  private land: HTMLCanvasElement;
  private grass: HTMLCanvasElement;
  private moon: HTMLCanvasElement;
  private windows: { x: number; y: number }[] = [];
  private tufts: { x: number; h: number; c: number }[] = [];
  private clouds: Cloud[] = [];
  private flies: { x: number; y: number; ph: number; sp: number }[] = [];
  private streaks: Streak[] = [];
  private sparks: Spark[] = [];
  private flocks: Flock[] = [];
  private bats: Bat[] = [];
  private next = { star: 2.5, bolide: 30, comet: 14, birds: 6, bats: 12 };

  constructor(AW: number) {
    this.AW = AW;
    // étoiles posées sur le ciel du monde : elles défilent avec la caméra
    for (let i = 0; i < AW * 1.6; i++) {
      const r = hash(i, 0, 301);
      this.stars.push({
        x: Math.floor(hash(i, 1, 302) * AW),
        y: -Math.floor(8 + hash(i, 2, 303) * 1100),
        kind: r < 0.07 ? 2 : r < 0.3 ? 1 : 0,
        a: 0.35 + hash(i, 3, 304) * 0.6,
        sp: 0.6 + hash(i, 4, 305) * 2.4,
        ph: hash(i, 5, 306) * 6.28,
        c: STAR_COLORS[Math.floor(hash(i, 6, 307) * STAR_COLORS.length)],
      });
    }
    this.milky = this.buildMilky();
    this.land = this.buildLand();
    this.grass = this.buildGrass();
    this.moon = this.buildMoon();
    for (let i = 0; i < 5; i++) this.clouds.push({ img: this.buildCloud(i), x: hash(i, 9, 310) * AW, y: 70 + hash(i, 8, 311) * 170, v: 1.2 + hash(i, 7, 312) * 3 });
    for (let i = 0; i < Math.round(AW / 42); i++) this.flies.push({ x: hash(i, 1, 320) * AW, y: 4 + hash(i, 2, 321) * 30, ph: hash(i, 3, 322) * 50, sp: 0.5 + hash(i, 4, 323) });
  }

  private buildMilky() {
    const H = 1100;
    const c = canvas(this.AW, H);
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(this.AW, H);
    const d = img.data;
    // une bande diagonale de poussière d'étoiles, très discrète
    const x0 = this.AW * 0.05;
    const y0 = H - 900;
    const x1 = this.AW * 0.98;
    const y1 = H - 150;
    const len = Math.hypot(x1 - x0, y1 - y0);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < this.AW; x++) {
        const dist = Math.abs((y1 - y0) * x - (x1 - x0) * y + x1 * y0 - y1 * x0) / len;
        const band = Math.exp(-((dist / 70) ** 2));
        if (band < 0.05) continue;
        const n = fbm(x / 46, y / 46, 330);
        let a = band * Math.max(0, n - 0.38) * 0.55;
        if (hash(x, y, 331) > 0.992 - band * 0.012) a = Math.max(a, 0.5 * band);
        if (a < 0.02) continue;
        const o = (y * this.AW + x) * 4;
        const warm = fbm(x / 90, y / 90, 332);
        d[o] = 150 + warm * 80;
        d[o + 1] = 140 + warm * 40;
        d[o + 2] = 220;
        d[o + 3] = Math.min(255, a * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  /** Montagnes lointaines enneigées, collines et sapins, quelques fenêtres allumées. */
  private buildLand() {
    const W = this.AW;
    const c = canvas(W, LAND);
    const ctx = c.getContext("2d")!;
    // crêtes : bruit « plié » pour des sommets pointus plutôt que des plateaux
    const ridge = (x: number) => 1 - Math.abs(fbm(x / 96, 0.5, 91) * 2 - 1);
    const far = (x: number) => 22 + 58 * ridge(x) ** 1.3 + 4 * noise(x / 11, 0.5, 92);
    const near = (x: number) => 10 + 22 * fbm(x / 70, 3.5, 93);
    for (let x = 0; x < W; x++) {
      const hf = Math.round(far(x));
      const slope = far(x + 1) - far(x - 1); // versant tourné vers la lune (à droite) plus clair
      const snow = Math.max(0, (hf - 60) * 0.3);
      for (let y = LAND - hf; y < LAND; y++) {
        const depth = y - (LAND - hf);
        let col = slope < 0 ? "#2a2652" : "#1f1c40";
        if (depth < snow) col = depth < 1 ? "#c9cbe6" : slope < 0 ? "#9799c4" : "#626493";
        if (y > LAND - 20) col = slope < 0 ? "#2a2650" : "#24204a"; // brume au pied des montagnes
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    for (let x = 0; x < W; x++) {
      const hn = Math.round(near(x));
      ctx.fillStyle = "#13112a";
      ctx.fillRect(x, LAND - hn, 1, hn);
      ctx.fillStyle = "#1d1a3b";
      ctx.fillRect(x, LAND - hn, 1, 1);
    }
    // sapins en silhouette sur les collines
    for (let x = 0; x < W; x++) {
      if (hash(x, 0, 94) > 0.09) continue;
      const base = LAND - Math.round(near(x)) + 1;
      const th = 6 + Math.floor(hash(x, 1, 95) * 12);
      for (let r = 0; r < th; r++) {
        const half = Math.floor(r * 0.4) - (r % 4 === 3 ? 1 : 0); // étages de branches
        ctx.fillStyle = "#0c0b1c";
        ctx.fillRect(x - Math.max(0, half), base - th + r, Math.max(1, half * 2 + 1), 1);
      }
      ctx.fillRect(x, base, 1, 2);
    }
    // quelques fenêtres de hameau
    for (let x = 8; x < W - 8; x++) {
      if (hash(x, 2, 96) > 0.0045) continue;
      const y = LAND - Math.round(near(x)) + 4;
      this.windows.push({ x, y });
      ctx.fillStyle = "#2a2140";
      ctx.fillRect(x - 3, y - 3, 7, 5);
      ctx.fillStyle = "#3a2c4f";
      ctx.fillRect(x - 4, y - 4, 9, 1);
    }
    return c;
  }

  /** L'herbe de la prairie : brins, fleurs et cailloux, posés sur la surface. */
  private buildGrass() {
    const W = this.AW;
    const H = 10;
    const c = canvas(W, H);
    const ctx = c.getContext("2d")!;
    const G = ["#132a1c", "#1c3d25", "#27552e", "#377039", "#4f8c45", "#73ad5a"];
    for (let x = 0; x < W; x++) {
      const tall = noise(x / 9, 0, 401) * 4 + hash(x, 0, 402) * 3;
      const h = Math.round(1 + tall);
      for (let y = 0; y < h; y++) {
        ctx.fillStyle = G[Math.min(5, 1 + Math.floor(((y + 1) / h) * 4) + (hash(x, y, 403) < 0.2 ? 1 : 0))];
        ctx.fillRect(x, H - 1 - y, 1, 1);
      }
      ctx.fillStyle = G[0];
      ctx.fillRect(x, H - 1, 1, 1);
      const f = hash(x, 1, 404);
      if (f < 0.025) {
        ctx.fillStyle = ["#f2eee6", "#ffd75e", "#ff9ec4", "#8fb8ff"][Math.floor(f * 160)];
        ctx.fillRect(x, H - 1 - h, 1, 1);
      } else if (f > 0.985) {
        ctx.fillStyle = "#4e4a55";
        ctx.fillRect(x, H - 3, 3, 2);
        ctx.fillStyle = "#7a7480";
        ctx.fillRect(x, H - 3, 2, 1);
      }
      if (hash(x, 2, 405) < 0.045) this.tufts.push({ x, h: 4 + Math.floor(hash(x, 3, 406) * 4), c: Math.floor(hash(x, 4, 407) * 3) });
    }
    return c;
  }

  private buildMoon() {
    const c = canvas(26, 26);
    const ctx = c.getContext("2d")!;
    const R = 11;
    const craters = [
      [-4, -3, 3],
      [3, 2, 2.4],
      [-1, 5, 1.8],
      [5, -4, 1.6],
      [-6, 3, 1.4],
    ];
    for (let y = 0; y < 26; y++) {
      for (let x = 0; x < 26; x++) {
        const dx = x - 13 + 0.5;
        const dy = y - 13 + 0.5;
        const r = Math.hypot(dx, dy);
        if (r > R) continue;
        const lit = (-dx * 0.5 - dy * 0.4) / R; // lumière venant d'en haut à gauche
        let col = lit > 0.35 ? "#fbf7ec" : lit > -0.05 ? "#e9e2d2" : lit > -0.45 ? "#cfc7b6" : "#a9a196";
        for (const [cx, cy, cr] of craters) {
          const d = Math.hypot(dx - cx, dy - cy);
          if (d < cr) col = d > cr - 0.9 && dx - cx < 0 ? "#b5ad9f" : "#c9c1b0";
        }
        if (r > R - 0.8) col = "#a39b8f";
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return c;
  }

  private buildCloud(i: number) {
    const W = 60 + Math.floor(hash(i, 1, 340) * 70);
    const H = 12 + Math.floor(hash(i, 2, 341) * 8);
    const c = canvas(W, H);
    const ctx = c.getContext("2d")!;
    const dens = (x: number, y: number) => {
      const ex = (x - W / 2) / (W / 2);
      const ey = (y - H * 0.6) / (H * 0.5);
      return 1 - (ex * ex + ey * ey * 1.6) + (fbm(x / 9, y / 6, 342 + i) - 0.5) * 1.3;
    };
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (dens(x, y) < 0.35) continue;
        const top = dens(x, y - 2) < 0.35;
        const bottom = dens(x, y + 1) < 0.35;
        ctx.fillStyle = top ? "#5d5a8c" : bottom ? "#191730" : dens(x, y - 4) < 0.35 ? "#3a3766" : "#272448";
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return c;
  }

  /** Fait vivre le ciel : apparitions rares, déplacements. */
  update(dt: number, S: number, cx: number, still: boolean) {
    if (still) return;
    const visible = S > 70;
    for (const k of Object.keys(this.next) as (keyof typeof this.next)[]) this.next[k] -= dt;
    if (visible && this.next.star <= 0) {
      this.next.star = between(6, 15);
      const left = rand() < 0.5;
      const a = between(0.35, 0.75);
      const v = between(260, 380);
      this.streaks.push({ x: between(0.15, 0.9) * this.AW, y: S - between(150, Math.min(380, S)), vx: (left ? -1 : 1) * Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: between(0.45, 0.8), kind: "star" });
    }
    if (visible && this.next.bolide <= 0) {
      this.next.bolide = between(35, 70);
      const left = rand() < 0.5;
      const a = between(0.3, 0.55);
      this.streaks.push({ x: between(0.2, 0.8) * this.AW, y: S - between(170, Math.min(360, S)), vx: (left ? -1 : 1) * Math.cos(a) * 150, vy: Math.sin(a) * 150, age: 0, life: between(1.3, 1.9), kind: "bolide" });
    }
    if (visible && this.next.comet <= 0) {
      this.next.comet = between(80, 140);
      const left = rand() < 0.5;
      this.streaks.push({ x: left ? this.AW + 20 : -20, y: S - between(200, Math.min(330, S)), vx: (left ? -1 : 1) * between(16, 22), vy: between(1, 3), age: 0, life: 26, kind: "comet" });
    }
    if (visible && this.next.birds <= 0) {
      this.next.birds = between(18, 34);
      const dir = rand() < 0.5 ? 1 : -1;
      const n = 3 + Math.floor(rand() * 5);
      this.flocks.push({
        x: dir > 0 ? -30 : this.AW + 30,
        y: S - between(80, Math.min(220, S - 10)),
        dir,
        speed: between(22, 32),
        birds: Array.from({ length: n }, (_, i) => ({ dx: -Math.ceil(i / 2) * 9 * dir, dy: Math.ceil(i / 2) * 5 * (i % 2 ? -1 : 1) * 0.8, ph: rand() * 3 })),
      });
    }
    if (visible && this.next.bats <= 0) {
      this.next.bats = between(22, 40);
      for (let i = 0; i < 1 + Math.floor(rand() * 2); i++) this.bats.push({ age: 0, life: between(7, 11), ph: rand() * 6, r: between(18, 34) });
    }

    for (const s of this.streaks) {
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.kind === "bolide" && rand() < dt * 30) this.sparks.push({ x: s.x, y: s.y, vx: s.vx * 0.2 + between(-15, 15), vy: between(-5, 20), age: 0, life: between(0.3, 0.7) });
    }
    this.streaks = this.streaks.filter((s) => s.age < s.life);
    for (const p of this.sparks) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 40 * dt;
    }
    this.sparks = this.sparks.filter((p) => p.age < p.life);
    for (const f of this.flocks) f.x += f.dir * f.speed * dt;
    this.flocks = this.flocks.filter((f) => f.x > -80 && f.x < this.AW + 80);
    for (const b of this.bats) b.age += dt;
    this.bats = this.bats.filter((b) => b.age < b.life);
    this.batAnchor = cx;
    for (const c of this.clouds) {
      c.x += c.v * dt;
      if (c.x > this.AW + 10) c.x = -c.img.width - 10;
    }
  }
  private batAnchor = 0;

  /** Le fond : dégradé, voie lactée, étoiles, lune, nuages, traînées, montagnes. */
  drawBack(ctx: CanvasRenderingContext2D, S: number, t: number, moonX: number) {
    if (S <= 0) return;
    const W = this.AW;
    const g = ctx.createLinearGradient(0, S - 460, 0, S);
    g.addColorStop(0, "#04051a");
    g.addColorStop(0.45, "#0b0e2e");
    g.addColorStop(0.75, "#1a1842");
    g.addColorStop(0.92, "#35254f");
    g.addColorStop(1, "#4d2d55");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, S);
    ctx.drawImage(this.milky, 0, S - this.milky.height);

    for (const s of this.stars) {
      const y = S + s.y;
      if (y < 0 || y >= S - 4) continue;
      const tw = 0.55 + 0.45 * Math.sin(t * s.sp + s.ph);
      const a = s.a * tw * Math.min(1, (S - y) / 60); // les étoiles pâlissent près de l'horizon
      ctx.fillStyle = `rgba(${s.c},${a})`;
      ctx.fillRect(s.x, y, 1, 1);
      if (s.kind >= 1) {
        ctx.fillStyle = `rgba(${s.c},${a * 0.32})`;
        ctx.fillRect(s.x - 1, y, 1, 1);
        ctx.fillRect(s.x + 1, y, 1, 1);
        ctx.fillRect(s.x, y - 1, 1, 1);
        ctx.fillRect(s.x, y + 1, 1, 1);
      }
      if (s.kind === 2) {
        const arm = tw > 0.85 ? 3 : 2; // les plus belles s'illuminent en croix
        ctx.fillStyle = `rgba(${s.c},${a * 0.22})`;
        ctx.fillRect(s.x - arm, y, arm - 1, 1);
        ctx.fillRect(s.x + 2, y, arm - 1, 1);
        ctx.fillRect(s.x, y - arm, 1, arm - 1);
        ctx.fillRect(s.x, y + 2, 1, arm - 1);
      }
    }

    // la lune et son halo
    const mx = Math.round(W * moonX);
    const my = Math.round(S - Math.min(S * 0.62, 150));
    const halo = ctx.createRadialGradient(mx, my, 4, mx, my, 80);
    halo.addColorStop(0, "rgba(220,228,255,0.28)");
    halo.addColorStop(0.25, "rgba(200,212,255,0.1)");
    halo.addColorStop(1, "rgba(200,212,255,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(mx - 80, my - 80, 160, 160);
    ctx.drawImage(this.moon, mx - 13, my - 13);

    ctx.globalAlpha = 0.88;
    for (const c of this.clouds) {
      const y = Math.round(S - c.y);
      if (y > -20 && y < S - 20) ctx.drawImage(c.img, Math.round(c.x), y);
    }
    ctx.globalAlpha = 1;

    this.drawStreaks(ctx);
    ctx.drawImage(this.land, 0, S - LAND);
    // lueur chaude au ras de l'horizon
    const hz = ctx.createLinearGradient(0, S - 40, 0, S);
    hz.addColorStop(0, "rgba(255,140,120,0)");
    hz.addColorStop(1, "rgba(255,140,120,0.08)");
    ctx.fillStyle = hz;
    ctx.fillRect(0, S - 40, W, 40);
  }

  private drawStreaks(ctx: CanvasRenderingContext2D) {
    for (const s of this.streaks) {
      const p = s.age / s.life;
      const fade = s.kind === "comet" ? Math.min(1, s.age / 3, (s.life - s.age) / 3) : Math.min(1, p * 8, (1 - p) * 3);
      const sp = Math.hypot(s.vx, s.vy);
      const ux = s.vx / sp;
      const uy = s.vy / sp;
      if (s.kind === "comet") {
        // queue de poussière (large, courbée vers le haut) et queue d'ions (fine, bleutée)
        const tx = -ux;
        const ty = -uy - 0.25;
        const len = 70;
        const grad = ctx.createLinearGradient(s.x, s.y, s.x + tx * len, s.y + ty * len);
        grad.addColorStop(0, `rgba(225,240,255,${0.5 * fade})`);
        grad.addColorStop(1, "rgba(225,240,255,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - 1.5);
        ctx.quadraticCurveTo(s.x + tx * len * 0.5, s.y + ty * len * 0.5 - 6, s.x + tx * len, s.y + ty * len - 9);
        ctx.lineTo(s.x + tx * len, s.y + ty * len + 5);
        ctx.quadraticCurveTo(s.x + tx * len * 0.5, s.y + ty * len * 0.5 + 3, s.x, s.y + 1.5);
        ctx.fill();
        const ion = ctx.createLinearGradient(s.x, s.y, s.x - ux * 95, s.y - uy * 95);
        ion.addColorStop(0, `rgba(140,190,255,${0.6 * fade})`);
        ion.addColorStop(1, "rgba(140,190,255,0)");
        ctx.strokeStyle = ion;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - ux * 95, s.y - uy * 95);
        ctx.stroke();
        glowAt(ctx, s.x, s.y, 9, `rgba(210,240,255,${0.55 * fade})`);
        ctx.fillStyle = `rgba(255,255,255,${fade})`;
        ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
        continue;
      }
      const big = s.kind === "bolide";
      const len = big ? 46 : 26;
      const grad = ctx.createLinearGradient(s.x, s.y, s.x - ux * len, s.y - uy * len);
      if (big) {
        grad.addColorStop(0, `rgba(255,245,210,${fade})`);
        grad.addColorStop(0.3, `rgba(255,150,60,${0.7 * fade})`);
        grad.addColorStop(1, "rgba(200,40,20,0)");
      } else {
        grad.addColorStop(0, `rgba(255,255,255,${0.95 * fade})`);
        grad.addColorStop(1, "rgba(180,200,255,0)");
      }
      ctx.strokeStyle = grad;
      ctx.lineWidth = big ? 1.8 : 0.9;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - ux * len, s.y - uy * len);
      ctx.stroke();
      glowAt(ctx, s.x, s.y, big ? 10 : 4, big ? `rgba(255,200,120,${0.6 * fade})` : `rgba(220,230,255,${0.5 * fade})`);
      if (big && p > 0.92) glowAt(ctx, s.x, s.y, 18, `rgba(255,230,180,${(p - 0.92) * 8})`); // dernier éclat
    }
    for (const p of this.sparks) {
      ctx.fillStyle = `rgba(255,${150 + 80 * (1 - p.age / p.life)},70,${1 - p.age / p.life})`;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
  }

  /** L'herbe qui ondule, devant les montagnes et derrière le chevalement. */
  drawGrass(ctx: CanvasRenderingContext2D, S: number, t: number, still: boolean) {
    if (S <= -12) return;
    ctx.drawImage(this.grass, 0, S - this.grass.height);
    const G = ["#2f6334", "#46843f", "#6aa64f"];
    for (const tf of this.tufts) {
      const sway = still ? 0 : Math.round(Math.sin(t * 1.4 + tf.x * 0.09) * 1.2);
      for (let y = 0; y < tf.h; y++) {
        ctx.fillStyle = G[Math.min(2, Math.floor((y / tf.h) * 3))];
        const off = y > tf.h * 0.55 ? sway : 0;
        ctx.fillRect(tf.x + off, S - 1 - y, 1, 1);
        if (y > 1 && y < tf.h - 1 && tf.c > 0) ctx.fillRect(tf.x + off + (tf.c === 1 ? -1 : 1), S - 1 - y + 1, 1, 1);
      }
    }
  }

  /** Ce qui vit au-dessus de la prairie : fenêtres du hameau, oiseaux, chauves-souris, lucioles. */
  drawLife(ctx: CanvasRenderingContext2D, S: number, t: number, still: boolean) {
    if (S <= -12) return;
    const W = this.AW;
    // fenêtres du hameau : petites lueurs chaudes
    for (const w of this.windows) {
      const y = S - LAND + w.y;
      if (y < 0) continue;
      ctx.fillStyle = "#ffcf7a";
      ctx.fillRect(w.x - 1, y - 1, 1, 2);
      ctx.fillRect(w.x + 1, y - 1, 1, 2);
      glowAt(ctx, w.x + 0.5, y, 5, "rgba(255,190,110,0.35)");
    }
    // oiseaux et chauves-souris : silhouettes éclairées par la lune
    for (const f of this.flocks) {
      for (const b of f.birds) {
        const frame = BIRD[Math.floor(t * 7 + b.ph) % 3];
        const x = Math.round(f.x + b.dx);
        const y = Math.round(f.y + b.dy + Math.sin(t * 2 + b.ph) * 1.5);
        pix(ctx, frame, x, y, "#6d6a96");
      }
    }
    for (const b of this.bats) {
      const k = b.age + b.ph;
      const x = Math.round(this.batAnchor + Math.sin(k * 1.7) * b.r + Math.sin(k * 4.3) * 4);
      const y = Math.round(S - 82 + Math.sin(k * 2.9) * 10 + Math.cos(k * 1.3) * 6);
      const fade = Math.min(1, b.age, b.life - b.age);
      ctx.globalAlpha = fade;
      pix(ctx, BAT[Math.floor(t * 10 + b.ph) % 2], x - 3, y, "#0c0a18");
      ctx.globalAlpha = 1;
    }
    // lucioles au ras de l'herbe
    for (const f of this.flies) {
      const k = t * f.sp + f.ph;
      const x = still ? f.x : f.x + Math.sin(k * 0.31) * 22 + Math.sin(k * 0.83) * 6;
      const y = S - (still ? f.y : f.y + Math.sin(k * 0.47) * 6 + Math.sin(k * 1.3) * 2);
      const on = still ? 0.7 : Math.max(0, Math.sin(k * 1.6)) ** 0.6;
      if (on < 0.05 || x < 0 || x > W) continue;
      glowAt(ctx, x, y, 6, `rgba(215,255,110,${0.35 * on})`);
      ctx.fillStyle = `rgba(240,255,180,${on})`;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
  }
}

function pix(ctx: CanvasRenderingContext2D, rows: string[], x0: number, y0: number, color: string) {
  ctx.fillStyle = color;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] !== ".") ctx.fillRect(x0 + x, y0 + y, 1, 1);
  });
}

/** Halo lumineux doux (dégradé radial). */
export function glowAt(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.replace(/[\d.]+\)$/, "0)"));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
