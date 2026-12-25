import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { api, type Daily, type Me } from "@/api";
import { ORE_NAMES, TIER_COLOR, type Tier } from "@/game/geology";
import { camera, cap, meters, SoundButton, useViewport } from "@/game/hud";
import { PickaxeIcon } from "@/game/icons";
import { Sprite } from "@/game/Sprite";
import { ORES } from "@/game/sprites";
import { World } from "@/game/World";

/** Accueil : la mine sous les étoiles, la plongée du jour, les règles et ta collection. */
export function Home({ daily, onStart }: { daily: Daily; onStart: () => void }) {
  const { w, h } = useViewport();
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    api.me().then(setMe, () => {}); // les stats ne sont qu'un bonus
  }, []);
  const { scale } = camera(h);
  const surface = Math.round(h * 0.6);
  const started = daily.progress.some((p) => p.status !== "todo");
  const done = daily.progress.every((p) => p.status === "done");
  const date = new Date(`${daily.date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const cxRatio = w >= 1100 ? 0.72 : 0.85;
  const rules = [
    {
      title: `${daily.questions} questions, une réponse chacune`,
      text: `Tu as ${daily.seconds} secondes par question, sans compte à rebours : ta lampe ne faiblit qu'à la fin. Une réponse inconnue ne coûte rien, tu corriges et tu réessaies.`,
      ores: [] as Tier[],
    },
    { title: "Plus c'est rare, plus tu creuses", text: "Une évidence rapporte du charbon (5 points), une réponse que presque personne ne trouve, un diamant (85).", ores: [1, 3, 5] as Tier[] },
    { title: "Le béryl rouge", text: "Chaque question cache une pépite choisie à la main : 100 points pour qui la déterre.", ores: [6] as Tier[] },
  ];

  return (
    <main className="relative flex h-dvh flex-col overflow-x-clip overflow-y-auto">
      <div className="fixed inset-0">
        <World w={w} h={h} surface={surface} scale={scale} depth={0} finds={[]} cxRatio={cxRatio} moonX={cxRatio > 0.8 ? 0.6 : 0.9} />
      </div>

      <div className="absolute top-0 right-0 z-10 flex gap-2 px-5 pt-4 md:px-8">
        <a href="#/archives" className="btn btn-ghost h-11 px-4 text-[22px]">
          Archives
        </a>
        <SoundButton />
      </div>

      <section className="relative z-10 max-w-[54rem] px-5 md:px-12" style={{ paddingTop: Math.max(64, h * 0.08) }}>
        <motion.h1
          className="display text-[110px] leading-[0.82] tracking-[-0.05em] text-primary md:text-[170px]"
          style={{ textShadow: "0 4px 0 rgb(60 30 0 / 0.55), 0 0 60px rgb(255 190 90 / 0.35)" }}
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          rockfilon
        </motion.h1>
        <p className="lift mt-4 max-w-xl text-[30px] leading-tight text-foreground/90">Le jeu de culture générale où les réponses rares font creuser profond.</p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <button type="button" onClick={onStart} autoFocus className="btn btn-primary h-16 px-7 text-[30px] sm:text-[34px]">
            <PickaxeIcon size={24} />
            {done ? "Voir mon bilan" : started ? "Reprendre la plongée" : "Descendre dans la mine"}
          </button>
          <p className="lift text-[21px] leading-tight text-foreground/75">
            <span className="text-foreground">Plongée n°{daily.number}</span>
            <br />
            {cap(date)}
          </p>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-2 text-[20px]">
          <span className="rounded-full bg-black/45 px-3 py-1 text-foreground/85 backdrop-blur-sm">Au menu aujourd'hui</span>
          {[...new Set(daily.categories)].map((c) => (
            <span key={c} className="chip bg-black/40! px-3 py-1 text-foreground/90 backdrop-blur-sm">
              {c}
            </span>
          ))}
        </div>
        {me && me.days_played > 0 && (
          <div className="panel mt-8 inline-flex flex-wrap items-center gap-x-7 gap-y-2 px-5 py-3 text-[20px] text-foreground/80">
            <span>
              Série <strong className="display ml-1 text-[32px] text-primary">{me.streak}</strong> jour{me.streak > 1 ? "s" : ""}
            </span>
            <span>
              Record <strong className="display ml-1 text-[32px] text-primary">{meters(me.best_meters)} m</strong>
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
        <ol className="grid max-w-6xl items-stretch gap-4 md:grid-cols-3">
          {rules.map((r, i) => (
            <motion.li key={r.title} className="panel p-5" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.1 }}>
              <p className="flex items-center gap-2.5 text-[27px] leading-tight">
                {r.ores.length === 0 && <PickaxeIcon size={20} className="shrink-0 text-primary" />}
                {r.ores.map((t) => (
                  <Sprite key={t} def={ORES[t]} px={2} className={`shrink-0 ${t === 6 ? "beryl-blink" : ""}`} />
                ))}
                <span className="display">{r.title}</span>
              </p>
              <p className="mt-2 text-[20px] leading-tight text-foreground/75">{r.text}</p>
            </motion.li>
          ))}
        </ol>
      </section>
    </main>
  );
}
