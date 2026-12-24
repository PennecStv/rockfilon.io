import { useEffect, useState, type CSSProperties } from "react";
import { api, type ArchiveDay } from "@/api";
import { meters } from "@/game/hud";
import { Message } from "./Message";

/** Les plongées passées : on les consulte (réponses, pépites), on ne les rejoue pas. */
export function Archive({ onHome }: { onHome: () => void }) {
  const [days, setDays] = useState<ArchiveDay[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.archive().then(setDays, (e: Error) => setError(e.message));
  }, []);
  if (error) return <Message title="Éboulement" text={error} />;
  if (!days) return <Message title="On remonte les carnets…" />;

  return (
    <main className="h-dvh overflow-y-auto bg-background px-5 py-8 md:px-12" style={{ "--px": "4px" } as CSSProperties}>
      <div className="mx-auto max-w-4xl">
        <button type="button" onClick={onHome} className="pixel-shadow font-display text-[40px] leading-none text-primary hover:text-foreground">
          rockfilon
        </button>
        <h1 className="pixel-shadow mt-8 font-display text-[80px] leading-[0.9]">Plongées précédentes</h1>
        <p className="mt-3 text-xl text-muted-foreground">Les questions des jours passés, leurs pépites et toutes leurs réponses.</p>
        {days.length === 0 && <p className="mt-8 text-xl">Pas encore d'archive : reviens demain.</p>}
        <ol className="mt-8 flex flex-col gap-4">
          {days.map((d) => (
            <li key={d.date}>
              <a href={`#/archives/${d.date}`} className="pixel-frame block bg-face p-5 hover:bg-muted">
                <span className="flex flex-wrap items-baseline justify-between gap-3">
                  <span className="font-display text-[40px] leading-none">
                    Plongée n°{d.number}{" "}
                    <span className="text-muted-foreground">
                      · {new Date(`${d.date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
                    </span>
                  </span>
                  <span className="font-display text-[30px] leading-none text-primary">{d.meters === null ? "pas jouée" : `${meters(d.meters)} m`}</span>
                </span>
                <span className="mt-2 block text-xl text-foreground/75">{d.prompts.filter(Boolean).join(" · ")}</span>
              </a>
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
