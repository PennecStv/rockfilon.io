import { animate, AnimatePresence, motion, useAnimate, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, type AnswerResult, type Daily } from "@/api";
import { play } from "@/sound";
import { AnswerDock } from "./AnswerDock";
import type { Tier } from "./geology";
import { camera, cap, DepthRuler, Facts, replay, TierLines, TopHud, useViewport } from "./hud";
import type { Mood } from "./miner";
import { Reveal } from "./Reveal";
import { World, type Find } from "./World";

type Phase = "loading" | "reading" | "playing" | "sending" | "digging" | "striking" | "result";
type Question = { prompt: string; categorie: string; clock: number; deadline: number };

const WARN = 10; // la lampe ne faiblit qu'à la fin : pas de compte à rebours le reste du temps

/** Une plongée : lecture, réponse, puis le mineur creuse à travers les paliers jusqu'au minerai. */
export function Game({ daily, onFinished }: { daily: Daily; onFinished: () => void }) {
  const { w, h } = useViewport();
  const reduce = useReducedMotion();
  const initial = useMemo(() => replay(daily), [daily]);
  const [finds, setFinds] = useState<Find[]>(initial.finds);
  const [slots, setSlots] = useState(initial.slots);
  const [depth, setDepth] = useState(initial.depth); // profondeur atteinte
  const [points, setPoints] = useState(initial.points);
  const [shown, setShown] = useState(initial.depth); // profondeur du mineur, animée
  const [base, setBase] = useState(initial.depth); // profondeur avant la réponse en cours
  const [idx, setIdx] = useState(initial.next);
  const [question, setQuestion] = useState<Question | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [sent, setSent] = useState("");
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [refused, setRefused] = useState<{ key: number; text: string } | null>(null);
  const [mood, setMood] = useState<Mood>("idle");
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState<string | null>(null);
  const [burst, setBurst] = useState<{ key: number; tier: Tier } | null>(null);
  const [flash, setFlash] = useState<{ key: number; color: string } | null>(null);
  const [scope, animateEl] = useAnimate();
  const finished = useRef(onFinished);
  finished.current = onFinished;
  const lastSecond = useRef(0);

  // chaque question : le serveur lance le temps ; recharger la page ne le remet pas à zéro
  useEffect(() => {
    if (idx >= daily.questions) {
      finished.current();
      return;
    }
    let live = true;
    setPhase("loading");
    setResult(null);
    setRefused(null);
    setMood("idle");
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
    if (phase !== "reading" && phase !== "playing" && phase !== "sending") return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [phase]);

  const remaining = question ? Math.max(0, Math.min(daily.seconds, (question.deadline - now) / 1000)) : daily.seconds;
  const countdown = question ? Math.ceil((question.clock - now) / 1000) : 0;

  // fin de la lecture, puis un petit tic seulement sur les dernières secondes
  useEffect(() => {
    if (phase === "reading") {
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
    if (r.retry) {
      // inconnue au filon : la pioche rebondit, la question reste ouverte
      play("miss");
      setRefused((f) => ({ key: (f?.key ?? 0) + 1, text: answer.trim() }));
      setPhase("playing");
      return;
    }
    setResult(r);
    const fill = () => setSlots((s) => s.map((v, i) => (i === idx ? (r.valid ? (r.tier as Tier) : null) : v)));
    if (!r.valid || !r.tier) {
      // temps écoulé : la lampe s'éteint
      fill();
      play("out");
      setMood("out");
      setPhase("striking");
      if (!reduce) animateEl(scope.current, { x: [0, -4, 4, -2, 2, 0] }, { duration: 0.3 });
      setTimeout(() => setPhase("result"), reduce ? 0 : 700);
      return;
    }
    const tier = r.tier as Tier;
    const from = depth;
    const target = depth + r.meters;
    const lines = daily.tiers.filter((t) => t.tier < tier).map((t) => from + t.points * daily.meters_per_point);
    let crossed = 0;
    setBase(from);
    setPhase("digging");
    setMood("dig");

    const strike = () => {
      fill(); // la case ne se remplit qu'à l'arrivée : pas de spoiler pendant la descente
      setDepth(target);
      setPoints((p) => p + r.points);
      setFinds((f) => [...f, { depth: target, tier, label: r.canonical ?? answer }]);
      setBurst({ key: idx, tier });
      setMood(tier >= 3 ? "cheer" : "idle");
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
    const duration = 0.9 + 2.4 * (r.points / 100); // le béryl se fait attendre
    animate(from, target, {
      duration,
      ease: [0.25, 0.55, 0.35, 1],
      onUpdate: (v) => {
        setShown(v);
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

  const { scale, anchor } = camera(h);
  const cardTop = Math.max(104, anchor - 340);
  const surface = anchor - shown * scale;
  const playing = phase === "reading" || phase === "playing" || phase === "sending";
  const lamp = phase === "playing" || phase === "sending" ? Math.min(1, remaining / WARN) : 1;
  const reached = result?.valid && result.tier ? (result.tier as Tier) : null;

  return (
    <motion.main ref={scope} className="relative h-dvh overflow-clip select-none">
      <World
        w={w}
        h={h}
        surface={surface}
        scale={scale}
        depth={shown}
        finds={finds}
        lamp={lamp}
        burst={burst}
        mood={mood}
        nudge={refused?.key ?? 0}
        onHit={() => play("dig")}
      />
      <Facts w={w} h={h} surface={surface} scale={scale} cx={w * 0.5} dim={!playing} top={cardTop + 220} />
      <DepthRuler h={h} surface={surface} scale={scale} depth={shown} />
      {(phase === "digging" || (phase === "result" && reached)) && (
        <TierLines top={phase === "result" ? cardTop + 230 : 110} w={w} surface={surface} scale={scale} base={base} shown={shown} reached={reached} tiers={daily.tiers} metersPerPoint={daily.meters_per_point} />
      )}
      <AnimatePresence>
        {flash && (
          <motion.div
            key={flash.key}
            className="pointer-events-none absolute inset-0 z-30"
            style={{ background: `radial-gradient(circle at 50% ${anchor}px, ${flash.color}, transparent 70%)` }}
            initial={{ opacity: 0.5 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 1.2 }}
            onAnimationComplete={() => setFlash(null)}
          />
        )}
      </AnimatePresence>

      <TopHud depth={shown} points={points} slots={slots} current={idx} />

      {/* la réponse envoyée, accrochée au mineur pendant la descente */}
      <AnimatePresence>
        {(phase === "sending" || phase === "digging") && sent && (
          <motion.p
            key={`tag-${idx}`}
            className="plate absolute z-10 px-3 py-1 text-[26px] text-foreground"
            style={{ left: w / 2 + 44, top: anchor - 70 }}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            « {cap(sent)} »
          </motion.p>
        )}
      </AnimatePresence>

      {/* la question, dans le ciel ou au-dessus du mineur */}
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
            <div className="panel mx-auto max-w-3xl px-8 py-6">
              <p className="flex flex-wrap items-center gap-2 text-[21px] text-muted-foreground">
                <span className="text-primary">
                  Question {idx + 1} sur {daily.questions}
                </span>
                {question.categorie && <span className="chip px-2.5 py-0.5 text-[20px] text-foreground/80">{question.categorie}</span>}
              </p>
              <h1 id="question" className="display lift mt-3 text-[54px] leading-[1.02] text-balance md:text-[68px]">
                {question.prompt}
              </h1>
              <p className="mt-3 text-[21px] text-muted-foreground">
                {phase === "reading" ? (
                  <>
                    Le mineur ajuste sa lampe… à toi dans <span className="text-primary tabular-nums">{Math.max(1, countdown)}</span>
                  </>
                ) : (
                  "Plus ta réponse est rare, plus tu creuses profond."
                )}
              </p>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* le résultat, là où était la question : le mineur et les paliers restent visibles dessous */}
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
            className="absolute inset-x-0 bottom-0 z-20 bg-linear-to-t from-background via-background/80 to-transparent px-5 pt-24 pb-6"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ duration: 0.25 }}
          >
            <AnswerDock idx={idx} enabled={phase === "playing" || phase === "sending"} busy={phase === "sending"} remaining={remaining} refused={refused} onSubmit={submit} />
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <div className="absolute inset-x-0 bottom-0 z-30 px-5 pb-8">
          <div className="panel mx-auto flex max-w-3xl flex-col items-start gap-4 p-6">
            <p className="display text-[40px] leading-tight">Éboulement : {error}</p>
            <button type="button" onClick={() => location.reload()} className="btn btn-primary h-14 px-6 text-[28px]">
              Recharger
            </button>
          </div>
        </div>
      )}
    </motion.main>
  );
}
