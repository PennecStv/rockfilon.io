/** Écran d'attente ou d'erreur, dans le noir de la mine. */
export function Message({ title, text }: { title: string; text?: string }) {
  return (
    <main className="grid h-dvh place-items-center bg-background p-10">
      <div className="max-w-3xl text-center">
        <h1 className="pixel-shadow font-display text-[60px] leading-[0.9] text-primary">{title}</h1>
        {text ? <p className="mt-6 text-xl">{text}</p> : <p aria-hidden="true" className="mt-6 animate-pulse font-display text-[40px] text-primary">▼</p>}
      </div>
    </main>
  );
}
