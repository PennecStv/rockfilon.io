import { animate, AnimatePresence, motion, useAnimate, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { api, type AnswerResult, type Daily } from "@/api";
import { play } from "@/sound";
import { AnswerDock } from "./AnswerDock";
import type { Tier } from "./geology";
import { camera, cap, DepthRuler, Facts, replay, TierLines, TopHud, useViewport } from "./hud";
import { PixelWorld, type Find } from "./PixelWorld";
import { Reveal } from "./Reveal";

type Phase = "loading" | "reading" | "playing" | "sending" | "digging" | "striking" | "result";
type Question = { prompt: string; categorie: string; clock: number; deadline: number };

/** Une plongée : lecture, chrono, réponse, puis la foreuse descend à travers les paliers jusqu'au minerai. */
export function Game({ daily, onFinished }: { daily: Daily; onFinished: () => void }) {
  const { w, h } = useViewport();
  const reduce = useReducedMotion();
  const initial = useMemo(() => replay(daily), [daily]);
  const [finds, setFinds] = useState<Find[]>(initial.finds);
  const [slots, setSlots] = useState(initial.slots);
  const [depth, setDepth] = useState(initial.depth); // profondeur atteinte
  const [points, setPoints] = useState(initial.points);
  const [shown, setShown] = useState(initial.depth); // profondeur de la foreuse, animée
  const [digT, setDigT] = useState<number | null>(null); // horloge de l'animation de forage
  const [base, setBase] = useState(initial.depth); // profondeur avant la réponse en cours
  const [idx, setIdx] = useState(initial.next);
  const [question, setQuestion] = useState<Question | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [sent, setSent] = useState("");
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState<string | null>(null);
  const [burst, setBurst] = useState<{ key: number; tier: Tier } | null>(null);
  const [flash, setFlash] = useState<{ key: number; color: string } | null>(null);
  const [scope, animateEl] = useAnimate();
  const finished = useRef(onFinished);
  finished.current = onFinished;
  const lastSecond = useRef(0);

  // chaque question : le serveur lance le chrono ; recharger la page ne le remet pas à zéro
  useEffect(() => {
    if (idx >= daily.questions) {
      finished.current();
      return;
    }
    let live = true;
    setPhase("loading");
    setResult(null);
    api
      .start(idx)
      .then((s) => {
        if (!live) return;
        const offset = Date.now() - Date.parse(s.now); // horloge du serveur ramenée à la nôtre
        const q = { prompt: s.prompt, categorie: s.categorie, clock: Date.parse(s.clock) + offset, deadline: Date.parse(s.deadline) + offset };
        setQuestion(q);
        setNow(Date.now());
        setPhase(Date.now() < q.clock ? "reading" : "playing");
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [idx, daily.questions]);

  useEffect(() => {
    if (phase !== "reading" && phase !== "playing") return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [phase]);

  const remaining = question ? Math.max(0, Math.min(daily.seconds, (question.deadline - now) / 1000)) : daily.seconds;
  const countdown = question ? Math.ceil((question.clock - now) / 1000) : 0;

  // décompte de lecture, départ du chrono, tic-tac des dernières secondes
  useEffect(() => {
    if (phase === "reading") {
      if (countdown !== lastSecond.current && countdown > 0) play("tick");
      lastSecond.current = countdown;
      if (countdown <= 0) {
        play("go");
        setPhase("playing");
      }
    } else if (phase === "playing") {
      const s = Math.ceil(remaining);
      if (s !== lastSecond.current && s <= 5 && s > 0) play("tick");
      lastSecond.current = s;
    }
  }, [phase, countdown, remaining]);

  async function submit(answer: string) {
    if (phase !== "playing") return;
    setPhase("sending");
    setSent(answer.trim());
    let r: AnswerResult;
    try {
      r = await api.answer(idx, answer);
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    setResult(r);
    const fill = () => setSlots((s) => s.map((v, i) => (i === idx ? (r.valid ? (r.tier as Tier) : null) : v)));
    if (!r.valid || !r.tier) {
      fill();
      // la foreuse cogne la roche nue (ou la lampe s'éteint)
      play(answer.trim() ? "miss" : "out");
      setPhase("striking");
      if (!reduce) animateEl(scope.current, { x: [0, -5, 5, -3, 3, 0] }, { duration: 0.3 });
      setTimeout(() => setPhase("result"), reduce ? 0 : 700);
      return;
    }
    const tier = r.tier as Tier;
    const from = depth;
    const target = depth + r.meters;
    const lines = daily.tiers.filter((t) => t.tier < tier).map((t) => from + t.points * daily.meters_per_point);
    let crossed = 0;
    let lastDig = -1;
    setBase(from);
    setPhase("digging");

    const strike = () => {
      fill(); // la case ne se remplit qu'à l'arrivée : pas de spoiler pendant la descente
      setDepth(target);
      setPoints((p) => p + r.points);
      setFinds((f) => [...f, { depth: target, tier, label: r.canonical ?? answer }]);
      setBurst({ key: idx, tier });
      setDigT(null);
      play("strike");
      play(`reveal${tier}`);
      if (!reduce) {
        if (tier >= 4) setFlash({ key: idx, color: tier === 6 ? "#ff2e63" : tier === 5 ? "#bdeeff" : "#2fd07e" });
        const a = 2 + tier * 1.5;
        animateEl(scope.current, { x: [0, -a, a, -a / 2, a / 2, 0], y: [0, a / 2, -a / 2, a / 3, 0, 0] }, { duration: 0.4 });
      }
      setPhase("result");
    };
    if (reduce) {
      setShown(target);
      strike();
      return;
    }
    const duration = 0.7 + 2.4 * (r.points / 100); // le béryl se fait attendre
    const t0 = performance.now();
    animate(from, target, {
      duration,
      ease: [0.25, 0.55, 0.35, 1],
      onUpdate: (v) => {
        const t = (performance.now() - t0) / 1000;
        setShown(v);
        setDigT(t);
        if (Math.floor(t / 0.11) !== lastDig) {
          lastDig = Math.floor(t / 0.11);
          play("dig");
        }
        while (crossed < lines.length && v >= lines[crossed]) play("line", ++crossed);
      },
      onComplete: strike,
    });
  }

  // temps écoulé : on envoie une réponse vide, comptée 0 par le serveur
  useEffect(() => {
    if (phase === "playing" && question && remaining <= 0) submit("");
  });

  const next = () => {
    play("click");
    setBurst(null);
    setIdx((i) => i + 1);
  };

  const { px, scale, anchor } = camera(w, h);
  const cardTop = Math.max(104, anchor - 340);
  const cxRatio = 0.5;
  const surface = anchor - shown * scale;
  const playing = phase === "reading" || phase === "playing" || phase === "sending";
  const lamp = phase === "playing" || phase === "sending" ? remaining / daily.seconds : phase === "striking" && !sent ? 0 : 1;
  const reached = result?.valid && result.tier ? (result.tier as Tier) : null;
  const drill = { frame: digT === null ? 0 : Math.floor(digT * 14), jitter: digT === null ? 0 : Math.round(Math.sin(digT * 70)), dust: digT };

  return (
    <motion.main ref={scope} className="relative h-dvh overflow-clip select-none" style={{ "--px": `${px}px` } as CSSProperties}>
      <PixelWorld w={w} h={h} px={px} surface={surface} scale={scale} depth={shown} finds={finds} lamp={lamp} cxRatio={cxRatio} burst={burst} drill={drill} />
      <Facts w={w} h={h} surface={surface} scale={scale} cx={w * cxRatio} dim={!playing} top={cardTop + 220} />
      <DepthRuler h={h} surface={surface} scale={scale} depth={shown} />
      {(phase === "digging" || (phase === "result" && reached)) && (
        <TierLines top={phase === "result" ? cardTop + 230 : 110} w={w} surface={surface} scale={scale} base={base} shown={shown} reached={reached} tiers={daily.tiers} metersPerPoint={daily.meters_per_point} />
      )}
      <AnimatePresence>
        {flash && (
          <motion.div
            key={flash.key}
            className="pointer-events-none absolute inset-0 z-30"
            style={{ background: flash.color }}
            initial={{ opacity: 0.4 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 1.2 }}
            onAnimationComplete={() => setFlash(null)}
          />
        )}
      </AnimatePresence>

      <TopHud depth={shown} points={points} slots={slots} current={idx} />

      {/* la réponse envoyée, accrochée à la foreuse pendant la descente */}
      <AnimatePresence>
        {(phase === "sending" || phase === "digging" || phase === "striking") && sent && (
          <motion.p
            key={`tag-${idx}`}
            className="pixel-plate absolute z-10 px-3 font-display text-[30px] leading-[1.3] text-foreground"
            style={{ left: w * cxRatio + 44, top: anchor - 64 }}
            initial={{ opacity: 0, x: -10 }}
            animate={phase === "striking" ? { opacity: [1, 1, 0], y: [0, -4, 30], rotate: [0, -4, 12] } : { opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: phase === "striking" ? 0.7 : 0.2 }}
          >
            « {cap(sent)} » <span className="text-primary">▼</span>
          </motion.p>
        )}
      </AnimatePresence>

      {/* la question, dans le ciel ou au-dessus de la foreuse */}
      <AnimatePresence mode="wait">
        {(playing || phase === "loading") && question && !error && (
          <motion.section
            key={`q-${idx}`}
            className="absolute inset-x-0 z-10 px-5"
            style={{ top: cardTop }}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -40 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            aria-labelledby="question"
          >
            <div className="pixel-frame mx-auto max-w-3xl bg-face/90 px-8 py-6">
              <p className="text-[10px] tracking-[0.3em] text-primary uppercase">
                Question {idx + 1} sur {daily.questions}
                {question.categorie && <span className="text-muted-foreground"> · {question.categorie}</span>}
              </p>
              <h1 id="question" className="pixel-shadow mt-3 font-display text-[60px] leading-[0.9] text-balance md:text-[80px]">
                {question.prompt}
              </h1>
              <p className="mt-3 text-xl text-muted-foreground">
                {phase === "reading" ? (
                  <>
                    Le chrono démarre dans <span className="font-display text-[30px] text-primary">{Math.max(1, countdown)}</span>
                  </>
                ) : (
                  "▼ plus ta réponse est rare, plus tu creuses ▼"
                )}
              </p>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* le résultat, là où était la question : la foreuse et les paliers restent visibles dessous */}
      {phase === "result" && result && (
        <div className="absolute inset-x-0 z-10 px-5" style={{ top: cardTop }}>
          <Reveal key={idx} idx={idx} result={result} sent={sent} last={idx + 1 >= daily.questions} onNext={next} />
        </div>
      )}

      {/* la saisie, en bas */}
      <AnimatePresence>
        {playing && !error && (
          <motion.div
            key={`dock-${idx}`}
            className="absolute inset-x-0 bottom-0 z-20 bg-linear-to-t from-background via-background/85 to-transparent px-5 pt-20 pb-6"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ duration: 0.25 }}
          >
            <AnswerDock idx={idx} enabled={phase === "playing"} busy={phase === "sending"} remaining={phase === "reading" ? daily.seconds : remaining} seconds={daily.seconds} onSubmit={submit} />
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <div className="absolute inset-x-0 bottom-0 z-30 px-5 pb-8">
          <div className="pixel-frame mx-auto flex max-w-3xl flex-col items-start gap-4 bg-face/95 p-6">
            <p className="font-display text-[40px] leading-none">Éboulement : {error}</p>
            <button type="button" onClick={() => location.reload()} className="pixel-button h-14 bg-primary px-5 font-display text-[30px] text-primary-foreground">
              Recharger
            </button>
          </div>
        </div>
      )}
    </motion.main>
  );
}
