import { useEffect, useState } from "react";
import { api, type ArchiveDay } from "@/api";
import { camera, meters, useViewport } from "@/game/hud";
import { World } from "@/game/World";
import { Message } from "./Message";

/** Les plongées passées : on les consulte (réponses, pépites), on ne les rejoue pas. */
export function Archive({ onHome }: { onHome: () => void }) {
  const [days, setDays] = useState<ArchiveDay[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { w, h } = useViewport();
  const { scale } = camera(h);
  useEffect(() => {
    api.archive().then(setDays, (e: Error) => setError(e.message));
  }, []);
  if (error) return <Message title="Éboulement" text={error} />;
  if (!days) return <Message title="On remonte les carnets…" />;

  return (
    <main className="relative h-dvh overflow-y-auto px-5 py-8 md:px-12">
      <div className="fixed inset-0">
        <World w={w} h={h} surface={Math.round(h * 0.34)} scale={scale} depth={0} finds={[]} cxRatio={0.9} moonX={0.08} />
      </div>
      <div className="relative z-10 mx-auto max-w-4xl">
        <button type="button" onClick={onHome} className="display lift text-[42px] leading-none text-primary transition-colors hover:text-foreground">
          rockfilon
        </button>
        <h1 className="display lift mt-8 text-[80px] leading-[0.95]">Plongées précédentes</h1>
        <p className="lift mt-3 text-[24px] text-foreground/85">Les questions des jours passés, leurs pépites et toutes leurs réponses.</p>
        {days.length === 0 && <p className="panel mt-8 p-5 text-[22px]">Pas encore d'archive : reviens demain.</p>}
        <ol className="mt-8 flex flex-col gap-4">
          {days.map((d) => (
            <li key={d.date}>
              <a href={`#/archives/${d.date}`} className="panel block p-5 transition-colors hover:border-primary/40">
                <span className="flex flex-wrap items-baseline justify-between gap-3">
                  <span className="display text-[38px] leading-none">
                    Plongée n°{d.number}{" "}
                    <span className="text-muted-foreground">
                      · {new Date(`${d.date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
                    </span>
                  </span>
                  <span className="display text-[32px] leading-none text-primary">{d.meters === null ? "pas jouée" : `${meters(d.meters)} m`}</span>
                </span>
                <span className="mt-2 block text-[21px] text-foreground/70">{d.prompts.filter(Boolean).join(" · ")}</span>
              </a>
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
