import type { Metadata } from "next";
import Link from "next/link";
import { formatCount } from "@/app/drug-selection/flask-view";
import { chapters } from "@/content/chapters";
import { DEFAULT_RATES, DRUG_KILL, INITIAL_RESISTANT, POPULATION_SIZE } from "@/sim/reversal";
import { ModifierLab } from "./ModifierLab";
import { AUTO_STOP_GENERATION, FLY_PARAMS, INITIAL_R } from "./modifier-run";
import { ReversalLab } from "./ReversalLab";
import { AFTER_STOP_GENERATIONS, COSTS, DRUG_GENERATIONS } from "./reversal-run";

export const metadata: Metadata = { title: "第6章 耐性の代償と、消えにくさ" };

const card = "grid content-start gap-2.5 rounded-xl border border-line bg-card px-4.5 py-4";
const link = "text-accent underline underline-offset-4";

function ChapterLink({ number }: { number: number }) {
  const chapter = chapters.find((c) => c.number === number);
  if (chapter?.status !== "published") return <>第{number}章</>;
  return (
    <Link href={`/${chapter.slug}/`} className={link}>
      第{number}章
    </Link>
  );
}

function Source({ href, children }: { href: string; children: string }) {
  return (
    <a className={link} href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

const percent = (x: number) => `${Math.round(x * 100)}%`;
const perBillion = (rate: number) => Math.round(rate * 1e9 * 10) / 10;

export default function CostOfResistancePage() {
  return (
    <main className="grid gap-5">
      <nav>
        <Link href="/" className="text-sm text-accent underline underline-offset-4">
          ← 章の一覧
        </Link>
      </nav>
      <header className="grid gap-2">
        <p className="text-xs tracking-[0.12em] text-muted">第6章・大腸菌とハエ</p>
        <h1 className="text-[28px] font-bold">耐性の代償と、消えにくさ</h1>
        <p className="max-w-[40em] font-head text-[17px] font-bold text-balance">
          <span className="mr-1.5 text-accent">問い</span>
          薬をやめれば、耐性菌は減っていくか。元に戻るか。
        </p>
      </header>

      <section aria-labelledby="ecoli-heading" className="grid gap-4">
        <div className="grid gap-1.5">
          <h2 id="ecoli-heading" className="text-xl font-bold">
            大腸菌：薬をやめたあと
          </h2>
          <p className="max-w-[44em]">
            大腸菌を、薬の入った液で {DRUG_GENERATIONS} 世代育て、そのあと薬の無い液で{" "}
            {AFTER_STOP_GENERATIONS}{" "}
            世代育てる。耐性菌は、薬が無いと、薬の効く菌より増えるのが少し遅い。これを耐性の代償という。
          </p>
        </div>
        <ReversalLab>
          <div className={card}>
            <h3 className="font-bold">画面で起きていること</h3>
            <ul className="grid list-disc gap-1.5 pl-5">
              <li>
                薬を使うと、薬の効く菌（S）は減り、耐性菌（R）が増える。
                <ChapterLink number={2} />
                で見た自然選択。
              </li>
              <li>
                薬をやめても、薬の効く菌がいなければ、耐性菌に勝つ菌がいない。耐性菌が減るには、耐性の変異を元に戻す突然変異で、薬の効く菌（S&apos;）が生まれる必要がある。
              </li>
              <li>
                元に戻るには、変わった 1
                か所を、元のとおりに戻すしかない。だから、この変異はまれにしか起きない。
              </li>
              <li>
                耐性のまま、代償を打ち消す突然変異もある（補償の変異）。打ち消し方はいろいろあり、変われる場所が多いので、元に戻る変異よりずっと起きやすい。
              </li>
              <li>
                代償が大きいほど、代償の無い菌（S&apos; や
                R+C）は速く増える。代償が無ければ、耐性菌は薬が無くても不利にならない。
              </li>
            </ul>
          </div>
          <div className={card}>
            <h3 className="font-bold">本物の実験</h3>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted">菌と薬</dt>
              <dd>
                大腸菌。抗生物質ストレプトマイシンに耐性の、リボソームの遺伝子 rpsL の変異を持つ 2
                つの株
              </dd>
              <dt className="text-muted">代償</dt>
              <dd>薬の無い液で、1 世代に 14% と 18% 増えにくかった</dd>
              <dt className="text-muted">実験</dt>
              <dd>
                薬の無い液で、約 270〜350 世代、植え継いだ。16 の集団のすべてで、12
                回目の植え継ぎまでに、補償の変異を持つ耐性菌が主になった。最後の植え継ぎで、薬の効く菌が主になっていたのは
                2 つの集団だけ
              </dd>
              <dt className="text-muted">起きやすさ</dt>
              <dd>
                元に戻るには、決まった 1 字の置きかえが要る。補償の変異の作り方は 10
                通り以上あり、元に戻る変異より少なくとも 10 倍起きやすいと見積もった
              </dd>
              <dt className="text-muted">戻すと</dt>
              <dd>
                補償の変異が入った耐性菌の rpsL を、薬の効く型に入れかえると、かえって 1 世代に
                4〜30% 増えにくくなった
              </dd>
            </dl>
            <p className="text-[13px]">
              Schrag ら（1997）
              <Source href="https://pmc.ncbi.nlm.nih.gov/articles/PMC1688596/">
                論文の要旨（PMC）
              </Source>
              ・Levin ら（2000）
              <Source href="https://pmc.ncbi.nlm.nih.gov/articles/PMC1460977/">
                論文の本文（PMC）
              </Source>
              ・耐性の代償の総説は Andersson と Hughes（2010）
              <Source href="https://pubmed.ncbi.nlm.nih.gov/20208551/">要旨（PubMed）</Source>
            </p>
          </div>
        </ReversalLab>
      </section>

      <section aria-labelledby="fly-heading" className="grid gap-4">
        <div className="grid gap-1.5">
          <h2 id="fly-heading" className="text-xl font-bold">
            ハエ：代償を打ち消す遺伝子
          </h2>
          <p className="max-w-[44em]">
            ハエは遺伝子を 2 つずつ持つ（
            <ChapterLink number={5} />
            ）。ここでは、殺虫剤への耐性の遺伝子 R のほかに、R の代償を打ち消す遺伝子 M を考える。R
            と M は、別々の染色体にある。
          </p>
        </div>
        <ModifierLab>
          <div className={card}>
            <h3 className="font-bold">画面で起きていること</h3>
            <ul className="grid list-disc gap-1.5 pl-5">
              <li>
                殺虫剤をまくと、SS のハエが死に、R が広がる。R には代償があり、殺虫剤が無いと、RR と
                RS のハエは生き残りにくい。
              </li>
              <li>
                M を 1 つでも持つハエは、R の代償を背負わない。R を持たないハエには、M
                の効き目は無い。
              </li>
              <li>
                殺虫剤をまいている間は、ほとんどのハエが R を持つ。その中では、M
                を持つハエのほうが生き残りやすいので、M も広がる。
              </li>
              <li>殺虫剤をやめると、不利になるのは、M を持たない RR と RS のハエだけ。</li>
              <li>
                殺虫剤を長くまいてからやめると、SS はほとんど残っていない。M がいなくても、R
                が減り始めるまでに長くかかる。
              </li>
            </ul>
          </div>
          <div className={card}>
            <h3 className="font-bold">本物の例（ショウジョウバエではない）</h3>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted">生き物</dt>
              <dd>
                オーストラリアのヒツジキンバエ（Lucilia cuprina）。ショウジョウバエとは別の種のハエ
              </dd>
              <dt className="text-muted">殺虫剤</dt>
              <dd>ダイアジノン</dd>
              <dt className="text-muted">耐性</dt>
              <dd>
                耐性の遺伝子 Rop-1 は、第 IV
                染色体にある。耐性が広がり始めたころ、耐性のハエは、殺虫剤が無いと不利だったと考えられている
              </dd>
              <dt className="text-muted">打ち消す遺伝子</dt>
              <dd>
                その後、野外の集団で、不利を打ち消す遺伝子（修飾遺伝子）が選ばれた。第 III
                染色体にあり、耐性の遺伝子とは連鎖していない。効き目は顕性
              </dd>
              <dt className="text-muted">いま</dt>
              <dd>耐性のハエの適応度は、殺虫剤の効くハエと同じくらいになった</dd>
            </dl>
            <p className="text-[13px]">
              McKenzie と Clarke（1988）
              <Source href="https://pmc.ncbi.nlm.nih.gov/articles/PMC1203491/">
                論文の要旨（PMC）
              </Source>
            </p>
          </div>
        </ModifierLab>
      </section>

      <div className="grid gap-2 text-[13px] text-muted">
        <p>
          この章のモデル（大腸菌）: 菌の数は {formatCount(POPULATION_SIZE)}
          で変わらない。初めは耐性菌が {INITIAL_RESISTANT}{" "}
          個。世代ごとに、増えやすさの比で次の世代の数を決め、耐性菌から、補償の変異（10 億回に{" "}
          {perBillion(DEFAULT_RATES.compensation)} 回）と元に戻る変異（10 億回に{" "}
          {perBillion(DEFAULT_RATES.reversion)} 回）が起きる。変異の起きやすさは、Levin
          ら（2000）のシミュレーションと同じ目安。数が 1000
          より少ない型は、偶然でゆれるように乱数で決める。薬があると、薬の効く菌の増えやすさは{" "}
          {percent(1 - DRUG_KILL)}。耐性の代償は、小で {percent(COSTS.small)}、大で{" "}
          {percent(COSTS.large)}
          （目安）。補償の変異は、代償をすべて打ち消すとした。本物の補償の変異は、打ち消しきらないこともある。
        </p>
        <p>
          この章のモデル（ハエ）: R/S と M/m の 2 つの遺伝子座が別々の染色体にあり、組換え価は
          0.5。配偶子の 4
          つの型（RM・Rm・SM・Sm）の割合を、偶然のゆれなしに世代ごとに進める。殺虫剤で SS の{" "}
          {percent(FLY_PARAMS.kill)} が死に、RS は{" "}
          {percent(FLY_PARAMS.kill * (1 - FLY_PARAMS.dominance))} が死ぬ。代償は、RR が{" "}
          {percent(FLY_PARAMS.cost)}、RS が {percent(FLY_PARAMS.cost / 2)}（目安）。M を 1
          つでも持つハエは、代償を背負わない。初めの R は {percent(INITIAL_R)}
          。殺虫剤の操作に触れなければ、{AUTO_STOP_GENERATION} 世代目に自動でやめる。
        </p>
      </div>
    </main>
  );
}
