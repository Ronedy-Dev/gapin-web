type Props = { size?: number; fill?: string; className?: string };
const icon =
  (width: number, children: React.ReactNode) =>
  // eslint-disable-next-line react/display-name -- petites icônes décoratives des maquettes
  ({ size = 22, fill = "none", className }: Props) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill}
      stroke="currentColor"
      strokeWidth={width}
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );

export const Globe = icon(
  2,
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
  </>,
);
export const Loupe = icon(
  2.4,
  <>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-4-4" />
  </>,
);
export const Tag = icon(
  1.5,
  <>
    <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" />
    <circle cx="7.5" cy="7.5" r="1.5" />
  </>,
);
export const Bubble = icon(2, <path d="M4 20l1.3-4A8 8 0 1 1 8 18.7Z" />);
export const Heart = icon(2, <path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11Z" />);
export const ShareIcon = icon(
  2,
  <>
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
  </>,
);
