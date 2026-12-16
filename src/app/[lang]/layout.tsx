import type { Metadata, Viewport } from "next";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "../globals.css";
import { LANGS, type Lang } from "@/i18n/langs";
import { THEME_BOOT_SCRIPT } from "@/lib/store";

const APP_NAME = "Tankpreis";
const COPY: Record<Lang, { title: string; description: string; locale: string }> = {
  ko: {
    title: "내 주변 주유 가격",
    description: "내 위치 주변에서 가장 싼 주유소를 3초 안에. 독일 MTS-K 실시간 가격, 독일 평균·유럽 이웃 나라·한국과 비교.",
    locale: "ko_KR",
  },
  de: {
    title: "Spritpreise in der Nähe",
    description: "Die günstigste Tankstelle in deiner Nähe in drei Sekunden. Echtzeitpreise der MTS-K, Vergleich mit Bundesschnitt, Nachbarländern und Südkorea.",
    locale: "de_DE",
  },
  en: {
    title: "Fuel prices near you",
    description: "The cheapest petrol station near you in three seconds. Live MTS-K prices for Germany, compared with the national average, neighbouring countries and South Korea.",
    locale: "en_GB",
  },
};
/** Absolute base for share previews: the production domain on Vercel, localhost otherwise. */
const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  const copy = COPY[(LANGS as readonly string[]).includes(lang) ? (lang as Lang) : "en"];
  const title = `${APP_NAME} · ${copy.title}`;
  return {
    ...metadata,
    title: { default: title, template: `%s · ${APP_NAME}` },
    description: copy.description,
    openGraph: {
      type: "website",
      siteName: APP_NAME,
      title,
      description: copy.description,
      url: "/",
      locale: copy.locale,
      images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: APP_NAME }],
    },
    twitter: { card: "summary", title, description: copy.description, images: ["/icons/icon-512.png"] },
  };
}

const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: APP_NAME,
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    statusBarStyle: "default",
    startupImage: [
      { url: "/splash/splash-1290x2796.png", media: "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3)" },
      { url: "/splash/splash-1179x2556.png", media: "(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3)" },
      { url: "/splash/splash-1284x2778.png", media: "(device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3)" },
      { url: "/splash/splash-1170x2532.png", media: "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3)" },
      { url: "/splash/splash-1125x2436.png", media: "(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3)" },
      { url: "/splash/splash-1242x2688.png", media: "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3)" },
      { url: "/splash/splash-828x1792.png", media: "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2)" },
      { url: "/splash/splash-750x1334.png", media: "(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2)" },
      { url: "/splash/splash-1206x2622.png", media: "(device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3)" },
      { url: "/splash/splash-1320x2868.png", media: "(device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3)" },
    ],
  },
  formatDetection: { telephone: false, address: false },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f3f5" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0d11" },
  ],
};

/** One static page per language; proxy.ts picks one for "/" from the cookie or Accept-Language. */
export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}
export const dynamicParams = false;

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  return (
    <html lang={lang as Lang} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
