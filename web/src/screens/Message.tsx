/** Écran d'attente ou d'erreur, dans le noir de la mine. */
export function Message({ title, text }: { title: string; text?: string }) {
  return (
    <main className="grid h-dvh place-items-center bg-background p-10">
      <div className="max-w-3xl text-center">
        <h1 className="display text-[64px] leading-[0.95] text-primary">{title}</h1>
        {text ? <p className="mt-5 text-[24px] text-foreground/85">{text}</p> : <span aria-hidden="true" className="mx-auto mt-6 block size-2.5 animate-ping rounded-full bg-primary" />}
      </div>
    </main>
  );
}
