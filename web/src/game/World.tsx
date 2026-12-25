import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { STRATA, TIER_COLOR, type Tier } from "./geology";
import { DIG_HIT, DIG_PERIOD, Miner, OX, OY, pose, type Mood } from "./miner";
import { bake, canvas, hash, noise } from "./pixel";
import { glowAt, Sky } from "./sky";
import { ORES } from "./sprites";
import { drawHeadframe, drawProps, type SurfaceLight } from "./surface";
import { CHUNK, edgeL, edgeR, SHAFT_HALF, terrainFor } from "./terrain";

export type Find = { depth: number; tier: Tier; label: string };

type Props = {
  w: number;
  h: number;
  surface: number; // y de la surface, en px écran (négatif quand la caméra est descendue)
  scale: number; // px écran par mètre
  depth: number; // fond du puits, en mètres
  finds: Find[];
  lamp?: number; // 1 = lampe pleine ; en dessous, elle vacille et faiblit (fin du temps)
  cxRatio?: number; // position horizontale du puits
  moonX?: number;
  burst?: { key: number; tier: Tier } | null; // éclats au dernier minerai trouvé
  mood?: Mood;
  nudge?: number; // change à chaque réponse refusée : la pioche rebondit
  miner?: "bottom" | "surface" | "none";
  plates?: boolean; // noms des minerais à côté de chaque gisement
  onHit?: () => void; // chaque coup de pioche
};

const ORE = 16;
const TIER_RGB: Record<Tier, string> = { 1: "160,160,190", 2: "240,170,120", 3: "255,212,71", 4: "67,224,148", 5: "182,233,255", 6: "255,63,118" };

/** Mise à l'échelle : un pixel d'art fait un nombre entier de pixels physiques (net sur tous les écrans). */
export function layout(w: number, h: number, surface: number, scale: number, cxRatio: number) {
  const dpr = Math.min(2, typeof window === "undefined" ? 1 : window.devicePixelRatio || 1);
  const P = Math.max(2, Math.round(2 * dpr));
  const u = P / dpr; // px écran (CSS) par pixel d'art
  const AW = Math.ceil((w * dpr) / P);
  const AH = Math.ceil((h * dpr) / P);
  return { dpr, P, u, AW, AH, S: Math.round(surface / u), k: scale / u, cx: Math.floor(AW * cxRatio) };
}

/** Les minerais incrustés dans les parois, en alternance, sans se chevaucher. */
function orePositions(finds: Find[], S: number, k: number, cx: number) {
  const lastTop: Record<number, number> = { [-1]: -1e9, [1]: -1e9 };
  return finds.map((f, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const top = Math.max(S + 4, Math.round(S + f.depth * k) - ORE + 2, lastTop[side] + ORE + 1);
    lastTop[side] = top;
    return { ...f, side, x: side < 0 ? cx - SHAFT_HALF - ORE + 1 : cx + SHAFT_HALF - 1, y: top };
  });
}

type Particle = { x: number; y: number; vx: number; vy: number; age: number; life: number; c: string; g: number; glow: boolean; floor: number };

/** La scène : ciel animé, paysage, coupe géologique, puits boisé, le mineur et sa lumière.
 *  Dessinée en continu (requestAnimationFrame) ; les props ne font que déplacer la caméra et le mineur. */
export function World(props: Props) {
  const { w, h, surface, scale, finds, cxRatio = 0.5, plates = true } = props;
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef(props);
  live.current = props;
  const reduce = useReducedMotion();
  const still = useRef(!!reduce);
  still.current = !!reduce;
  const L = layout(w, h, surface, scale, cxRatio);

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    const st = {
      sky: null as Sky | null,
      miner: new Miner(),
      particles: [] as Particle[],
      smoke: [] as { x: number; y: number; age: number }[],
      mood: "idle" as Mood,
      since: 0,
      nudgeKey: live.current.nudge ?? 0,
      nudgeAt: -10,
      sparked: true,
      burstKey: live.current.burst?.key ?? null,
      cycle: -1,
      wheel: 0,
      smokeT: 0,
      light: canvas(1, 1),
      bloom: canvas(1, 1),
      vignette: canvas(1, 1),
    };
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      draw(ctx, cv, live.current, st, (now - t0) / 1000, dt, still.current);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const ores = orePositions(finds, L.S, L.k, L.cx);
  return (
    <div className="absolute inset-0" aria-hidden="true">
      <canvas ref={ref} width={Math.round(w * L.dpr)} height={Math.round(h * L.dpr)} className="absolute top-0 left-0" style={{ width: w, height: h }} />
      {plates &&
        ores.map((o) => {
          const top = (o.y + ORE / 2) * L.u - 13;
          if (top > h + 40 || top < 90) return null; // jamais sous le tableau de bord
          const room = o.side < 0 ? o.x * L.u - 14 : w - (o.x + ORE) * L.u - 14;
          return (
            <span
              key={o.depth}
              className="plate absolute overflow-hidden px-2.5 py-0.5 text-[20px] text-ellipsis whitespace-nowrap"
              style={{
                top,
                left: o.side > 0 ? (o.x + ORE) * L.u + 10 : undefined,
                right: o.side < 0 ? w - o.x * L.u + 10 : undefined,
                maxWidth: Math.min(320, room),
                color: TIER_COLOR[o.tier],
                ["--tint" as string]: TIER_COLOR[o.tier],
              }}
            >
              {o.label.charAt(0).toUpperCase() + o.label.slice(1)}
            </span>
          );
        })}
    </div>
  );
}

type State = {
  sky: Sky | null;
  miner: Miner;
  particles: Particle[];
  smoke: { x: number; y: number; age: number }[];
  mood: Mood;
  since: number;
  nudgeKey: number;
  nudgeAt: number;
  sparked: boolean;
  burstKey: number | null;
  cycle: number;
  wheel: number;
  smokeT: number;
  light: HTMLCanvasElement;
  bloom: HTMLCanvasElement;
  vignette: HTMLCanvasElement;
};

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function draw(ctx: CanvasRenderingContext2D, cv: HTMLCanvasElement, p: Props, st: State, time: number, dt: number, still: boolean) {
  const { P, AW, AH, S, k, cx } = layout(p.w, p.h, p.surface, p.scale, p.cxRatio ?? 0.5);
  if (cv.width !== Math.round(p.w * Math.min(2, window.devicePixelRatio || 1))) return; // le canvas se redimensionne
  const t = still ? 0 : time;
  const B = Math.max(S, Math.round(S + p.depth * k)); // fond du puits
  const terrain = terrainFor(AW, k, cx);
  if (!st.sky || st.sky.AW !== AW) st.sky = new Sky(AW);
  const sky = st.sky;
  const mood = p.mood ?? "idle";
  if (mood !== st.mood) {
    st.mood = mood;
    st.since = time;
    st.cycle = -1;
  }
  if ((p.nudge ?? 0) !== st.nudgeKey) {
    st.nudgeKey = p.nudge ?? 0;
    st.nudgeAt = time;
    st.sparked = false;
  }

  ctx.setTransform(P, 0, 0, P, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#0a0910";
  ctx.fillRect(0, 0, AW, AH);

  // --- ciel et paysage
  sky.update(dt, S, cx, still);
  sky.drawBack(ctx, S, t, p.moonX ?? 0.82);

  // --- sous-sol : tranches de roche prêtes à l'emploi, plus une d'avance par image
  const j0 = Math.max(0, Math.floor(-S / CHUNK));
  const j1 = Math.floor((AH - S) / CHUNK);
  for (let j = j0; j <= j1; j++) if (S + (j + 1) * CHUNK > 0) ctx.drawImage(terrain.chunk(j).img, 0, S + j * CHUNK);
  for (let j = j1 + 1; j <= j1 + 3; j++) {
    if (!terrain.has(j)) {
      terrain.chunk(j);
      break;
    }
  }

  // --- le puits creusé, du sol jusqu'au mineur
  const shaftLights: { x: number; y: number }[] = [];
  if (B > S) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, S, AW, B - S);
    ctx.clip();
    for (let j = j0; j <= Math.floor((Math.min(B, AH) - S) / CHUNK); j++) ctx.drawImage(terrain.shaft(j), cx - SHAFT_HALF - 3, S + j * CHUNK);
    ctx.restore();
    // gravats au fond
    const P0 = STRATA[terrain.layer(cx, B - S)].ramp;
    for (let x = edgeL(cx, B - S) + 1; x < edgeR(cx, B - S); x++) {
      const hgt = Math.floor(hash(x, Math.round((B - S) / 2), 501) * 3);
      for (let y = 0; y < hgt; y++) {
        ctx.fillStyle = P0[y === hgt - 1 ? 4 : 2];
        ctx.fillRect(x, B - 1 - y, 1, 1);
      }
    }
    // lanternes accrochées le long du puits
    for (let i = 0, y = S + 44; y < B - 40; i++, y += 72) {
      if (y < -10 || y > AH + 10) continue;
      const lx = i % 2 ? cx + SHAFT_HALF - 7 : cx - SHAFT_HALF + 5;
      ctx.fillStyle = "#2b2630";
      ctx.fillRect(lx, y - 2, 3, 1);
      ctx.fillRect(lx + 1, y - 1, 1, 1);
      ctx.fillStyle = "#ffcf6a";
      ctx.fillRect(lx, y, 3, 4);
      ctx.fillStyle = "#fff3c4";
      ctx.fillRect(lx + 1, y + 1, 1, 2);
      shaftLights.push({ x: lx + 1.5, y: y + 2 });
    }
  }

  // --- surface : herbe, cabane, wagonnet, chevalement
  const surfaceLights: SurfaceLight[] = [];
  let wheel = { wheelX: cx - 9, wheelY: S - 71 };
  if (S > -100) {
    sky.drawGrass(ctx, S, t, still);
    const chimney = drawProps(ctx, cx, S, AW, surfaceLights);
    if (mood === "dig") st.wheel += dt * 7;
    wheel = drawHeadframe(ctx, cx, S, st.wheel, t, B > S + 2, surfaceLights);
    if (chimney && !still) {
      st.smokeT -= dt;
      if (st.smokeT <= 0) {
        st.smokeT = 0.45;
        st.smoke.push({ x: chimney.x, y: chimney.y, age: 0 });
      }
    }
    for (const s of st.smoke) {
      s.age += dt;
      const r = 1.5 + s.age * 1.4;
      ctx.fillStyle = `rgba(150,145,175,${0.22 * Math.max(0, 1 - s.age / 5)})`;
      ctx.beginPath();
      ctx.arc(s.x + s.age * 4 + Math.sin(s.age * 1.7) * 2, s.y - s.age * 7, r, 0, Math.PI * 2);
      ctx.fill();
    }
    st.smoke = st.smoke.filter((s) => s.age < 5);
  }

  // --- minerais trouvés
  const ores = orePositions(p.finds, S, k, cx);
  for (const o of ores) if (o.y > -ORE && o.y < AH) ctx.drawImage(bake(ORES[o.tier]), o.x, o.y);

  // --- le mineur, sa corde et sa lampe
  const where = p.miner ?? "bottom";
  const flip = where === "surface";
  const mx = where === "surface" ? cx + SHAFT_HALF + 14 : cx - 2;
  const my = where === "surface" ? S - 1 : B - 1;
  const nudgeAge = time - st.nudgeAt;
  const ps = pose(mood, still ? 0 : time, st.since, nudgeAge);
  const m = st.miner;
  let lamp = { x: 0, y: 0, on: false };
  if (where !== "none") {
    m.render(ps);
    const dir = flip ? -1 : 1;
    if (where === "bottom" && B > S + 30) {
      const bx = mx + m.back.x * dir;
      const by = my + m.back.y;
      for (let y = Math.max(wheel.wheelY, -1); y < by - 6; y++) {
        ctx.fillStyle = y % 3 === 0 ? "#7a6040" : "#b89a6a";
        ctx.fillRect(wheel.wheelX, y, 1, 1);
      }
      ctx.strokeStyle = "#b89a6a";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(wheel.wheelX + 0.5, by - 6);
      ctx.lineTo(bx + 0.5, by + 0.5);
      ctx.stroke();
    }
    if (flip) {
      ctx.save();
      ctx.translate(mx + 1, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(m.img, -OX, my - OY);
      ctx.restore();
    } else ctx.drawImage(m.img, mx - OX, my - OY);
    lamp = { x: mx + m.lamp.x * dir, y: my + m.lamp.y, on: ps.lamp };

    // coups de pioche : éclats de roche, étincelles, son
    if (mood === "dig" && !still) {
      const cycle = Math.floor((time - st.since) / DIG_PERIOD - DIG_HIT);
      if (cycle !== st.cycle) {
        if (cycle >= 0) {
          const ramp = STRATA[terrain.layer(cx, B - S)].ramp;
          const tx = mx + m.tip.x;
          const ty = my + Math.min(0, m.tip.y);
          for (let i = 0; i < 7; i++)
            st.particles.push({ x: tx, y: ty, vx: rnd(-60, 60), vy: rnd(-110, -40), age: 0, life: rnd(0.4, 0.8), c: ramp[1 + Math.floor(Math.random() * 5)], g: 320, glow: false, floor: my + 1 });
          for (let i = 0; i < 3; i++)
            st.particles.push({ x: tx, y: ty, vx: rnd(-90, 90), vy: rnd(-120, -30), age: 0, life: rnd(0.15, 0.35), c: "#ffe28a", g: 200, glow: true, floor: my + 1 });
          p.onHit?.();
        }
        st.cycle = cycle;
      }
    }
    if (!st.sparked && nudgeAge > 0.29) {
      st.sparked = true;
      for (let i = 0; i < 9; i++)
        st.particles.push({ x: mx + m.tip.x * dir, y: my - 1, vx: rnd(-80, 80), vy: rnd(-140, -50), age: 0, life: rnd(0.2, 0.45), c: i % 2 ? "#fff3c4" : "#ffb347", g: 260, glow: true, floor: my + 1 });
    }
  }

  // éclats du minerai qu'on vient de toucher
  if (p.burst && p.burst.key !== st.burstKey) {
    st.burstKey = p.burst.key;
    const o = ores[ores.length - 1];
    if (o && !still) {
      const colors = Object.values(ORES[p.burst.tier].colors).slice(1);
      const n = 18 + p.burst.tier * 7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
        const v = rnd(50, 110) * (1 + p.burst.tier * 0.12);
        st.particles.push({ x: o.x + ORE / 2, y: o.y + ORE / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, age: 0, life: rnd(0.7, 1.3), c: colors[i % colors.length], g: 160, glow: p.burst.tier >= 3, floor: 1e9 });
      }
    }
  }

  // particules non lumineuses (dans la lumière de la scène)
  for (const q of st.particles) {
    q.age += dt;
    q.vy += q.g * dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    if (q.y > q.floor) {
      q.y = q.floor;
      q.vy *= -0.3;
      q.vx *= 0.6;
    }
    if (!q.glow) {
      ctx.fillStyle = q.c;
      ctx.fillRect(Math.round(q.x), Math.round(q.y), 1, 1);
    }
  }
  st.particles = st.particles.filter((q) => q.age < q.life);

  // --- l'obscurité de la mine, percée par les lumières
  const top = Math.max(0, S);
  const flick = (p.lamp ?? 1) >= 1 ? 1 : Math.max(0.15, (p.lamp ?? 1) * (0.82 + 0.18 * noise(time * 14, 0, 7)) * (hash(Math.floor(time * 7), 0, 9) < (1 - (p.lamp ?? 1)) * 0.35 ? 0.5 : 1));
  if (top < AH) {
    if (st.light.width !== AW || st.light.height !== AH) {
      st.light.width = AW;
      st.light.height = AH;
    }
    const l = st.light.getContext("2d")!;
    l.globalCompositeOperation = "source-over";
    l.clearRect(0, 0, AW, AH);
    l.fillStyle = "rgba(5,4,11,0.93)";
    l.fillRect(0, top, AW, AH - top);
    l.globalCompositeOperation = "destination-out";
    const amb = l.createLinearGradient(0, S, 0, S + 90);
    amb.addColorStop(0, "rgba(0,0,0,0.78)");
    amb.addColorStop(1, "rgba(0,0,0,0)");
    l.fillStyle = amb;
    l.fillRect(0, top, AW, 90);
    const hole = (x: number, y: number, r: number, a: number) => {
      const g = l.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${a})`);
      g.addColorStop(0.45, `rgba(0,0,0,${a * 0.65})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      l.fillStyle = g;
      l.fillRect(x - r, y - r, r * 2, r * 2);
    };
    if (where !== "none") {
      if (lamp.on) {
        hole(lamp.x, lamp.y + 6, 34 + 70 * flick, 0.96);
        // le faisceau de la lampe frontale
        const dirX = flip ? -1 : 1;
        const ang = mood === "dig" ? 1.0 : 0.45;
        const len = 70 + 70 * flick;
        const g = l.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, len);
        g.addColorStop(0, "rgba(0,0,0,0.9)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        l.fillStyle = g;
        l.beginPath();
        l.moveTo(lamp.x, lamp.y);
        l.lineTo(lamp.x + Math.cos(ang - 0.42) * len * dirX, lamp.y + Math.sin(ang - 0.42) * len);
        l.lineTo(lamp.x + Math.cos(ang + 0.42) * len * dirX, lamp.y + Math.sin(ang + 0.42) * len);
        l.closePath();
        l.fill();
      }
      hole(mx, my - 12, 20, 0.45); // on devine toujours la silhouette
    }
    for (const s of shaftLights) hole(s.x, s.y, 28, 0.85);
    for (const o of ores) hole(o.x + ORE / 2, o.y + ORE / 2, 14 + o.tier * 2, 0.92);
    l.globalCompositeOperation = "source-over";
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(st.light, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  // --- ce qui brille dans le noir : magma, paillettes, gemmes, lanternes
  const bw = Math.ceil(AW / 4);
  const bh = Math.ceil(AH / 4);
  if (st.bloom.width !== bw || st.bloom.height !== bh) {
    st.bloom.width = bw;
    st.bloom.height = bh;
  }
  const bl = st.bloom.getContext("2d")!;
  bl.clearRect(0, 0, bw, bh);
  let blooming = false;
  for (let j = j0; j <= j1; j++) {
    const g = terrain.chunk(j).glow;
    if (!g || S + (j + 1) * CHUNK < 0) continue;
    ctx.drawImage(g, 0, S + j * CHUNK);
    bl.drawImage(g, 0, (S + j * CHUNK) / 4, AW / 4, CHUNK / 4);
    blooming = true;
  }
  ctx.globalCompositeOperation = "lighter";
  if (blooming) {
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.9;
    ctx.drawImage(st.bloom, 0, 0, bw * 4, bh * 4);
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = false;
  }
  for (const s of surfaceLights) glowAt(ctx, s.x, s.y, s.r, `rgba(${s.color},0.32)`);
  for (const s of shaftLights) glowAt(ctx, s.x, s.y, 16, "rgba(255,190,100,0.38)");
  for (const o of ores) {
    if (o.tier < 2 || o.y < -30 || o.y > AH + 30) continue;
    const pulse = o.tier === 6 ? 0.75 + 0.25 * Math.sin(time * 3.2) : 1;
    glowAt(ctx, o.x + ORE / 2, o.y + ORE / 2, 10 + o.tier * 3, `rgba(${TIER_RGB[o.tier]},${(0.12 + o.tier * 0.045) * pulse})`);
    // une gemme scintille de temps en temps
    const tw = (time * 0.7 + o.depth * 0.013) % 3;
    if (o.tier >= 4 && tw < 0.3 && !still) {
      const a = Math.sin((tw / 0.3) * Math.PI);
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      const sx = o.x + 4 + (Math.floor(o.depth) % 7);
      const sy = o.y + 3;
      ctx.fillRect(sx, sy - 2, 1, 5);
      ctx.fillRect(sx - 2, sy, 5, 1);
    }
  }
  if (where !== "none" && lamp.on) {
    glowAt(ctx, lamp.x, lamp.y, 8 + 4 * flick, `rgba(255,235,180,${0.55 * flick})`);
    glowAt(ctx, lamp.x + (flip ? -18 : 18), lamp.y + 10, 40, `rgba(255,214,150,${0.07 * flick})`);
    // poussière qui danse dans le faisceau
    if (!still && my > S + 20) {
      for (let i = 0; i < 22; i++) {
        const x = mx + (hash(i, 1, 601) - 0.3) * 40 + Math.sin(time * 0.4 + i) * 4;
        const y = my - 6 - ((hash(i, 2, 602) * 60 + time * (2 + hash(i, 3, 603) * 3)) % 60);
        ctx.fillStyle = `rgba(255,230,180,${0.25 + 0.35 * hash(i, 4, 604)})`;
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
    }
  }
  for (const q of st.particles) {
    if (!q.glow) continue;
    const a = 1 - q.age / q.life;
    ctx.fillStyle = q.c;
    ctx.globalAlpha = a;
    ctx.fillRect(Math.round(q.x), Math.round(q.y), 1, 1);
    ctx.globalAlpha = 1;
    glowAt(ctx, q.x, q.y, 3, `rgba(255,220,150,${0.35 * a})`);
  }
  ctx.globalCompositeOperation = "source-over";

  sky.drawLife(ctx, S, t, still);

  // --- vignette
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (st.vignette.width !== cv.width || st.vignette.height !== cv.height) {
    st.vignette.width = cv.width;
    st.vignette.height = cv.height;
    const v = st.vignette.getContext("2d")!;
    const g = v.createRadialGradient(cv.width / 2, cv.height * 0.45, Math.min(cv.width, cv.height) * 0.35, cv.width / 2, cv.height * 0.45, Math.max(cv.width, cv.height) * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.5)");
    v.fillStyle = g;
    v.fillRect(0, 0, cv.width, cv.height);
  }
  ctx.drawImage(st.vignette, 0, 0);
}
