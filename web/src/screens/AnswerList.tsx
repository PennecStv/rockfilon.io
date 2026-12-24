import { useEffect, useMemo, useState } from "react";
import { api, type AnswerList as List } from "@/api";
import { fold } from "@/game/AnswerDock";
import { ORE_NAMES, TIER_COLOR, type Tier } from "@/game/geology";
import { cap, meters } from "@/game/hud";
import { Sprite } from "@/game/Sprite";
import { ORES } from "@/game/sprites";

const CAP = 48;

/** Toutes les réponses valides d'une question, rangées par minerai, avec un champ pour vérifier la sienne. */
export function AnswerList({ date, idx, mine, pepite }: { date: string; idx: number; mine: string | null; pepite: string | null }) {
  const [list, setList] = useState<List | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Record<number, boolean>>({});

  useEffect(() => {
    api.answers(date, idx).then(setList, (e: Error) => setError(e.message));
  }, [date, idx]);

  const q = fold(query);
  const groups = useMemo(() => {
    const out = new Map<Tier, List["answers"]>();
    for (const a of list?.answers ?? []) {
      if (q && !fold(a.display).includes(q)) continue;
      const t = a.tier as Tier;
      out.set(t, [...(out.get(t) ?? []), a]);
    }
    return [...out.entries()];
  }, [list, q]);

  if (error) return <p className="mt-3 text-xl text-destructive">{error}</p>;
  if (!list) return <p className="mt-3 text-xl text-muted-foreground">Remontée des réponses…</p>;

  return (
    <div className="mt-4">
      <label className="flex items-center gap-3">
        <span className="sr-only">Vérifier une réponse</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Chercher parmi les ${meters(list.answers.length)} réponses…`}
          className="pixel-frame pixel-input h-12 w-full bg-background px-4 text-xl placeholder:text-muted-foreground"
        />
      </label>
      {groups.length === 0 && <p className="mt-3 text-xl text-muted-foreground">Aucune réponse valide ne contient « {query} ».</p>}
      {groups.map(([tier, answers]) => {
        const all = open[tier] || q;
        const visible = all ? answers : answers.slice(0, CAP);
        return (
          <section key={tier} className="mt-5">
            <h4 className="flex items-center gap-2 font-display text-[30px] leading-none" style={{ color: TIER_COLOR[tier] }}>
              <Sprite def={ORES[tier]} px={2} />
              {ORE_NAMES[tier]}
              <span className="font-sans text-xl text-muted-foreground">
                {answers.length} réponse{answers.length > 1 ? "s" : ""}
              </span>
            </h4>
            <ul className="mt-2 flex flex-wrap gap-2">
              {visible.map((a) => {
                const isMine = mine !== null && a.display === mine;
                const isPepite = pepite !== null && a.display === pepite;
                return (
                  <li
                    key={a.display}
                    className={`px-2 text-xl leading-8 ${isMine ? "bg-primary text-primary-foreground" : "bg-foreground/[0.07]"}`}
                    style={isPepite && !isMine ? { color: TIER_COLOR[6] } : undefined}
                    title={a.share ? `${a.share} % des mineurs` : undefined}
                  >
                    {cap(a.display)}
                    {a.share > 0 && <span className={isMine ? "" : "text-muted-foreground"}> · {a.share} %</span>}
                    {isMine && <span className="sr-only"> (ta réponse)</span>}
                  </li>
                );
              })}
              {!all && answers.length > CAP && (
                <li>
                  <button type="button" onClick={() => setOpen((o) => ({ ...o, [tier]: true }))} className="px-2 text-xl leading-8 text-primary underline-offset-4 hover:underline">
                    + {meters(answers.length - CAP)} autres
                  </button>
                </li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
