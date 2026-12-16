"use client";
import { useT } from "@/i18n";

export function LegalLinks() {
  const { t } = useT();
  const links = [
    [process.env.NEXT_PUBLIC_PRIVACY_URL, t("set.privacy")],
    [process.env.NEXT_PUBLIC_IMPRESSUM_URL, "Impressum"],
  ].filter(([href]) => href?.startsWith("https://"));
  if (!links.length) return null;
  return <nav className="flex flex-wrap justify-center gap-4 text-sm">
    {links.map(([href,label]) => <a className="py-3 text-accent underline" key={label} href={href}
      target="_blank" rel="noopener noreferrer">{label}</a>)}
  </nav>;
}
