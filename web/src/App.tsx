import { MotionConfig } from "motion/react";
import { useEffect, useState } from "react";
import { api, type Daily } from "@/api";
import { Game } from "@/game/Game";
import { Archive } from "@/screens/Archive";
import { End } from "@/screens/End";
import { Home } from "@/screens/Home";
import { Message } from "@/screens/Message";

// Navigation par l'ancre de l'URL : le bouton « retour » du navigateur marche, sans routeur.
const route = () => location.hash.replace(/^#\/?/, "");
const go = (to: string) => {
  location.hash = to ? `/${to}` : "";
};

export default function App() {
  const [daily, setDaily] = useState<Daily | null>(null);
  const [path, setPath] = useState(route);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api.daily().then(
      (d) => {
        setDaily(d);
        setError(null);
      },
      (e: Error) => setError(e.message),
    );

  useEffect(() => {
    load();
    // l'écran ne change qu'une fois la progression relue : « retour » puis « reprendre » repart du bon endroit
    const on = () => load().then(() => setPath(route()));
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  if (error) return <Message title="La mine est fermée" text={error} />;
  if (!daily) return <Message title="Descente…" />;
  const done = daily.progress.every((p) => p.status === "done");
  const archiveDay = path.match(/^archives\/(\d{4}-\d{2}-\d{2})$/)?.[1];

  let screen;
  if (archiveDay) screen = <End key={archiveDay} daily={daily} date={archiveDay} onHome={() => go("")} />;
  else if (path === "archives") screen = <Archive onHome={() => go("")} />;
  else if (path === "bilan" || (path === "plongee" && done)) screen = <End daily={daily} onHome={() => go("")} />;
  else if (path === "plongee") screen = <Game daily={daily} onFinished={() => load().then(() => go("bilan"))} />;
  else screen = <Home daily={daily} onStart={() => go(done ? "bilan" : "plongee")} />;

  return <MotionConfig reducedMotion="user">{screen}</MotionConfig>;
}
