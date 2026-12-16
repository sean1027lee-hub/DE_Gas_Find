import { privacyUrl, imprintUrl } from "@/lib/legal";
import Link from "next/link";
import type { ReactNode } from "react";
import "./legal.css";

export const metadata = { robots: { index: false, follow: true }, referrer: "no-referrer" };

export default function LegalLayout({ children }: { children: ReactNode }) {
  return <html lang="de"><body>
    <div className="legal">
      <header><Link prefetch={false} href="/">← Tankpreis</Link>
        <nav aria-label="Rechtliches"><a href={privacyUrl}>Datenschutz</a>
          <a href={imprintUrl}>Impressum</a></nav>
      </header>
      <main>{children}</main>
      <footer><Link prefetch={false} href="/">Zurück zur Tankstellensuche</Link></footer>
    </div>
  </body></html>;
}
