"use client";
import { privacyUrl, imprintUrl } from "@/lib/legal";
import { useT } from "@/i18n";

export function LegalLinks() {
  const { t } = useT();
  const links = [
    [privacyUrl, t("set.privacy")],
    [imprintUrl, "Impressum"],
  ];
  return <nav className="flex flex-wrap justify-center gap-4 text-sm">
    {links.map(([href,label]) => <a className="py-3 text-accent underline" key={label} href={href}
      target={href.startsWith("/") ? "_self" : "_blank"} rel="noopener noreferrer">{label}</a>)}
  </nav>;
}
