import type { Metadata } from "next";
import Link from "next/link";
import { MegaPlateLab } from "./MegaPlateLab";

export const metadata: Metadata = { title: "第3章 濃さの階段をのぼる" };

const card = "grid content-start gap-2.5 rounded-xl border border-line bg-card px-4.5 py-4";

export default function MegaPlatePage() {
  return (
    <main className="grid gap-5">
      <nav>
        <Link href="/" className="text-sm text-accent underline underline-offset-4">
          ← 章の一覧
        </Link>
      </nav>
      <header className="grid gap-2">
        <p className="text-xs tracking-[0.12em] text-muted">第3章・大腸菌</p>
        <h1 className="text-[28px] font-bold">濃さの階段をのぼる</h1>
        <p className="max-w-[40em] font-head text-[17px] font-bold">
          <span className="mr-1.5 text-accent">問い</span>
          抗生物質の濃さが、外側から中央へ 10 倍ずつ上がる皿。大腸菌は中央まで進めるか。
        </p>
      </header>

      <MegaPlateLab>
        <div className={card}>
          <h3 className="font-bold">画面で起きていること</h3>
          <ul className="grid list-disc gap-1.5 pl-5">
            <li>
              突然変異は、薬とは関係なく、増えるたびにまれに起きる。薬は、起きた変異の中から、生き残れるものを選ぶだけ。
            </li>
            <li>
              変異が 1 つ入るごとに、MIC が約 10 倍になる。隣の帯へ進めるのは、1
              段強くなった変異体だけ。
            </li>
            <li>
              強くなった代わりに、増えるのが遅くなる（耐性の代償）。先頭を走るのは、いちばん強い系統とは限らない。
            </li>
          </ul>
        </div>
        <div className={card}>
          <h3 className="font-bold">本物の実験</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted">皿</dt>
            <dd>120 × 60 cm（MEGA-plate）</dd>
            <dt className="text-muted">薬</dt>
            <dd>トリメトプリム。0・3・30・300・3000 倍の帯を、外側から中央へ</dd>
            <dt className="text-muted">結果</dt>
            <dd>
              約 10 日で中央に届き、MIC は約 1 万倍になった。0
              から最高濃度へは直接は進めず、間に段を足すと進めた
            </dd>
          </dl>
          <p className="text-[13px]">
            Baym ら（2016）
            <a
              className="text-accent underline underline-offset-4"
              href="https://pubmed.ncbi.nlm.nih.gov/27609891/"
              target="_blank"
              rel="noopener noreferrer"
            >
              論文の要旨
            </a>
            ・
            <a
              className="text-accent underline underline-offset-4"
              href="https://hms.harvard.edu/news-events/multimedia/bugs-screen"
              target="_blank"
              rel="noopener noreferrer"
            >
              実験の動画（ハーバード大学医学部）
            </a>
          </p>
        </div>
      </MegaPlateLab>

      <p className="text-[13px] text-muted">
        この章のモデル: 皿を 270 × 135
        のマスに分け、細菌のいるマスから、空いた隣のマスへ増える。増えるときに、耐性が 1
        段上がる変異（既定は 0.2%）と、代償を打ち消す変異が起きる。時間の目盛りは、本物の実験の約 10
        日に合わせた。
      </p>
    </main>
  );
}
