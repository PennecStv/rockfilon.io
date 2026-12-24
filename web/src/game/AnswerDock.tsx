import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { api } from "@/api";
import { cap } from "./hud";
import { Sprite } from "./Sprite";
import { HELMET, PICKAXE } from "./sprites";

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

type Props = {
  idx: number;
  enabled: boolean; // le chrono tourne
  busy: boolean; // réponse envoyée
  remaining: number;
  seconds: number;
  onSubmit: (text: string) => void;
};

/** Saisie de la réponse : autocorrection proposée par le serveur, chrono en segments et lampe frontale. */
export function AnswerDock({ idx, enabled, busy, remaining, seconds, onSubmit }: Props) {
  const [text, setText] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const lamp = enabled ? remaining / seconds : 1;
  const q = fold(text);
  const shown = suggestions.filter((s) => fold(s) !== q); // inutile de proposer ce qui est déjà écrit

  useEffect(() => {
    setText("");
    setSuggestions([]);
  }, [idx]);

  useEffect(() => {
    if (enabled) input.current?.focus({ preventScroll: true });
  }, [enabled]);

  useEffect(() => {
    if (!enabled || q.replace(/ /g, "").length < 3) {
      setSuggestions([]);
      return;
    }
    const ctl = new AbortController();
    const t = setTimeout(() => {
      api.suggest(idx, text, ctl.signal).then(
        (s) => {
          setSuggestions(s);
          setActive(-1);
        },
        () => {}, // une suggestion perdue n'empêche pas de jouer
      );
    }, 110);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q, idx, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  function send(value: string) {
    if (!value.trim() || !enabled || busy) return;
    setSuggestions([]);
    onSubmit(value.trim());
  }

  return (
    <div className="relative mx-auto w-full max-w-3xl">
      <AnimatePresence>
        {enabled && shown.length > 0 && (
          <motion.ul
            id="suggestions"
            role="listbox"
            aria-label="Suggestions"
            className="pixel-frame absolute inset-x-0 bottom-full mb-4 bg-face/95 py-2"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.12 }}
          >
            <li className="px-4 pb-1 text-[10px] tracking-[0.3em] text-muted-foreground uppercase" role="presentation">
              Tu penses à… <span className="normal-case tracking-normal">(Tab pour compléter, Entrée pour creuser)</span>
            </li>
            {shown.map((s, i) => {
              const f = fold(s);
              const typedLen = f.startsWith(q) && f.length === s.length ? text.trim().length : 0;
              return (
                <li key={s} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => send(s)}
                    className={`flex w-full items-center gap-3 px-4 py-1 text-left text-[30px] leading-[1.1] ${i === active ? "bg-primary text-primary-foreground" : "hover:bg-foreground/10"}`}
                  >
                    <Sprite def={PICKAXE} px={2} className={i === active ? "" : "opacity-40"} />
                    <span>
                      <span className={i === active ? "" : "text-foreground"}>{cap(s).slice(0, typedLen)}</span>
                      <span className={i === active ? "" : "text-primary"}>{cap(s).slice(typedLen)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>

      <form
        className="flex gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(active >= 0 && shown[active] ? shown[active] : text);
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
            setActive(-1); // Entrée doit envoyer ce qui est tapé, pas une suggestion d'avant
          }}
          onKeyDown={(e) => {
            if (!shown.length) return;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const n = shown.length;
              setActive((a) => (e.key === "ArrowDown" ? (a + 1) % n : (a - 1 + n) % n));
            } else if (e.key === "Tab" && !e.shiftKey) {
              e.preventDefault();
              setText(shown[Math.max(0, active)]);
              setActive(-1);
            } else if (e.key === "Escape") {
              setSuggestions([]);
            }
          }}
          disabled={!enabled || busy}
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
          placeholder={enabled ? "Ta réponse…" : "Lis bien la question…"}
          className="pixel-frame pixel-input h-16 min-w-0 flex-1 bg-face/95 px-5 text-[30px] text-foreground caret-primary placeholder:text-muted-foreground disabled:opacity-70"
        />
        <button
          type="submit"
          disabled={!enabled || busy || !text.trim()}
          className="pixel-button flex h-16 items-center gap-3 bg-primary px-5 font-display text-[40px] leading-none text-primary-foreground disabled:opacity-60"
        >
          <Sprite def={PICKAXE} px={3} />
          Creuser
        </button>
      </form>

      <div className="mt-3 flex items-center gap-3">
        <Sprite def={HELMET} px={3} style={{ "--lamp-fill": `rgba(255,198,92,${0.25 + 0.75 * lamp})` } as CSSProperties} />
        <div className="flex flex-1 gap-[2px]" role="presentation">
          {Array.from({ length: seconds }, (_, i) => (
            <span
              key={i}
              className={`h-3 flex-1 transition-colors ${i < Math.ceil(remaining) ? (remaining <= 5 ? "bg-destructive" : "bg-primary") : "bg-foreground/10"}`}
            />
          ))}
        </div>
        <p className={`w-16 text-right font-display text-[40px] leading-none tabular-nums ${enabled && remaining <= 5 ? "text-destructive" : ""}`}>
          {Math.ceil(remaining)}
          <span className="text-[30px] text-muted-foreground"> s</span>
        </p>
        <p className="sr-only" aria-live="polite">
          {enabled && Math.ceil(remaining) === 10 ? "10 secondes" : enabled && Math.ceil(remaining) === 5 ? "5 secondes" : ""}
        </p>
      </div>
    </div>
  );
}
