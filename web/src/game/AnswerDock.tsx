import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { api } from "@/api";
import { cap } from "./hud";
import { PickaxeIcon } from "./icons";

/** Forme comparable d'une saisie : minuscules, sans accents ni ponctuation (comme le serveur, en plus simple). */
export const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const LETTERS = 3; // le serveur ne propose rien en dessous
const WARN = 10; // le temps ne s'affiche que sur les dernières secondes

type Props = {
  idx: number;
  enabled: boolean; // on peut répondre
  busy: boolean; // réponse en cours d'envoi
  remaining: number;
  refused: { key: number; text: string } | null; // dernière réponse refusée (absente des réponses valides)
  onSubmit: (text: string) => void;
};

/** Saisie de la réponse. Entrée envoie la suggestion surlignée (la première par défaut) :
 *  une faute de frappe est corrigée sans avoir à la choisir. */
export function AnswerDock({ idx, enabled, busy, remaining, refused, onSubmit }: Props) {
  const [text, setText] = useState("");
  const [sug, setSug] = useState<{ q: string; list: string[] }>({ q: "", list: [] });
  const [picked, setPicked] = useState<number | null>(null); // choisie aux flèches
  const [waiting, setWaiting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const q = fold(text);
  const long = q.replace(/ /g, "").length >= LETTERS;
  const fresh = long && sug.q === q;
  const exact = fresh && sug.list.length > 0 && fold(sug.list[0]) === q;
  const shown = fresh ? sug.list.filter((s) => fold(s) !== q) : []; // inutile de proposer ce qui est déjà écrit
  const active = picked ?? (shown.length && !exact ? 0 : -1);
  const left = Math.ceil(remaining);
  const late = enabled && left <= WARN;
  const blocked = refused !== null && fold(refused.text) === q;

  useEffect(() => {
    setText("");
    setSug({ q: "", list: [] });
    setPicked(null);
  }, [idx]);

  useEffect(() => {
    if (enabled && !busy) input.current?.focus({ preventScroll: true });
  }, [enabled, busy]);

  useEffect(() => {
    if (!enabled || !long) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      api.suggest(idx, text, ctl.signal).then(
        (list) => setSug({ q, list }),
        () => {}, // une suggestion perdue n'empêche pas de jouer
      );
    }, 110);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q, idx, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send() {
    if (!text.trim() || !enabled || busy || waiting) return;
    let choice = active >= 0 ? shown[active] : text;
    if (active < 0 && long && !fresh) {
      // les suggestions de ce qui vient d'être tapé ne sont pas encore là : on les attend
      setWaiting(true);
      const list = await api.suggest(idx, text, new AbortController().signal).catch(() => [] as string[]);
      setWaiting(false);
      if (list.length) choice = list[0];
    }
    setPicked(null);
    setText(choice);
    onSubmit(choice.trim());
  }

  return (
    <div className="relative mx-auto w-full max-w-3xl">
      <AnimatePresence>
        {enabled && !busy && shown.length > 0 && (
          <motion.ul
            id="suggestions"
            role="listbox"
            aria-label="Suggestions"
            className="panel absolute inset-x-0 bottom-full mb-3 overflow-hidden p-1.5"
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.14 }}
          >
            <li className="flex items-center justify-between px-3 pt-1 pb-1.5 text-[20px] text-muted-foreground" role="presentation">
              <span>Tu penses à…</span>
              <span>
                <kbd className="rounded-md border border-white/15 bg-white/5 px-1.5 py-0.5 font-sans text-[19px]">Entrée</kbd> pour creuser la ligne surlignée
              </span>
            </li>
            {shown.map((s, i) => {
              const f = fold(s);
              const typedLen = f.startsWith(q) && f.length === s.length ? text.trim().length : 0;
              const on = i === active;
              return (
                <li key={s} role="option" aria-selected={on}>
                  <button
                    type="button"
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setText(s);
                      onSubmit(s);
                    }}
                    className={`flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-left text-[28px] leading-tight transition-colors ${on ? "bg-primary text-primary-foreground" : "hover:bg-white/[0.07]"}`}
                  >
                    <PickaxeIcon size={18} className={on ? "" : "opacity-40"} />
                    <span>
                      <span className={on ? "" : "text-foreground"}>{cap(s).slice(0, typedLen)}</span>
                      <span className={on ? "" : "text-primary"}>{cap(s).slice(typedLen)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>

      <form
        key={refused?.key}
        className={`flex gap-3 ${refused ? "refuse" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label htmlFor="answer" className="sr-only">
          Ta réponse
        </label>
        <input
          ref={input}
          id="answer"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setPicked(null);
          }}
          onKeyDown={(e) => {
            if (!shown.length) return;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const n = shown.length;
              setPicked((e.key === "ArrowDown" ? active + 1 : active - 1 + n) % n);
            } else if (e.key === "Tab" && !e.shiftKey) {
              e.preventDefault();
              setText(shown[Math.max(0, active)]);
              setPicked(null);
            } else if (e.key === "Escape") {
              setSug({ q: "", list: [] });
            }
          }}
          disabled={!enabled}
          readOnly={busy}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          maxLength={100}
          role="combobox"
          aria-expanded={shown.length > 0}
          aria-controls="suggestions"
          aria-autocomplete="list"
          aria-invalid={blocked}
          aria-describedby="answer-hint"
          placeholder={enabled ? "Ta réponse…" : "Lis bien la question…"}
          className={`field h-16 min-w-0 flex-1 px-5 text-[30px] text-foreground caret-primary placeholder:text-muted-foreground/70 disabled:opacity-60 ${blocked ? "border-destructive/70!" : ""}`}
        />
        <button type="submit" disabled={!enabled || busy || waiting || !text.trim()} className="btn btn-primary h-16 px-6 text-[30px]">
          <PickaxeIcon size={22} />
          Creuser
        </button>
      </form>

      <div className="mt-2.5 flex min-h-7 items-center justify-between gap-4 px-1">
        <p id="answer-hint" aria-live="polite" className={`text-[20px] ${blocked ? "text-destructive" : "text-muted-foreground"}`}>
          {blocked
            ? `« ${cap(refused.text)} » n'est pas dans le filon. Corrige ou tente autre chose.`
            : enabled
              ? "Une réponse inconnue ne coûte rien : la pioche rebondit, tu réessaies."
              : "\u00a0"}
        </p>
        <AnimatePresence>
          {late && (
            <motion.p
              aria-hidden="true"
              className="flex shrink-0 items-center gap-2 rounded-full border border-destructive/40 bg-destructive/10 px-3 py-1 text-[21px] text-destructive tabular-nums"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
            >
              <span className="size-2 animate-pulse rounded-full bg-destructive" />
              Ta lampe faiblit : {Math.max(0, left)} s
            </motion.p>
          )}
        </AnimatePresence>
        <p className="sr-only" aria-live="polite">
          {late && (left === WARN || left === 5) ? `Plus que ${left} secondes` : ""}
        </p>
      </div>
    </div>
  );
}
