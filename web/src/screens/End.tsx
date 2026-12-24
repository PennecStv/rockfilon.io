import { motion } from "motion/react";
import { useEffect, useState, type CSSProperties } from "react";
import { api, type Daily, type Results } from "@/api";
import { ORE_NAMES, TIER_COLOR, type Tier } from "@/game/geology";
import { cap, meters, overview, Slots, SoundButton, useViewport } from "@/game/hud";
import { PixelWorld, type Find } from "@/game/PixelWorld";
import { Sprite } from "@/game/Sprite";
import { MISS, ORES } from "@/game/sprites";
import { AnswerList } from "./AnswerList";
import { Message } from "./Message";

/** Texte de partage façon Wordle : la profondeur et un carré par question, sans dévoiler les réponses. */
export function shareText(res: Results, daily: Daily, host: string) {
  const emoji = Object.fromEntries(daily.tiers.map((t) => [t.tier, t.emoji]));
  const line = res.questions.map((q) => (q.mine?.valid && q.mine.tier ? emoji[q.mine.tier] : daily.miss_emoji)).join("");
  return `rockfilon #${res.number} — ${new Intl.NumberFormat("fr-FR").format(res.meters)} m ⛏️\n${line}\n${host}`;
}

function useNextDive() {
  const [left, setLeft] = useState("");
  useEffect(() => {
    const tick = () => {
      // minuit à Paris : on lit l'heure de Paris, quel que soit le fuseau du navigateur
      const paris = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Paris" }));
      const s = 86400 - (paris.getHours() * 3600 + paris.getMinutes() * 60 + paris.getSeconds());
      setLeft([Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":"));
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  return left;
}

type Props = { daily: Daily; date?: string; onHome: () => void };

/** Le bilan : le puits entier, le partage, puis chaque question avec toutes ses réponses. */
export function End({ daily, date, onHome }: Props) {
  const archive = date !== undefined;
  const { w, h } = useViewport();
  const [res, setRes] = useState<Results | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const next = useNextDive();

  useEffect(() => {
    (archive ? api.archiveDay(date) : api.results()).then(setRes, (e: Error) => setError(e.message));
  }, [archive, date]);

  if (error) return <Message title="Éboulement" text={error} />;
  if (!res) return <Message title="Remontée à la surface…" />;

  let depth = 0;
  const finds: Find[] = [];
  const slots = res.questions.map((q) => {
    if (!q.mine) return undefined;
    depth += q.mine.points * daily.meters_per_point;
    if (!q.mine.valid || !q.mine.tier) return null;
    finds.push({ depth, tier: q.mine.tier as Tier, label: q.mine.canonical ?? "" });
    return q.mine.tier as Tier;
  });
  const wide = w >= 1100;
  const view = overview(w, h, Math.max(res.meters, 1), Math.round(h * 0.3), 60);
  const played = res.questions.some((q) => q.mine);
  const when = new Date(`${res.date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

  async function copy() {
    const text = shareText(res!, daily, location.host);
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ text });
      else await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      window.prompt("Copie ton résultat :", text);
    }
  }

  return (
    <main className="relative h-dvh overflow-clip" style={{ "--px": `${view.px}px` } as CSSProperties}>
      <PixelWorld
        w={w}
        h={h}
        px={view.px}
        surface={view.surface}
        scale={view.scale}
        depth={res.meters}
        finds={finds}
        lamp={1}
        cxRatio={wide ? 0.2 : 0.5}
        plates={wide}
        drill={{ frame: 0, jitter: 0, dust: null }}
      />

      <header className="absolute top-0 left-0 z-10 flex items-center gap-3 px-5 pt-4 md:px-8">
        <button type="button" onClick={onHome} className="pixel-shadow font-display text-[40px] leading-none text-primary hover:text-foreground">
          rockfilon
        </button>
        <SoundButton />
      </header>

      <section
        className="pixel-frame absolute top-6 right-5 bottom-6 z-10 overflow-y-auto bg-face/95 md:right-8"
        style={{ width: wide ? "min(52rem, 56vw)" : "calc(100% - 40px)" }}
        aria-labelledby="bilan"
      >
        <div className="border-b-4 border-background p-8">
          <p className="text-[10px] tracking-[0.3em] text-primary uppercase">
            Plongée n°{res.number} · {when}
            {archive && " · archive"}
          </p>
          <h1 id="bilan" className="pixel-shadow mt-2 flex items-baseline font-display text-[120px] leading-[0.8]">
            {played ? (
              <>
                {meters(res.meters)}
                <span className="ml-3 text-[40px] text-muted-foreground">m</span>
              </>
            ) : (
              <span className="text-[80px]">Les réponses</span>
            )}
          </h1>
          <p className="mt-3 text-xl">
            {played ? `${res.points} points, ${finds.length} minerai${finds.length > 1 ? "s" : ""} sur ${res.questions.length}.` : "Tu n'as pas joué cette plongée : voici ses questions, ses pépites et toutes les réponses valides."}
            {!archive && ` Prochaine plongée dans ${next}.`}
          </p>
          {res.finished && (
            <p className="mt-1 text-xl text-primary">
              {res.deeper_than === null
                ? archive
                  ? "Personne d'autre n'a fini cette plongée."
                  : "Tu es le premier mineur remonté aujourd'hui : reviens voir ton classement plus tard."
                : `Plus profond que ${res.deeper_than} % des ${res.others} autres mineurs ${archive ? "ce jour-là" : "du jour"}.`}
            </p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-5">
            <Slots slots={slots} size={3} />
            {!archive && (
              <button type="button" onClick={copy} className="pixel-button h-14 bg-primary px-5 font-display text-[30px] leading-none text-primary-foreground">
                Partager mon résultat
              </button>
            )}
            <p className="text-xl text-primary" aria-live="polite">
              {copied ? "Copié ! Colle-le à tes amis." : ""}
            </p>
          </div>
        </div>

        <ol className="flex flex-col">
          {res.questions.map((q, i) => {
            const mine = q.mine;
            const tier = mine?.valid && mine.tier ? (mine.tier as Tier) : null;
            return (
              <li key={i} className="border-b-4 border-background p-8">
                <p className="text-[10px] tracking-[0.3em] text-muted-foreground uppercase">
                  Question {i + 1}
                  {q.categorie && ` · ${q.categorie}`} · {q.players} mineur{q.players > 1 ? "s" : ""}
                </p>
                <h2 className="mt-2 font-display text-[40px] leading-[0.9]">{q.prompt}</h2>
                <div className="mt-3 flex items-center gap-3 text-xl">
                  <Sprite def={tier ? ORES[tier] : MISS} px={3} className="shrink-0" />
                  <p>
                    {tier ? (
                      <>
                        « {cap(mine!.canonical ?? "")} » :{" "}
                        <span style={{ color: TIER_COLOR[tier] }}>
                          {ORE_NAMES[tier]}, +{mine!.points} points
                        </span>
                        , {mine!.share} % des mineurs.
                      </>
                    ) : mine?.raw ? (
                      `« ${mine.raw} » : filon épuisé.`
                    ) : mine ? (
                      "Temps écoulé : ta lampe s'est éteinte."
                    ) : (
                      "Pas joué."
                    )}
                  </p>
                </div>
                {q.pepite && (
                  <p className="mt-2 text-xl text-muted-foreground">
                    Béryl rouge : <span style={{ color: TIER_COLOR[6] }}>{cap(q.pepite.display)}</span>, touché par {q.pepite.share} % des mineurs.
                  </p>
                )}
                {q.rare_finds.length > 0 && (
                  <p className="mt-1 text-xl text-muted-foreground">
                    Les autres ont aussi déterré : {q.rare_finds.map((f) => `${f.display} (${f.share} %)`).join(", ")}.
                  </p>
                )}
                <button
                  type="button"
                  aria-expanded={open === i}
                  onClick={() => setOpen(open === i ? null : i)}
                  className="mt-4 font-display text-[30px] leading-none text-primary hover:text-foreground"
                >
                  {open === i ? "▲ Masquer les réponses" : "▼ Voir toutes les réponses"}
                </button>
                {open === i && (
                  <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
                    <AnswerList date={res.date} idx={i} mine={mine?.canonical ?? null} pepite={q.pepite?.display ?? null} />
                  </motion.div>
                )}
              </li>
            );
          })}
        </ol>
        <div className="flex flex-wrap gap-4 p-8">
          <button type="button" onClick={onHome} className="pixel-button h-14 bg-primary px-5 font-display text-[30px] leading-none text-primary-foreground">
            Retour à la surface
          </button>
          <a href="#/archives" className="pixel-frame grid h-14 place-items-center bg-face px-5 font-display text-[30px] leading-none hover:text-primary">
            Plongées précédentes
          </a>
        </div>
      </section>
    </main>
  );
}
