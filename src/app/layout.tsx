import type { Metadata } from "next";
import { BIZ_UDPGothic, IBM_Plex_Mono, Zen_Kaku_Gothic_New } from "next/font/google";
import "./globals.css";

const body = BIZ_UDPGothic({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-biz",
  display: "swap",
  preload: false,
});
const head = Zen_Kaku_Gothic_New({
  weight: ["700", "900"],
  subsets: ["latin"],
  variable: "--font-zen",
  display: "swap",
  preload: false,
});
const mono = IBM_Plex_Mono({
  weight: ["400", "500"],
  subsets: ["latin"],
  variable: "--font-plex",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "耐性進化ラボ", template: "%s | 耐性進化ラボ" },
  description:
    "大腸菌とショウジョウバエが、薬への耐性を得ていく進化を、動くシミュレーションとグラフで学ぶサイト。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja" className={`${body.variable} ${head.variable} ${mono.variable}`}>
      <body className="px-4 py-8 text-[15px]">
        <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-8">
          {children}
          <footer className="grid gap-2 border-t border-line pt-5 text-[13px] text-muted">
            <p>
              モデルは教材用に単純にしてあり、数値は目安です。医療や害虫の防除の判断には使えません。
            </p>
            <p>
              <a
                className="text-accent underline underline-offset-4"
                href="https://github.com/iHideck/evolab"
              >
                ソースコード（GitHub）
              </a>
            </p>
          </footer>
        </div>
      </body>
    </html>
  );
}
