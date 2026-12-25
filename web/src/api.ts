// Client de l'API. Le serveur garde les réponses et le temps : ici, on ne fait que demander.

export type TierInfo = { tier: number; name: string; points: number; emoji: string };
export type Progress =
  | { status: "todo" }
  | { status: "started" }
  | { status: "done"; valid: boolean; canonical: string | null; tier: number | null; points: number };
export type Daily = {
  number: number;
  date: string;
  questions: number;
  seconds: number;
  meters_per_point: number;
  tiers: TierInfo[];
  miss_emoji: string;
  categories: string[];
  progress: Progress[];
};
export type Started = { idx: number; prompt: string; categorie: string; clock: string; deadline: string; now: string };
export type AnswerResult = {
  valid: boolean;
  retry: boolean; // réponse inconnue : refusée sans fermer la question
  late: boolean;
  canonical: string | null;
  tier: number | null;
  points: number;
  meters: number;
  share: number | null;
  players: number | null;
};
export type Find = { display: string; tier: number; share: number };
export type QuestionResult = {
  prompt: string;
  categorie: string;
  players: number;
  mine: (Extract<Progress, { status: "done" }> & { raw: string | null; tier_now: number | null; share: number | null }) | null;
  rare_finds: Find[];
  pepite: { display: string; share: number } | null;
};
export type Results = {
  number: number;
  date: string;
  points: number;
  meters: number;
  finished: boolean;
  others: number;
  deeper_than: number | null;
  questions: QuestionResult[];
};
export type AnswerList = { players: number; answers: Find[] };
export type ArchiveDay = { number: number; date: string; prompts: (string | null)[]; meters: number | null };
export type Me = { days_played: number; streak: number; best_meters: number; collection: Record<string, number> };

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Identifiant anonyme du joueur : une partie par jour et par navigateur. */
function playerId() {
  let id = localStorage.getItem("rockfilon.player");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("rockfilon.player", id);
  }
  return id;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await fetch(path, { ...init, headers: { "X-Player-Id": playerId(), "Content-Type": "application/json" } });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, "Connexion perdue avec la mine. Vérifie ta connexion puis recharge la page.");
  }
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw new ApiError(r.status, typeof body.detail === "string" ? body.detail : "La mine ne répond pas.");
  }
  return r.json();
}

export const api = {
  daily: () => call<Daily>("/api/daily"),
  start: (idx: number) => call<Started>(`/api/daily/question/${idx}/start`, { method: "POST" }),
  suggest: (idx: number, q: string, signal: AbortSignal) =>
    call<string[]>(`/api/daily/question/${idx}/suggest?q=${encodeURIComponent(q)}`, { signal }),
  answer: (idx: number, text: string) => call<AnswerResult>("/api/answer", { method: "POST", body: JSON.stringify({ idx, text }) }),
  results: () => call<Results>("/api/daily/results"),
  answers: (date: string, idx: number) => call<AnswerList>(`/api/day/${date}/answers/${idx}`),
  archive: () => call<ArchiveDay[]>("/api/archive"),
  archiveDay: (date: string) => call<Results>(`/api/archive/${date}`),
  me: () => call<Me>("/api/me"),
};
