interface LocaleFlagProps {
  locale: string;
  className?: string;
}

export function LocaleFlag({ locale, className }: LocaleFlagProps) {
  const cc = locale.split("-")[1]?.toLowerCase() ?? "un";
  return (
    <img
      src={`https://flagcdn.com/20x15/${cc}.png`}
      srcSet={`https://flagcdn.com/40x30/${cc}.png 2x`}
      width={20}
      height={15}
      alt={locale}
      title={locale}
      className={`inline-block rounded-sm object-cover align-middle shrink-0${className ? ` ${className}` : ""}`}
      onError={(e) => {
        (e.currentTarget as HTMLImageElement).style.visibility = "hidden";
      }}
    />
  );
}
