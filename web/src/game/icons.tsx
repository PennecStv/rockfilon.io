// Icônes de l'interface, en trait : nettes à toutes les tailles, couleur du texte.

type Props = { size?: number; className?: string };

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

export const PickaxeIcon = ({ size = 22, className }: Props) => (
  <svg {...base(size)} className={className}>
    <path d="M13.5 10.5 4 20" strokeWidth={2.4} />
    <path d="M4.5 6.8C9.2 2.6 15.6 3 20.2 9.6" strokeWidth={2.6} />
    <path d="m11.6 6.6 4.8 4.8" strokeWidth={3.2} />
  </svg>
);

export const SoundIcon = ({ on, size = 20, className }: Props & { on: boolean }) => (
  <svg {...base(size)} className={className}>
    <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor" strokeWidth={1.6} />
    {on ? (
      <>
        <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
        <path d="M18.2 6.5a8 8 0 0 1 0 11" />
      </>
    ) : (
      <path d="m16 9.5 5 5m0-5-5 5" />
    )}
  </svg>
);

export const ArrowDownIcon = ({ size = 20, className }: Props) => (
  <svg {...base(size)} className={className}>
    <path d="M12 5v14m-6-6 6 6 6-6" />
  </svg>
);
