import type { Metadata } from "next";
import Link from "next/link";
import { FluctuationLab } from "./FluctuationLab";
import { EXPERIMENT_16 } from "./fluctuation-view";

export const metadata: Metadata = { title: "第1章 耐性は先に生まれている" };

const card = "grid content-start gap-2.5 rounded-xl border border-line bg-card px-4.5 py-4";

export default function FluctuationTestPage() {
  return (
    <main className="grid gap-5">
      <nav>
        <Link href="/" className="text-sm text-accent underline underline-offset-4">
          ← 章の一覧
        </Link>
      </nav>
      <header className="grid gap-2">
        <p className="text-xs tracking-[0.12em] text-muted">第1章・大腸菌</p>
        <h1 className="text-[28px] font-bold">耐性は先に生まれている</h1>
        <p className="max-w-[40em] font-head text-[17px] font-bold">
          <span className="mr-1.5 text-accent">問い</span>
          大腸菌をファージ（細菌に感染するウイルス）にさらすと、ほとんどは死ぬが、生き残る耐性菌が少し出る。耐性は、さらされてから生まれるのか、さらされる前から偶然生まれているのか。
        </p>
      </header>

      <FluctuationLab>
        <div className={card}>
          <h3 className="font-bold">画面で起きていること</h3>
          <ul className="grid list-disc gap-1.5 pl-5">
            <li>どの試験管も、同じ数の菌から、同じように育てる。ちがうのは偶然だけ。</li>
            <li>
              「変異は先にある」世界では、菌が増えるうちに、まれに耐性の突然変異が起きる。早く起きた変異体ほど、さらすまでに何度も分裂し、子孫が倍々に増える。
            </li>
            <li>
              「さらされてから変わる」世界では、さらしたときに、どの菌も同じ確率で耐性になる。
            </li>
            <li>
              分散 ÷ 平均
              は、試験管ごとの数のばらつきの大きさ。同じ確率で起きることを数えたもの（ポアソン分布）なら、1
              に近くなる。
            </li>
            <li>どちらの世界でも、ファージは耐性菌だけを残す（自然選択）。</li>
          </ul>
        </div>
        <div className={card}>
          <h3 className="font-bold">本物の実験</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted">菌</dt>
            <dd>大腸菌 B 株と、それに感染するファージ（論文では virus α）</dd>
            <dt className="text-muted">試験管</dt>
            <dd>50〜500 個の菌から育てた 0.2 mL の培養を 20 本（実験 16）</dd>
            <dt className="text-muted">結果</dt>
            <dd>
              20 本の耐性菌の数（各培養の一部を皿にまいて数えた）は{" "}
              {EXPERIMENT_16.counts.join(", ")}。平均 {EXPERIMENT_16.mean}、分散{" "}
              {EXPERIMENT_16.variance} で、分散 ÷ 平均 は約{" "}
              {Math.round(EXPERIMENT_16.variance / EXPERIMENT_16.mean)}
            </dd>
            <dt className="text-muted">比べ</dt>
            <dd>1 本の培養から 10 回まいて数えたときは、平均 16.7、分散 15 で、ほぼ同じだった</dd>
          </dl>
          <p className="text-[13px]">
            Luria と Delbrück（1943）
            <a
              className="text-accent underline underline-offset-4"
              href="https://pmc.ncbi.nlm.nih.gov/articles/PMC1209226/"
              target="_blank"
              rel="noopener noreferrer"
            >
              論文の本文（PMC）
            </a>
          </p>
        </div>
      </FluctuationLab>

      <p className="text-[13px] text-muted">
        この章のモデル: 1 本の試験管に 400 個の大腸菌を入れ、18 回そろって分裂させる（約 1
        億個）。「変異は先にある」世界では、分裂でできた新しい菌が、1 億分の 1
        の確率で耐性の変異体になる。1 本あたりの変異は平均約 1.05 回で、本物の実験 23 の見積もり（87
        本のうち 29 本が 0 だったことから 1.10
        回）に近い。「さらされてから変わる」世界では、さらしたときに、どの菌も同じ確率で耐性になる。その確率は、耐性菌の数の平均が
        2 つの世界でそろうように決めた。数値は目安。
      </p>
    </main>
  );
}
