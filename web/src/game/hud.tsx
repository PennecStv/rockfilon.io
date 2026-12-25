import { animate, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Daily } from "@/api";
import { isSoundOn, setSound } from "@/sound";
import { FACTS, ORE_NAMES, STRATA, TIER_COLOR, type Tier } from "./geology";
import { PickaxeIcon, SoundIcon } from "./icons";
import { Sprite } from "./Sprite";
import { MISS, ORES } from "./sprites";
import type { Find } from "./World";

export function useViewport() {
  const read = () => ({ w: window.innerWidth, h: window.visualViewport?.height ?? window.innerHeight });
  const [vp, setVp] = useState(read);
  useEffect(() => {
    const on = () => setVp(read());
    window.addEventListener("resize", on);
    window.visualViewport?.addEventListener("resize", on);
    return () => {
      window.removeEventListener("resize", on);
      window.visualViewport?.removeEventListener("resize", on);
    };
  }, []);
  return vp;
}

/** Caméra de la partie : échelle fixe (les paliers gardent le même écart), le mineur au milieu de l'écran. */
export function camera(h: number) {
  const scale = Math.min(1.6, Math.max(1.1, h / 600)); // px écran par mètre
  return { scale, anchor: Math.round(Math.min(h - 260, Math.max(h * 0.5, 430))) };
}

/** Vue d'ensemble (fin de partie) : l'échelle se resserre pour que tout le puits tienne à l'écran. */
export function overview(h: number, depth: number, top: number, bottomMargin: number) {
  return { scale: Math.min(0.8, (h - top - bottomMargin) / Math.max(depth, 1)), surface: top };
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const meters = (m: number) => new Intl.NumberFormat("fr-FR").format(Math.round(m)).replace(/\s/g, " ");

/** Rejoue la progression renvoyée par l'API : profondeur, minerais trouvés, case de chaque question. */
export function replay(daily: Daily) {
  let depth = 0;
  let points = 0;
  const finds: Find[] = [];
  const slots: (Tier | null | undefined)[] = daily.progress.map((p) => {
    if (p.status !== "done") return undefined;
    depth += p.points * daily.meters_per_point;
    points += p.points;
    if (!p.valid || !p.tier) return null;
    finds.push({ depth, tier: p.tier as Tier, label: p.canonical ?? "" });
    return p.tier as Tier;
  });
  const next = daily.progress.findIndex((p) => p.status !== "done");
  return { depth, points, finds, slots, next: next < 0 ? daily.progress.length : next };
}

export function SoundButton() {
  const [on, setOn] = useState(isSoundOn);
  return (
    <button
      type="button"
      aria-label={on ? "Couper le son" : "Activer le son"}
      aria-pressed={!on}
      onClick={() => {
        setSound(!on);
        setOn(!on);
      }}
      className="btn btn-ghost size-11 text-foreground/85 hover:text-primary"
    >
      <SoundIcon on={on} />
    </button>
  );
}

/** Les sept cases de la plongée : le minerai trouvé, un caillou si rien, la pioche sur la question en cours. */
export function Slots({ slots, current, size = 40 }: { slots: (Tier | null | undefined)[]; current?: number; size?: number }) {
  const px = size >= 48 ? 3 : 2;
  return (
    <ol className="flex gap-1.5" aria-label="Minerai de chaque question">
      {slots.map((tier, i) => {
        const now = i === current && tier === undefined;
        return (
          <li
            key={i}
            className={`grid place-items-center rounded-[10px] border ${now ? "border-primary/70 bg-primary/15 text-primary shadow-[0_0_18px_-4px_rgb(255_198_92/0.7)]" : tier ? "border-white/10 bg-white/[0.06]" : "border-white/[0.07] bg-black/30"}`}
            style={{ width: size, height: size }}
          >
            {tier ? (
              <Sprite def={ORES[tier]} px={px} label={ORE_NAMES[tier]} />
            ) : tier === null ? (
              <Sprite def={MISS} px={px} label="Rien trouvé" className="opacity-70" />
            ) : now ? (
              <>
                <PickaxeIcon size={size * 0.5} />
                <span className="sr-only">Question en cours</span>
              </>
            ) : (
              <span className="size-1.5 rounded-full bg-white/15">
                <span className="sr-only">À venir</span>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Compteur qui défile vers sa valeur (points, mètres). */
export function Ticker({ value, format = meters }: { value: number; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(value);
  useEffect(() => {
    const ctl = animate(from.current, value, {
      duration: 0.6,
      ease: "easeOut",
      onUpdate: (v) => {
        from.current = v;
        if (ref.current) ref.current.textContent = format(v);
      },
    });
    return () => ctl.stop();
  }, [value, format]);
  return (
    <span ref={ref} className="tabular-nums">
      {format(from.current)}
    </span>
  );
}

function Panel({ label, children, align = "left" }: { label: string; children: ReactNode; align?: "left" | "right" }) {
  return (
    <div className={`panel min-w-36 px-5 py-3 ${align === "right" ? "text-right" : ""}`}>
      <p className="text-[20px] text-muted-foreground">{label}</p>
      <p className="display mt-0.5 text-[46px] leading-none">{children}</p>
    </div>
  );
}

/** Tableau de bord du haut : profondeur, les sept cases, les points. */
export function TopHud({ depth, points, slots, current, extra }: { depth: number; points: number; slots: (Tier | null | undefined)[]; current: number; extra?: ReactNode }) {
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-4 px-5 pt-4 md:px-8">
      <div className="pointer-events-auto flex items-start gap-3">
        <Panel label="Profondeur">
          <span className="tabular-nums">{meters(depth)}</span>
          <span className="ml-1 text-[30px] text-muted-foreground">m</span>
        </Panel>
      </div>
      <div className="hidden flex-col items-center gap-2 pt-1 md:flex">
        <div className="panel px-3 py-2">
          <Slots slots={slots} current={current} />
        </div>
        <p className="text-[20px] text-foreground/60">{current < slots.length ? `Question ${current + 1} sur ${slots.length}` : "Plongée terminée"}</p>
      </div>
      <div className="pointer-events-auto flex items-start gap-3">
        <Panel label="Points" align="right">
          <span className="text-primary">
            <Ticker value={points} format={(n) => String(Math.round(n))} />
          </span>
        </Panel>
        <div className="flex flex-col gap-2">
          <SoundButton />
          {extra}
        </div>
      </div>
    </header>
  );
}

/** Règle graduée à droite : mètres, noms des couches et le repère « toi ». */
export function DepthRuler({ h, surface, scale, depth }: { h: number; surface: number; scale: number; depth: number }) {
  const y = (m: number) => surface + m * scale;
  const top = Math.max(0, Math.floor((0 - surface) / scale / 20) * 20);
  const bottom = (h - surface) / scale;
  const ticks = [];
  for (let m = top; m <= bottom; m += 20) {
    if (m < 0) continue;
    const major = m % 100 === 0 && Math.abs(y(m) - y(depth)) > 16; // le repère « toi » passe devant
    ticks.push(
      <div key={m} className="absolute right-0 flex items-center gap-2" style={{ top: y(m) - 1 }}>
        {major && <span className="text-[19px] leading-none text-foreground/55 tabular-nums">{meters(m)} m</span>}
        <span className={`h-px ${major ? "w-4 bg-foreground/50" : "w-2 bg-foreground/25"}`} />
      </div>,
    );
  }
  return (
    <div className="pointer-events-none absolute top-0 right-4 bottom-0 z-10 hidden w-40 md:block" aria-hidden="true">
      <div className="absolute right-0 bottom-0 w-px bg-linear-to-b from-foreground/0 via-foreground/20 to-foreground/20" style={{ top: Math.max(0, surface) }} />
      {ticks}
      {STRATA.map((s) => {
        const sy = y(s.from);
        if (sy < 90 || sy > h - 20 || s.from === 0) return null;
        return (
          <p key={s.name} className="absolute right-8 text-[19px] whitespace-nowrap text-foreground/45" style={{ top: sy + 6 }}>
            {s.name}
          </p>
        );
      })}
      <motion.div className="absolute right-0 flex items-center gap-1.5" style={{ top: y(depth) - 11 }}>
        <span className="rounded-full bg-primary px-2 py-0.5 text-[19px] leading-4 text-primary-foreground">toi</span>
        <span className="block size-0 border-y-[6px] border-r-[8px] border-y-transparent border-r-primary" />
      </motion.div>
    </div>
  );
}

/** Repères réels le long du puits, à gauche ; estompés quand les lignes de palier occupent la scène. */
export function Facts({ w, h, surface, scale, cx, dim, top = 90 }: { w: number; h: number; surface: number; scale: number; cx: number; dim?: boolean; top?: number }) {
  return (
    <motion.div className="pointer-events-none absolute inset-0 z-0 hidden md:block" aria-hidden="true" animate={{ opacity: dim ? 0.25 : 1 }}>
      {FACTS.map((f) => {
        const y = surface + f.m * scale;
        if (y < top || y > h - 240) return null; // ni sous la carte de question, ni sous les suggestions
        return (
          <p
            key={f.m}
            className="absolute flex items-center gap-2 text-[21px] leading-none whitespace-nowrap text-foreground/50"
            style={{ top: y - 7, right: w - cx + 180, maxWidth: cx - 220, flexDirection: "row-reverse" }} // laisse la place aux étiquettes de minerai
          >
            <span className="h-px w-6 shrink-0 bg-foreground/25" />
            <span className="overflow-hidden text-ellipsis">
              <span className="text-foreground/75 tabular-nums">{meters(f.m)} m</span> · {f.text}
            </span>
          </p>
        );
      })}
    </motion.div>
  );
}

/** Les lignes de palier sous le mineur : la réponse les franchit une à une jusqu'à sa rareté. */
export function TierLines({
  w,
  surface,
  scale,
  base,
  shown,
  reached,
  tiers,
  metersPerPoint,
  top = 110,
}: {
  top?: number;
  w: number;
  surface: number;
  scale: number;
  base: number;
  shown: number;
  reached: Tier | null;
  tiers: { tier: number; name: string; points: number }[];
  metersPerPoint: number;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 z-[5]" aria-hidden="true">
      {tiers.map((t) => {
        const m = base + t.points * metersPerPoint;
        const y = surface + m * scale;
        const tier = t.tier as Tier;
        const passed = shown >= m - 0.5;
        const hit = reached === tier && passed;
        const color = TIER_COLOR[tier];
        if (y < top || y > window.innerHeight + 10) return null; // jamais sous le tableau de bord ni la carte
        return (
          <div key={t.tier} className="absolute inset-x-0" style={{ top: y }}>
            <motion.div
              className="absolute h-[2px] rounded-full"
              style={{
                left: w / 2 - 60,
                right: Math.max(190, w * 0.16),
                backgroundImage: `repeating-linear-gradient(90deg, ${color} 0 10px, transparent 10px 18px)`,
                boxShadow: hit ? `0 0 14px ${color}` : undefined,
              }}
              animate={{ opacity: hit ? 1 : passed ? 0.55 : 0.3, scaleY: hit ? 1.6 : 1 }}
              transition={{ duration: 0.25 }}
            />
            <motion.div
              className="absolute flex items-center gap-2"
              style={{ right: Math.max(190, w * 0.16), top: -36 }}
              animate={{ opacity: hit ? 1 : passed ? 0.8 : 0.45, x: hit ? -8 : 0 }}
            >
              <Sprite def={ORES[tier]} px={2} />
              <span className="display text-[30px] leading-none whitespace-nowrap" style={{ color, textShadow: "0 2px 12px rgb(0 0 0 / 0.8)" }}>
                {t.name} · {t.points}
              </span>
            </motion.div>
          </div>
        );
      })}
    </div>
  );
}
