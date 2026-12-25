import { motion } from "motion/react";
import { useEffect, useState, type CSSProperties } from "react";
import { api, type Daily, type Me } from "@/api";
import { ORE_NAMES, TIER_COLOR, type Tier } from "@/game/geology";
import { camera, cap, meters, SoundButton, useViewport } from "@/game/hud";
import { PixelWorld } from "@/game/PixelWorld";
import { Sprite } from "@/game/Sprite";
import { ORES, PICKAXE } from "@/game/sprites";

const RULES = [
  { title: "7 questions, 25 secondes", text: "Une seule réponse par question. Tu as 3 secondes pour lire avant que le chrono parte." },
  { title: "Plus c'est rare, plus tu creuses", text: "Une évidence rapporte du charbon (5 points), une réponse que presque personne ne trouve, un diamant (85)." },
  { title: "Le béryl rouge", text: "Chaque question cache une pépite choisie à la main : 100 points pour qui la déterre." },
];

/** Accueil : la surface au crépuscule, la plongée du jour, les règles et ta collection. */
export function Home({ daily, onStart }: { daily: Daily; onStart: () => void }) {
  const { w, h } = useViewport();
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    api.me().then(setMe, () => {}); // les stats ne sont qu'un bonus
  }, []);
  const { px, scale } = camera(w, h);
  const surface = Math.round(h * 0.56);
  const started = daily.progress.some((p) => p.status !== "todo");
  const done = daily.progress.every((p) => p.status === "done");
  const date = new Date(`${daily.date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const cxRatio = w >= 1100 ? 0.72 : 0.85;

  return (
    <main className="relative flex h-dvh flex-col overflow-x-clip overflow-y-auto" style={{ "--px": `${px}px` } as CSSProperties}>
      <div className="fixed inset-0">
        <PixelWorld w={w} h={h} px={px} surface={surface} scale={scale} depth={0} finds={[]} lamp={1} cxRatio={cxRatio} drill={{ frame: 0, jitter: 0, dust: null }} />
      </div>

      <div className="absolute top-0 right-0 z-10 flex gap-2 px-5 pt-4 md:px-8">
        <a href="#/archives" className="pixel-frame grid h-11 place-items-center bg-face/90 px-4 font-display text-[30px] leading-none hover:text-primary">
          Archives
        </a>
        <SoundButton />
      </div>

      <section className="relative z-10 max-w-[52rem] px-5 md:px-12" style={{ paddingTop: Math.max(70, h * 0.08) }}>
        <motion.h1
          className="font-display text-[110px] leading-[0.8] text-primary md:text-[180px]"
          style={{ textShadow: "calc(var(--px) * 2) calc(var(--px) * 2) 0 #000" }}
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          rockfilon
        </motion.h1>
        <p className="mt-5 max-w-xl text-[30px] leading-[1.1]">
          Le jeu de culture générale où les réponses rares font creuser profond.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <button
            type="button"
            onClick={onStart}
            autoFocus
            className="pixel-button flex h-16 items-center gap-3 bg-primary px-6 font-display text-[30px] leading-none whitespace-nowrap text-primary-foreground sm:text-[40px]"
          >
            <Sprite def={PICKAXE} px={3} />
            {done ? "Voir mon bilan" : started ? "Reprendre la plongée" : "Descendre dans la mine"}
          </button>
          <p className="font-display text-[30px] leading-none text-muted-foreground">
            Plongée n°{daily.number}
            <br />
            {cap(date)}
          </p>
        </div>
        <p className="mt-6 flex flex-wrap items-center gap-2 text-xl text-foreground/80">
          <span className="bg-background/70 px-1">Au menu aujourd'hui :</span>
          {[...new Set(daily.categories)].map((c) => (
            <span key={c} className="pixel-frame bg-face/85 px-2 leading-7">
              {c}
            </span>
          ))}
        </p>
        {me && me.days_played > 0 && (
          <div className="pixel-frame mt-8 inline-flex flex-wrap items-center gap-x-6 gap-y-2 bg-face/85 px-5 py-3 text-xl">
            <span>
              Série <strong className="font-display text-[30px] font-normal text-primary">{me.streak}</strong> jour{me.streak > 1 ? "s" : ""}
            </span>
            <span>
              Record <strong className="font-display text-[30px] font-normal text-primary">{meters(me.best_meters)} m</strong>
            </span>
            <span className="flex items-center gap-3" aria-label="Collection de minerais">
              {([1, 2, 3, 4, 5, 6] as Tier[]).map((t) => (
                <span key={t} className="flex items-center gap-1" title={ORE_NAMES[t]}>
                  <Sprite def={ORES[t]} px={2} label={ORE_NAMES[t]} />
                  <span className="tabular-nums" style={{ color: me.collection[t] ? TIER_COLOR[t] : undefined }}>
                    {me.collection[t] ?? 0}
                  </span>
                </span>
              ))}
            </span>
          </div>
        )}
      </section>

      <section className="relative z-10 mt-auto px-5 pt-12 pb-8 md:px-12" aria-label="Règles">
        <ol className="grid max-w-6xl items-start gap-6 md:grid-cols-3">
          {RULES.map((r, i) => (
            <motion.li
              key={r.title}
              className="pixel-frame bg-face/85 p-5"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 + i * 0.1 }}
            >
              <p className="flex items-center gap-3 font-display text-[30px] leading-none">
                {i === 0 && <Sprite def={PICKAXE} px={2} />}
                {i === 1 && ([1, 3, 5] as Tier[]).map((t) => <Sprite key={t} def={ORES[t]} px={2} />)}
                {i === 2 && <Sprite def={ORES[6]} px={2} className="beryl-blink" />}
                {r.title}
              </p>
              <p className="mt-2 text-xl text-foreground/85">{r.text}</p>
            </motion.li>
          ))}
        </ol>
      </section>
    </main>
  );
}
