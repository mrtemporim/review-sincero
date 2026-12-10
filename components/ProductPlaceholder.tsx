type Props = {
  group?: string | null;
  sub?: string | null;
  className?: string;
  iconClassName?: string;
};

export default function ProductPlaceholder({
  group,
  sub,
  className = "grid h-20 w-20 shrink-0 place-items-center rounded-lg border border-line bg-surface2 text-muted sm:h-24 sm:w-24",
  iconClassName = "h-8 w-8 sm:h-10 sm:w-10",
}: Props) {
  const isAudio = sub === "fones";
  const isPhone = sub === "celulares";
  const isTvOrScreen = sub === "tvs" || sub === "notebooks";
  const isCareOrFragrance = group === "saude-beleza" || sub === "cuidados-pessoais";
  const isHomeOrAppliance = group === "eletrodomesticos" || group === "casa-moveis";

  return (
    <span className={className} aria-hidden="true">
      {isAudio && (
        <svg className={iconClassName} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 14v-2a9 9 0 0 1 18 0v2" />
          <rect x="2" y="13" width="4" height="7" rx="1.5" />
          <rect x="18" y="13" width="4" height="7" rx="1.5" />
        </svg>
      )}
      {!isAudio && isPhone && (
        <svg className={iconClassName} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="2" width="12" height="20" rx="2.5" />
          <path d="M11 18h2" />
        </svg>
      )}
      {!isAudio && !isPhone && isTvOrScreen && (
        <svg className={iconClassName} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="4" width="20" height="13" rx="2" />
          <path d="M8 21h8" />
          <path d="M12 17v4" />
        </svg>
      )}
      {!isAudio && !isPhone && !isTvOrScreen && isCareOrFragrance && (
        <svg className={iconClassName} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 3h6v4H9z" />
          <path d="M12 7v2" />
          <rect x="6" y="9" width="12" height="12" rx="2.5" />
          <path d="M6 14h12" />
        </svg>
      )}
      {!isAudio && !isPhone && !isTvOrScreen && !isCareOrFragrance && isHomeOrAppliance && (
        <svg className={iconClassName} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M4 9h16" />
          <circle cx="12" cy="15" r="3" />
        </svg>
      )}
      {!isAudio && !isPhone && !isTvOrScreen && !isCareOrFragrance && !isHomeOrAppliance && (
        <svg className={iconClassName} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 8l-9-5-9 5 9 5 9-5z" />
          <path d="M3 8v8l9 5 9-5V8" />
          <path d="M12 13v8" />
        </svg>
      )}
    </span>
  );
}