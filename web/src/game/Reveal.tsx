import { motion } from "motion/react";
import { useEffect, useRef, type CSSProperties } from "react";
import type { AnswerResult } from "@/api";
import { ORE_NAMES, TIER_COLOR, type Tier } from "./geology";
import { cap, meters } from "./hud";
import { Sprite } from "./Sprite";
import { MISS, ORES } from "./sprites";

const FLAVOR: Record<Tier, string[]> = {
  1: ["Tout le monde y a pensé.", "La moitié de la mine a eu la même idée.", "Ça chauffe, mais ça ne brille pas.", "Un grand classique."],
  2: ["Solide, mais courant.", "Une bonne réponse, que beaucoup ont trouvée.", "Du bon minerai de tous les jours.", "Pas mal : tu sors un peu du lot."],
  3: ["Ça brille : peu de mineurs sont allés jusque-là.", "Un joli filon.", "Bien creusé.", "Tu as évité les évidences."],
  4: ["Peu de mineurs y ont pensé.", "Rare et précieux. Bien vu.", "Tu creuses là où les autres ne regardent pas.", "Une trouvaille de connaisseur."],
  5: ["Presque personne n'y a pensé.", "Un vrai flair de géologue.", "Une réponse que presque personne n'a trouvée.", "Tu es descendu très bas."],
  6: ["La pépite du jour, cachée à la main. Chapeau.", "Tu as trouvé ce que la mine cachait de plus précieux.", "Le béryl rouge. Il fallait y penser."],
};

function shareLine(r: AnswerResult) {
  if (!r.players || r.players <= 1) return "Premier mineur du jour ici : la rareté s'affinera avec les suivants.";
  if (r.share !== null && r.share <= 1) return `Presque personne parmi les ${r.players} mineurs du jour n'a trouvé ça.`;
  if (r.players < 20) {
    const same = Math.max(1, Math.round(((r.share ?? 0) * r.players) / 100));
    return same === 1 ? `Tu es le seul sur ${r.players} mineurs du jour.` : `${same} mineurs sur ${r.players} ont trouvé la même chose.`;
  }
  return `${r.share} % des ${r.players} mineurs du jour ont trouvé la même chose.`;
}

type Props = { idx: number; result: AnswerResult; sent: string; last: boolean; onNext: () => void };

/** La révélation : le minerai trouvé, son nom en grand, les points et ce qu'en pensent les autres. */
export function Reveal({ idx, result, sent, last, onNext }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const t = setTimeout(() => button.current?.focus({ preventScroll: true }), 350);
    return () => clearTimeout(t);
  }, []);
  const tier = result.valid && result.tier ? (result.tier as Tier) : null;
  const color = tier ? TIER_COLOR[tier] : "#bdb3a6";
  const title = tier ? ORE_NAMES[tier] : result.late || !sent ? "Lampe éteinte" : "Filon épuisé";

  return (
    <motion.section
      className="pixel-frame relative mx-auto max-w-4xl bg-face/95 px-7 py-5"
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      aria-live="polite"
    >
      <div className="flex items-center gap-6">
        <motion.div
          className="relative grid size-28 shrink-0 place-items-center"
          initial={{ scale: 0.3, rotate: -14 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 380, damping: 14 }}
        >
          {tier && tier >= 3 && <span className="ore-glow absolute size-48" style={{ "--glow": color } as CSSProperties} />}
          <Sprite def={tier ? ORES[tier] : MISS} px={8} className={tier === 6 ? "beryl-blink relative" : "relative"} />
        </motion.div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] tracking-[0.3em] text-muted-foreground uppercase">
            Question {idx + 1} · {tier ? "tu as déterré" : "résultat"}
          </p>
          <h2 className="mt-1 font-display text-[70px] leading-[0.85] uppercase" style={{ color, textShadow: "var(--px) var(--px) 0 #000" }}>
            {[...title].map((ch, i) => (
              <motion.span
                key={i}
                className="inline-block"
                initial={{ opacity: 0, y: -24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 + i * 0.035, type: "spring", stiffness: 500, damping: 18 }}
              >
                {ch === " " ? "\u00a0" : ch}
              </motion.span>
            ))}
          </h2>
          <p className="mt-1 font-display text-[30px] leading-none">
            <span>{tier ? `« ${cap(result.canonical ?? "")} »` : sent ? `« ${cap(sent)} »` : "Pas de réponse"}</span>
            {tier && (
              <>
                <span className="text-muted-foreground"> · </span>
                <span style={{ color }}>+{result.points} pts</span>
                <span className="text-muted-foreground"> · </span>
                <span>−{meters(result.meters)} m</span>
              </>
            )}
          </p>
          <p className="mt-2 text-xl leading-tight text-foreground/80">
            {tier
              ? `${FLAVOR[tier][idx % FLAVOR[tier].length]} ${shareLine(result)}`
              : result.late || !sent
                ? "Le temps est écoulé : 0 point, tu restes sur place."
                : "Pas dans le filon : 0 point, tu restes sur place."}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-center gap-2 self-end">
          <button
            ref={button}
            type="button"
            onClick={onNext}
            className="pixel-button flex h-14 items-center gap-3 bg-primary px-5 font-display text-[30px] leading-none text-primary-foreground"
          >
            {last ? "Remonter" : "Creuser"} <span aria-hidden="true">▼</span>
          </button>
          <p className="text-[10px] tracking-[0.3em] text-muted-foreground uppercase">ou Entrée</p>
        </div>
      </div>
    </motion.section>
  );
}
