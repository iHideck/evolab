import type { Metadata } from "next";
import Link from "next/link";
import { FlyLab } from "./FlyLab";

export const metadata: Metadata = { title: "第5章 ハエは遺伝子を2つ持つ" };

const card = "grid content-start gap-2.5 rounded-xl border border-line bg-card px-4.5 py-4";

export default function FlyDominancePage() {
  return (
    <main className="grid gap-5">
      <nav>
        <Link href="/" className="text-sm text-accent underline underline-offset-4">
          ← 章の一覧
        </Link>
      </nav>
      <header className="grid gap-2">
        <p className="text-xs tracking-[0.12em] text-muted">第5章・ショウジョウバエ</p>
        <h1 className="text-[28px] font-bold">ハエは遺伝子を2つ持つ</h1>
        <p className="max-w-[40em] font-head text-[17px] font-bold">
          <span className="mr-1.5 text-accent">問い</span>
          殺虫剤を毎世代まく。耐性の遺伝子 R が初めは 2% のとき、何世代で半分を超えるか。R
          が顕性か潜性かで違うか。
        </p>
      </header>

      <FlyLab>
        <div className={card}>
          <h3 className="font-bold">画面で起きていること</h3>
          <ul className="grid list-disc gap-1.5 pl-5">
            <li>ハエは遺伝子を 2 つずつ持つ。組み合わせは SS・RS・RR の 3 通り。</li>
            <li>
              RS で R の性質が表に出るとき、R は顕性。出ないとき、R
              は潜性。前は優性・劣性と呼んだが、優れている・劣っているという意味ではない。
            </li>
            <li>
              潜性だと、RS は SS と同じように死ぬ。R が少ないうちは、R のほとんどが RS
              の中にあるので、選ばれにくい。偶然で消えることも多い。
            </li>
            <li>
              顕性だと、最初は速い。ただし最後に残った S が RS の中に隠れて、なかなか消えない。
            </li>
            <li>大腸菌は遺伝子を 1 つずつしか持たないので、この「隠れる」ことが起きない。</li>
          </ul>
        </div>
        <div className={card}>
          <h3 className="font-bold">本物の例</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted">薬</dt>
            <dd>DDT</dd>
            <dt className="text-muted">遺伝子</dt>
            <dd>
              Cyp6g1。前に Accord
              というトランスポゾンが入り、解毒の酵素が多く作られる型が、世界中に広がった
            </dd>
            <dt className="text-muted">時間</dt>
            <dd>25 ℃ で卵から成虫まで約 9〜10 日。この画面では 1 世代を 10 日として数える</dd>
          </dl>
          <p className="text-[13px]">
            Daborn ら（2002）
            <a
              className="text-accent underline underline-offset-4"
              href="https://findanexpert.unimelb.edu.au/scholarlywork/256717-a-single-p450-allele-associated-with-insecticide-resistance-in-drosophila"
              target="_blank"
              rel="noopener noreferrer"
            >
              論文の情報
            </a>
            ・発生の日数は
            <a
              className="text-accent underline underline-offset-4"
              href="https://academic.oup.com/genetics/article/201/2/387/5930114"
              target="_blank"
              rel="noopener noreferrer"
            >
              Genetics 誌の解説
            </a>
          </p>
        </div>
      </FlyLab>

      <p className="text-[13px] text-muted">
        この章のモデル: 1 つの遺伝子座に S と
        R。毎世代、決まった数のハエが任意交配で生まれ、殺虫剤で SS の 8 割が死ぬ。RS が死ぬ割合は R
        の性質で変わる（潜性は SS と同じ、中間は半分、顕性は RR と同じ）。R には代償がある（RR は
        5%、RS は 2.5% 生き残りにくい）。びんには、選んだ 120 匹だけを描く。
      </p>
    </main>
  );
}
