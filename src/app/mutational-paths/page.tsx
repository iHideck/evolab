import type { Metadata } from "next";
import Link from "next/link";
import { PathsLab } from "./PathsLab";
import { FOLD_TEXT, ORDER_COUNT, TOP, formatMic, micOf } from "./paths-view";

export const metadata: Metadata = { title: "第4章 通れる道はわずか" };

const card = "grid content-start gap-2.5 rounded-xl border border-line bg-card px-4.5 py-4";

export default function MutationalPathsPage() {
  return (
    <main className="grid gap-5">
      <nav>
        <Link href="/" className="text-sm text-accent underline underline-offset-4">
          ← 章の一覧
        </Link>
      </nav>
      <header className="grid gap-2">
        <p className="text-xs tracking-[0.12em] text-muted">第4章・大腸菌</p>
        <h1 className="text-[28px] font-bold">通れる道はわずか</h1>
        <p className="max-w-[40em] font-head text-[17px] font-bold">
          <span className="mr-1.5 text-accent">問い</span>5 つの変異がそろうと、耐性は
          {FOLD_TEXT}になる。変異は 1 つずつ入るので、そろうまでの道（順番）は {ORDER_COUNT}{" "}
          通り。自然選択で通れる道は、いくつあるか。
        </p>
      </header>

      <PathsLab>
        <div className={card}>
          <h3 className="font-bold">画面で起きていること</h3>
          <ul className="grid list-disc gap-1.5 pl-5">
            <li>四角の並び 1 つが、1 つの型。5 つの変異の有無で、型は 32 通りある。</li>
            <li>
              白い点は、変異なしの型から、1
              歩ずつ上の段へのぼる。進めるのは、いまより耐性（MIC）が高い型だけ。高い型がいくつかあれば、くじで
              1 つ選ぶ。
            </li>
            <li>
              MIC
              が同じか下がる一歩には、進まない。自然選択は、そのときに有利な変異しか広めないから。
            </li>
            <li>線の太さは、その一歩を通った回数。</li>
          </ul>
        </div>
        <div className={card}>
          <h3 className="font-bold">本物の実験</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted">酵素</dt>
            <dd>TEM β-ラクタマーゼ。ペニシリンなどの薬を分解して、効かなくする</dd>
            <dt className="text-muted">薬</dt>
            <dd>セフォタキシム（第 3 世代のセファロスポリン系の抗生物質）</dd>
            <dt className="text-muted">変異</dt>
            <dd>
              g4205a は、遺伝子の手前の、アミノ酸を変えない変異。遺伝子の発現を約 2.5
              倍にする。A42G・E104K・M182T・G238S は、酵素のアミノ酸を 1 つ置き換える（A42G は、42
              番のアミノ酸が A から G に変わる）
            </dd>
            <dt className="text-muted">測り方</dt>
            <dd>
              32
              通りの型をすべて作って大腸菌に持たせ、MIC（菌が育たなくなる、いちばん薄い薬の濃さ）を
              3 回ずつ測った
            </dd>
            <dt className="text-muted">結果</dt>
            <dd>
              5 つそろうと、MIC は {formatMic(micOf(0))} から {formatMic(micOf(TOP))}{" "}
              µg/mL。通れる道の数は、予想の札で確かめる
            </dd>
          </dl>
          <p className="text-[13px]">
            M182T は、それだけだと酵素が薬を分解する力を少し下げるが、酵素を安定にする。G238S
            は分解する力を上げるが、酵素を不安定にする。2 つがそろうと、耐性が大きく上がる。
          </p>
          <p className="text-[13px] text-muted">
            論文の要旨にある「約 10 万倍」は、ほかの研究で測った値。この章の値は、論文の表 1
            による。
          </p>
          <p className="text-[13px]">
            Weinreich ら（2006）
            <a
              className="text-accent underline underline-offset-4"
              href="https://pubmed.ncbi.nlm.nih.gov/16601193/"
              target="_blank"
              rel="noopener noreferrer"
            >
              論文の要旨
            </a>
          </p>
        </div>
      </PathsLab>

      <p className="text-[13px] text-muted">
        この章のモデル: 型は 5 つの変異の有無で 32 通り。MIC は、論文の表 1 の値（3
        回の測定の中央値）を使う。変異は 1
        つずつ入り、集団全体に広まってから次が入る。もとには戻らない。次の一歩は、MIC
        が今より高い隣の型から、どれも同じ確率で選ぶ（論文のいちばん簡単なモデル）。MIC
        が同じか下がる一歩は選ばない。集団の大きさや、変異が起きるまでの時間は考えない。道の確率は目安。論文は、MIC
        を大きく上げる変異ほど広まりやすいモデルでも計算し、通りやすい道が、さらに少しの道にかたよった。
      </p>
    </main>
  );
}
