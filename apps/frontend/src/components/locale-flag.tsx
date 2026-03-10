import { useState } from "react";

interface LocaleFlagProps {
  locale: string;
  label?: string;
  className?: string;
}

export function LocaleFlag({ locale, label, className }: LocaleFlagProps) {
  const cc = locale.split("-")[1]?.toLowerCase() ?? "un";
  const [failed, setFailed] = useState(false);
  const displayLabel = label ?? locale;
  const base = `inline-flex items-center justify-center rounded-sm shrink-0 align-middle${className ? ` ${className}` : ""}`;

  if (failed) {
    return (
      <span
        className={`${base} bg-muted text-[9px] font-bold text-muted-foreground tracking-tight leading-none`}
        style={{ width: 20, height: 15 }}
        title={displayLabel}
        aria-label={displayLabel}
      >
        {cc.toUpperCase()}
      </span>
    );
  }

  return (
    <img
      src={`https://flagcdn.com/20x15/${cc}.png`}
      srcSet={`https://flagcdn.com/40x30/${cc}.png 2x`}
      width={20}
      height={15}
      alt={displayLabel}
      title={displayLabel}
      className={`inline-block rounded-sm object-cover align-middle shrink-0${className ? ` ${className}` : ""}`}
      onError={() => setFailed(true)}
    />
  );
}
