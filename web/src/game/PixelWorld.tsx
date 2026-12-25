import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { STRATA, TIER_COLOR, wave, type PatternId, type Tier } from "./geology";
import { bayer, hash, mix, rgb, shade, type RGB, type SpriteDef } from "./pixel";
import { Sprite } from "./Sprite";
import { AMMONITE, BONE, CRYSTAL, DRILL, EMBER, ORES, ROOTS } from "./sprites";

export type Find = { depth: number; tier: Tier; label: string };

type Props = {
  w: number;
  h: number;
  px: number; // taille d'un pixel de la scène, en px écran
  surface: number; // y de la surface (px écran) : négatif quand la caméra est descendue
  scale: number; // px écran par mètre
  depth: number; // fond du puits, en mètres
  finds: Find[];
  lamp: number; // 1 = lampe pleine, 0 = éteinte : c'est le chrono
  cxRatio?: number; // position horizontale du puits
  burst?: { key: number; tier: Tier } | null; // éclats au dernier minerai trouvé
  drill?: { frame: number; jitter: number; dust: number | null } | null; // la foreuse au fond du puits
  plates?: boolean; // noms des minerais à côté de chaque gisement
};

const SKY = ["#0a0d13", "#0f131c", "#151b26", "#1d2532"].map(rgb);
const STAR = rgb("#cfc8ba");
const STAR_DIM = rgb("#6f6b66");
const GRASS = ["#66923d", "#4a6e30", "#33502a"].map(rgb);
const VOID = rgb("#0b0807");
const RIM = rgb("#2a1f17");
const ROPE = rgb("#7d6f5f");
const LAMP = rgb("#ffc65c");
const BERYL = rgb("#ff2e63");
const MAGMA = [rgb("#ff7a26"), rgb("#ffb347")];
const TONES = STRATA.map((s) => s.tones.map(rgb));
const SHAFT_HALF = 7;
const ORE = 12; // taille des sprites de minerai
const DECO: Partial<Record<PatternId, [SpriteDef, number][]>> = {
  humus: [[ROOTS, 0.55]],
  argile: [[BONE, 0.12]],
  calcaire: [[AMMONITE, 0.22]],
  gres: [[AMMONITE, 0.06]],
  schiste: [[CRYSTAL, 0.14]],
  granite: [[CRYSTAL, 0.24]],
  magma: [[EMBER, 0.4]],
};

/** Motifs lithologiques des coupes géologiques, pixel par pixel : -1 ombre, 1 reflet. */
function texture(p: PatternId, x: number, y: number): -1 | 0 | 1 {
  switch (p) {
    case "humus": {
      const r = hash(x, y, 1);
      return r < 0.07 ? -1 : r > 0.975 ? 1 : 0;
    }
    case "argile":
      return y % 5 === 0 && (x + Math.floor(y / 5) * 7) % 14 < 8 ? -1 : 0;
    case "calcaire": {
      const off = (x + (Math.floor(y / 6) % 2) * 6) % 12;
      if (y % 6 === 0 || off === 0) return -1;
      return y % 6 === 1 && off > 1 && off < 6 ? 1 : 0;
    }
    case "gres": {
      const r = hash(x, y, 2);
      return r < 0.1 ? -1 : r > 0.96 ? 1 : 0;
    }
    case "schiste":
      return (y + (Math.floor(x / 6) % 2)) % 4 === 0 && x % 11 < 8 ? -1 : 0;
    case "granite": {
      const lx = x % 7;
      const ly = y % 7;
      const cross = (lx === 3 && ly >= 2 && ly <= 4) || (ly === 3 && lx >= 2 && lx <= 4);
      if (cross && hash(Math.floor(x / 7), Math.floor(y / 7), 3) < 0.5) return -1;
      return hash(x, y, 4) < 0.04 ? 1 : 0;
    }
    case "magma": {
      const r = hash(x, y, 5);
      return r < 0.05 ? 1 : r < 0.12 ? -1 : 0;
    }
  }
}

function drawSprite(ctx: CanvasRenderingContext2D, def: SpriteDef, x0: number, y0: number) {
  def.rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      ctx.fillStyle = def.colors[ch];
      ctx.fillRect(x0 + x, y0 + y, 1, 1);
    }),
  );
}

/** Le chevalement au-dessus du puits : deux jambes en A, des entretoises et la molette en haut. */
function drawHeadframe(ctx: CanvasRenderingContext2D, cx: number, S: number) {
  const dot = (x: number, y: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, 1, 1);
  };
  for (let i = 0; i <= 26; i++) {
    const off = Math.round((i * 7) / 26);
    for (const side of [-1, 1]) {
      dot(cx + side * (11 - off), S - i, "#59616f");
      dot(cx + side * (12 - off), S - i, "#363c47");
    }
    if (i === 9 || i === 18) {
      for (let x = cx - 10 + off; x <= cx + 10 - off; x++) if (Math.abs(x - cx) > 6) dot(x, S - i, "#4a515c");
    }
  }
  for (let x = cx - 6; x <= cx + 6; x++) {
    dot(x, S - 27, "#363c47");
    dot(x, S - 28, "#59616f");
  }
  for (let a = 0; a < 24; a++) {
    const t = (a / 24) * Math.PI * 2;
    dot(cx + Math.round(Math.cos(t) * 4), S - 32 + Math.round(Math.sin(t) * 4), "#8b93a1");
  }
  dot(cx, S - 32, "#cfd6de");
  dot(cx - 2, S - 32, "#59616f");
  dot(cx + 2, S - 32, "#59616f");
  dot(cx, S - 30, "#59616f");
  dot(cx, S - 34, "#59616f");
}

/** La coupe géologique en pixel art : dessinée en basse résolution puis agrandie sans lissage.
 *  La caméra se déplace en changeant `surface` : tout est placé en coordonnées du monde. */
export function PixelWorld({ w, h, px, surface, scale, depth, finds, lamp, cxRatio = 0.5, burst, drill, plates = true }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const W = Math.ceil(w / px);
  const H = Math.ceil(h / px);
  const S = Math.round(surface / px);
  const k = scale / px; // pixels de scène par mètre
  const Y = (m: number) => S + m * k;
  const cx = Math.floor(W * cxRatio);
  const B = Math.round(Y(depth)); // fond du puits
  const lampY = drill ? B - 12 : B - 3;

  // minerais incrustés dans les parois, en alternance, sans se chevaucher
  const lastTop = { [-1]: -1e9, [1]: -1e9 } as Record<number, number>;
  const ores = finds.map((f, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const top = Math.max(S + 2, Math.round(Y(f.depth)) - ORE + 1, lastTop[side] + ORE + 1);
    lastTop[side] = top;
    const x = side < 0 ? cx - SHAFT_HALF - ORE + 4 : cx + SHAFT_HALF - 3;
    return { ...f, side, x, y: top };
  });

  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(W, H);
    const data = img.data;
    const R = (70 + 230 * lamp) / px;
    const ground = Int32Array.from({ length: W }, (_, x) => S - (hash(Math.floor(x / 5), 0, 9) < 0.3 ? 1 : 0));
    const bnd = STRATA.map((s, i) =>
      Int32Array.from({ length: W }, (_, x) =>
        i === 0 ? S + 1 : Math.round(Y(s.from) + wave(x * px, i, Math.min(9, (s.to - s.from) * scale * 0.12)) / px),
      ),
    );
    const beryl = ores.find((o) => o.tier === 6);
    const bx = beryl ? beryl.x + ORE / 2 : 0;
    const by = beryl ? beryl.y + ORE / 2 : 0;

    // décor fossile posé sur une grille du monde (stable quand la caméra défile), jamais dans le puits
    const deco = new Int32Array(W * H).fill(-1);
    const CW = 26;
    const CH = 30;
    for (let j = Math.floor((0 - S) / CH) - 1; j <= Math.floor((H - S) / CH) + 1; j++) {
      if (j < 0) continue;
      for (let i = 0; i <= Math.ceil(W / CW); i++) {
        const y0 = S + 4 + j * CH + Math.floor(hash(i, j, 21) * (CH - 10));
        const x0 = i * CW + Math.floor(hash(i, j, 22) * (CW - 10));
        const stratum = STRATA.find((s) => (y0 - S) / k < s.to) ?? STRATA[STRATA.length - 1];
        const pick = DECO[stratum.pattern]?.find(([, p]) => hash(i, j, 23) < p);
        if (!pick || Math.abs(x0 + 5 - cx) < SHAFT_HALF + 16) continue;
        const [def] = pick;
        def.rows.forEach((row, dy) =>
          [...row].forEach((ch, dx) => {
            const x = x0 + dx;
            const y = y0 + dy;
            if (ch !== "." && x >= 0 && x < W && y >= 0 && y < H) deco[y * W + x] = parseInt(def.colors[ch].slice(1), 16);
          }),
        );
      }
    }

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const g = ground[x];
        let c: RGB;
        if (y < g - 1) {
          // ciel de nuit, tramé vers l'horizon
          c = SKY[Math.max(0, Math.min(3, Math.floor((y / Math.max(1, g)) * 4 + bayer(x, y) - 0.5)))];
          const r = hash(x, y - S, 7);
          if (r < 0.0015) c = STAR;
          else if (r < 0.004) c = STAR_DIM;
        } else if (y <= g) {
          c = y === g ? GRASS[1] : hash(x, 3, 8) < 0.4 ? GRASS[0] : SKY[3];
        } else if (y === g + 1) {
          c = GRASS[2];
        } else {
          let i = 0;
          while (i + 1 < STRATA.length && y >= bnd[i + 1][x]) i++;
          const top = bnd[i][x];
          const bottom = i + 1 < STRATA.length ? bnd[i + 1][x] : Math.round(Y(STRATA[i].to));
          const wy = y - S; // motifs et trames accrochés au monde : rien ne scintille quand la caméra défile
          const t = Math.min(1, (y - top) / Math.max(1, bottom - top));
          const tone = 1 + Math.max(0, Math.min(2, Math.floor(t * 3 + bayer(x, wy) - 0.5))); // dégradé tramé
          const tex = texture(STRATA[i].pattern, x, wy);
          c = tex === 1 ? TONES[i][0] : tex === -1 ? shade(TONES[i][tone], 0.7) : TONES[i][tone];
          const m = wy / k;
          if (m > 2550 && bayer(x, wy) < (m - 2550) / 450) c = MAGMA[hash(x, wy, 6) < 0.3 ? 1 : 0];
          const d = deco[y * W + x];
          if (d >= 0) c = mix(c, [(d >> 16) & 255, (d >> 8) & 255, d & 255], 0.75);
        }

        // le puits, aux parois irrégulières
        if (y > g && y <= B) {
          const wy = y - S;
          const narrow = y > B - 2 ? (y - B + 2) * 2 : 0;
          const L = cx - SHAFT_HALF + Math.floor(hash(0, Math.floor(wy / 3), 12) * 3) - 1 + narrow;
          const Rr = cx + SHAFT_HALF + Math.floor(hash(1, Math.floor(wy / 3), 13) * 3) - 1 - narrow;
          if (x >= L && x <= Rr) c = x === L || x === Rr ? RIM : VOID;
        }
        if (x === cx && y >= S - 28 && y <= B - (drill ? 16 : 5)) c = ROPE;

        // éclairage par paliers tramés autour de la lampe ; la roche lointaine reste dans la pénombre
        if (y > g) {
          const d = Math.hypot(x - cx, (y - lampY) * 1.15);
          const light = 1 - Math.min(1, Math.max(0, (d - R * 0.3) / (R * 0.7)));
          const lvl = Math.min(3, Math.floor(light * 3 + bayer(x, y)));
          const near = Math.max(0, 1 - (y - g) / 30); // un reste de ciel juste sous l'herbe
          c = shade(lvl === 3 ? mix(c, LAMP, 0.1) : c, Math.max([0.34, 0.5, 0.74, 1][lvl], 0.34 + near * 0.4));
        }
        // halo du béryl rouge, visible même dans le noir
        if (beryl) {
          const d = Math.hypot(x - bx, y - by);
          if (d < 10 && bayer(x, y) < (1 - d / 10) * 0.75) c = mix(c, BERYL, 0.5);
        }

        const o = (y * W + x) * 4;
        data[o] = c[0];
        data[o + 1] = c[1];
        data[o + 2] = c[2];
        data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    if (drill) {
      if (drill.dust !== null) {
        // poussière soulevée par la tarière
        const stratum = STRATA.find((s) => depth < s.to) ?? STRATA[STRATA.length - 1];
        for (let i = 0; i < 18; i++) {
          const ph = (drill.dust * 1.7 + i / 18) % 1;
          ctx.fillStyle = stratum.tones[i % 3];
          const x = cx + Math.round((hash(i, 1, 31) - 0.5) * 2 * (SHAFT_HALF - 1) * (0.4 + ph));
          ctx.fillRect(x, B - 2 - Math.round(ph * (10 + hash(i, 2, 32) * 16)), 1, 1);
        }
      }
      drawSprite(ctx, DRILL[drill.frame % 2], cx - 6 + drill.jitter, B - 16);
    } else {
      ctx.fillStyle = "#fff3c4"; // la lampe frontale
      ctx.fillRect(cx - 1, lampY - 1, 2, 2);
    }
    if (S > -40) drawHeadframe(ctx, cx, S);
  });

  return (
    <div className="absolute inset-0" aria-hidden="true">
      <canvas ref={ref} width={W} height={H} className="pixelated absolute top-0 left-0" style={{ width: W * px, height: H * px }} />
      {ores.map((o) => {
        if (o.y * px > h + 40 || o.y * px < 90) return null; // jamais sous le tableau de bord
        return (
          <div
            key={o.depth}
            className="absolute flex items-center"
            style={{
              top: o.y * px,
              left: o.side > 0 ? o.x * px : undefined,
              right: o.side < 0 ? w - (o.x + ORE) * px : undefined,
              flexDirection: o.side < 0 ? "row-reverse" : "row",
              gap: px * 2,
            }}
          >
            <Sprite def={ORES[o.tier]} px={px} className={o.tier === 6 ? "beryl-blink" : undefined} />
            {plates && (
              <span
                className="pixel-plate overflow-hidden px-2 text-xl leading-7 text-ellipsis whitespace-nowrap"
                style={{ maxWidth: Math.min(360, (o.side < 0 ? o.x * px : w - (o.x + ORE) * px) - px * 2 - 12), color: TIER_COLOR[o.tier] }}
              >
                {o.label.charAt(0).toUpperCase() + o.label.slice(1)}
              </span>
            )}
          </div>
        );
      })}
      {burst && ores.length > 0 && (
        <Shards key={burst.key} tier={burst.tier} px={px} x={(ores[ores.length - 1].x + ORE / 2) * px} y={(ores[ores.length - 1].y + ORE / 2) * px} />
      )}
    </div>
  );
}

const SHARD_COLORS: Record<Tier, [string, string]> = {
  1: ["#45414c", "#77727f"],
  2: ["#c8733f", "#eba574"],
  3: ["#f7d44c", "#fff4b8"],
  4: ["#2fd07e", "#9bf5c6"],
  5: ["#bdeeff", "#ffffff"],
  6: ["#ff3f76", "#ffd3df"],
};

/** Éclats de roche et de gemme au coup de foreuse ; plus nombreux et plus loin pour les gemmes rares. */
function Shards({ x, y, tier, px }: { x: number; y: number; tier: Tier; px: number }) {
  if (useReducedMotion()) return null;
  const n = 8 + tier * 3;
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + hash(i, tier);
    const dist = (28 + hash(i, 7) * 48) * (1 + tier * 0.15);
    return (
      <motion.span
        key={i}
        className="absolute"
        style={{ left: x, top: y, width: px * 2, height: px * 2, background: SHARD_COLORS[tier][i % 2] }}
        initial={{ x: 0, y: 0, opacity: 1 }}
        animate={{ x: Math.cos(a) * dist, y: [0, Math.sin(a) * dist - 16, Math.sin(a) * dist + 40], opacity: [1, 1, 0] }}
        transition={{ duration: 0.9, ease: "easeOut" }}
      />
    );
  });
}
