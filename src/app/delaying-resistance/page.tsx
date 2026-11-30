import type { Metadata } from "next";
import Link from "next/link";
import { FlaskLab } from "./FlaskLab";
import { RefugeLab } from "./RefugeLab";

export const metadata: Metadata = { title: "第7章 広がりを遅らせる作戦" };

const card = "grid content-start gap-2.5 rounded-xl border border-line bg-card px-4.5 py-4";
const link = "text-accent underline underline-offset-4";

export default function DelayingResistancePage() {
  return (
    <main className="grid gap-5">
      <nav>
        <Link href="/" className="text-sm text-accent underline underline-offset-4">
          ← 章の一覧
        </Link>
      </nav>
      <header className="grid gap-2">
        <p className="text-xs tracking-[0.12em] text-muted">第7章・大腸菌とハエ</p>
        <h1 className="text-[28px] font-bold">広がりを遅らせる作戦</h1>
        <p className="max-w-[40em] font-head text-[17px] font-bold">
          <span className="mr-1.5 text-accent">問い</span>
          耐性の広がりを、どれだけ遅らせられるか。
        </p>
      </header>

      <section aria-labelledby="flask-heading" className="grid gap-4">
        <div className="grid gap-1.5">
          <h2 id="flask-heading" className="text-xl font-bold">
            大腸菌: 2 つの薬を同時に使う
          </h2>
          <p className="max-w-[44em]">
            薬を 1 つだけ使うと、その薬に耐える菌が生き残って増える。では、2
            つの薬を同時に使ったらどうか。たくさんのフラスコで試す。
          </p>
        </div>
        <FlaskLab>
          <div className={card}>
            <h3 className="font-bold">画面で起きていること</h3>
            <ul className="grid list-disc gap-1.5 pl-5">
              <li>1 本のフラスコで、菌を 10 億匹まで増やしてから、薬を入れる。</li>
              <li>
                突然変異は、増えるあいだに、薬とは関係なく、まれに起きる。10 億匹のフラスコには、薬
                A に耐える菌も、B に耐える菌も、平均 3 匹ずついる。0 匹のフラスコもある。
              </li>
              <li>
                薬は、耐える菌を選ぶだけ（自然選択）。A だけを入れると、A
                に耐える数匹が生き残り、フラスコいっぱいまで増える。
              </li>
              <li>
                同時に入れると、両方に耐える菌しか生き残れない。1
                匹が両方の突然変異を持つ確率は、片方ずつの確率のかけ算なので、とても小さい。
              </li>
              <li>
                同じ試行なら、薬の入れ方を変えても、フラスコの中身は同じ。入れ方だけを変えて比べられる。
              </li>
            </ul>
          </div>
          <div className={card}>
            <h3 className="font-bold">本物では</h3>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted">考え方</dt>
              <dd>
                耐性の突然変異が別々に起きるなら、両方に耐える確率は、片方ずつの確率のかけ算になる。100
                万分の 1 と 1000 万分の 1 なら、10 兆分の 1
              </dd>
              <dt className="text-muted">害虫でも</dt>
              <dd>
                2
                種類以上の毒を同時に作る遺伝子組換え作物（ピラミッド）は、毒のちがう作物を時期で入れ替えたり、場所で分けて植えたりするより、耐性を遅らせやすいとされる
              </dd>
              <dt className="text-muted">成り立たないとき</dt>
              <dd>1 つの突然変異で、2 つの薬の両方に耐えられるときは、このかけ算にならない</dd>
            </dl>
            <p className="text-[13px]">
              Fischbach（2011）
              <a
                className={link}
                href="https://pmc.ncbi.nlm.nih.gov/articles/PMC3196371/"
                target="_blank"
                rel="noopener noreferrer"
              >
                総説の本文
              </a>
              ・Tabashnik と Carrière（2017）
              <a
                className={link}
                href="https://www.nature.com/articles/nbt.3974"
                target="_blank"
                rel="noopener noreferrer"
              >
                論文の要旨
              </a>
            </p>
          </div>
        </FlaskLab>
      </section>

      <section aria-labelledby="refuge-heading" className="grid gap-4">
        <div className="grid gap-1.5">
          <h2 id="refuge-heading" className="text-xl font-bold">
            ハエ: 殺虫剤をまかない区画を残す
          </h2>
          <p className="max-w-[44em]">
            殺虫剤をまく畑の一部に、まかない区画（避難所）を残す。
            <strong className="font-bold">挑戦</strong>: 耐性の遺伝子 R の割合を、何世代のあいだ 1%
            より低く保てるか。避難所の広さと、R の性質（第5章の顕性・潜性）を変えて試す。
          </p>
        </div>
        <RefugeLab>
          <div className={card}>
            <h3 className="font-bold">画面で起きていること</h3>
            <ul className="grid list-disc gap-1.5 pl-5">
              <li>初めの R の割合は 0.1%。R のほとんどは、RS のハエの中にある。</li>
              <li>
                殺虫剤をまく区画は、SS の 99% が死ぬほど濃い（高い濃さ）。R が潜性なら、RS
                も同じだけ死ぬ。生き残りやすいのは RR だけ。
              </li>
              <li>
                避難所では、どのハエも死なない。そこで生き残った SS が、次の世代の親の多くになる。
              </li>
              <li>
                まれな RR の子も、避難所から来た SS と交配すると RS になる。R が潜性なら、RS
                は次の散布で死ぬ。だから R の割合は、なかなか増えない。
              </li>
              <li>R が顕性だと、RS も生き残る。避難所を残しても、数世代で 1% を超える。</li>
            </ul>
          </div>
          <div className={card}>
            <h3 className="font-bold">本物の例</h3>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted">作物</dt>
              <dd>
                Bt
                という細菌が作る、害虫に効くタンパク質（毒）を、自分で作るようにした遺伝子組換えのトウモロコシ・ワタ・ダイズ（Bt
                作物）
              </dd>
              <dt className="text-muted">害虫</dt>
              <dd>ガ 14 種と甲虫 1 種。ハエではない</dd>
              <dt className="text-muted">避難所</dt>
              <dd>
                毒を作らない作物の区画。まれな耐性の虫が、避難所の多くの虫と交配する。耐性が潜性なら、その子は
                Bt 作物の上で死ぬ
              </dd>
              <dt className="text-muted">高い濃さ</dt>
              <dd>RS もほとんど死ぬほど、毒が濃いこと。このとき耐性は潜性としてふるまう</dd>
              <dt className="text-muted">結果</dt>
              <dd>
                耐性で効き目が落ちた例は、2005 年の 3 件から、2016 年の 16
                件に増えた。高い濃さの基準を満たしていたのは、害虫が効きにくくならなかった 13
                件のうち 9 件。耐性が出た・出かけた 17 件では 0 件
              </dd>
            </dl>
            <p className="text-[13px]">
              Tabashnik と Carrière（2017）
              <a
                className={link}
                href="https://www.nature.com/articles/nbt.3974"
                target="_blank"
                rel="noopener noreferrer"
              >
                論文の要旨
              </a>
            </p>
          </div>
        </RefugeLab>
      </section>

      <div className={`${card} max-w-[44em]`}>
        <h3 className="font-bold">この章の注意</h3>
        <p>
          この章は、考え方を確かめるための模型。実際の治療や防除は、専門家が、ほかの多くのことを考えて決める。
        </p>
      </div>

      <p className="text-[13px] text-muted">
        この章のモデル: 大腸菌は、1 本のフラスコで 10 億匹まで増やす。どの 1 匹も、薬 A と薬 B
        の耐性の突然変異を、別々にそれぞれ約 3 億分の 1 の確率で持つ。薬を入れると、耐えない菌は 1
        時間で 10 分の 1 に減り、耐える菌は 30 分で 2 倍に増える。ハエは、1 つの遺伝子座に S と
        R。毎世代、任意交配で生まれた子が、広さの割合で 2 つの区画に分かれる。殺虫剤をまく区画では
        SS の 99% が死に、RS が死ぬ割合は R の性質で変わる（潜性は SS
        と同じ、中間は約半分、顕性は死なない）。避難所では死なない。両方の区画の生き残りが親になる。偶然のゆれと、R
        の代償は入れていない。初めの R の割合は 0.1%。地図には、選んだ 240
        匹だけを描く。数値はどれも目安。
      </p>
    </main>
  );
}
