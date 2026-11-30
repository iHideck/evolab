import type { Metadata } from "next";
import Link from "next/link";
import { chapters } from "@/content/chapters";
import {
  CAPACITY,
  DEFAULT_DRUG_START_HOUR,
  DEFAULT_MUTATION_RATE,
  DILUTION_RATE,
  GROWTH_RATE,
  MAX_LEVEL,
  MIC_FOLD,
} from "@/sim/flask";
import { DrugSelectionLab } from "./DrugSelectionLab";
import { formatCount, formatFold } from "./flask-view";

export const metadata: Metadata = { title: "第2章 薬が選ぶ" };

const card = "grid content-start gap-2.5 rounded-xl border border-line bg-card px-4.5 py-4";
const link = "text-accent underline underline-offset-4";
const chapter1 = chapters.find((chapter) => chapter.number === 1);

export default function DrugSelectionPage() {
  return (
    <main className="grid gap-5">
      <nav>
        <Link href="/" className="text-sm text-accent underline underline-offset-4">
          ← 章の一覧
        </Link>
      </nav>
      <header className="grid gap-2">
        <p className="text-xs tracking-[0.12em] text-muted">第2章・大腸菌</p>
        <h1 className="text-[28px] font-bold">薬が選ぶ</h1>
        <p className="max-w-[40em] font-head text-[17px] font-bold text-balance">
          <span className="mr-1.5 text-accent">問い</span>
          フラスコの大腸菌に抗生物質を入れる。数はいったん減る。そのあと、どうなるか。
        </p>
      </header>

      <DrugSelectionLab>
        <div className={card}>
          <h3 className="font-bold">画面で起きていること</h3>
          <ul className="grid list-disc gap-1.5 pl-5">
            <li>
              {chapter1?.status === "published" ? (
                <Link href={`/${chapter1.slug}/`} className={link}>
                  第1章
                </Link>
              ) : (
                "第1章"
              )}
              で見たように、耐性の突然変異は、薬とは関係なく、菌が増えるたびにまれに起きる。段が 1
              つ上がる変異は、{formatCount(1 / DEFAULT_MUTATION_RATE)}回に 1 回ほど（目安）。
            </li>
            <li>
              だから、薬を入れる前から、耐性の菌が少しいる。数億のうちの数十ほどで、ミュラー図では細すぎて見えない。
            </li>
            <li>
              薬がその段の MIC
              を超えると、その段の菌は増えずに死ぬ。生き残った耐性の菌の子孫が増えて、数が持ち直す。これが自然選択。
            </li>
            <li>
              薬が強すぎて段 1 の菌も死ぬと、持ち直す前に消える。段 2
              の菌は、まだほとんど生まれていないから。
            </li>
            <li>
              「自動で上げる」では、薬の中でも菌が少し増えられる。増えるたびに偶然生まれた、1
              段強い菌が選ばれて、段を 1 つずつのぼる。
            </li>
          </ul>
        </div>
        <div className={card}>
          <h3 className="font-bold">本物の実験</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted">装置</dt>
            <dd>
              モルビドスタット。11
              分ごとに濁り（OD）を測って、液を足す。濁りが決めた値（0.15）より濃く、前より増えていたら、薬の入った液を足す。そうでなければ、薬の無い液を足す
            </dd>
            <dt className="text-muted">菌と薬</dt>
            <dd>
              大腸菌。クロラムフェニコール・ドキシサイクリン・トリメトプリムの 3 つで、薬ごとに 5
              つの集団を別々に育てた
            </dd>
            <dt className="text-muted">日数</dt>
            <dd>約 20 日</dd>
            <dt className="text-muted">結果</dt>
            <dd>
              増える速さが半分になる濃さ（IC50）が、クロラムフェニコールで約 870
              倍、ドキシサイクリンで約 10 倍、トリメトプリムで約 1680
              倍になった。トリメトプリムでは、階段のように上がった
            </dd>
            <dt className="text-muted">遺伝子</dt>
            <dd>
              トリメトプリムでは、薬が働く酵素 DHFR の遺伝子に、どの集団も変異が 4 つ入った（1
              つは、遺伝子の前の調節の部分（プロモーター））。ほかの 2
              つの薬では、転写・翻訳・物の出し入れにかかわる、いろいろな遺伝子の組み合わせ
            </dd>
          </dl>
          <p className="text-[13px]">
            Toprak ら（2012）
            <a
              className={link}
              href="https://pmc.ncbi.nlm.nih.gov/articles/PMC3534735/"
              target="_blank"
              rel="noopener noreferrer"
            >
              論文の本文（PMC）
            </a>
          </p>
        </div>
      </DrugSelectionLab>

      <p className="text-[13px] text-muted">
        この章のモデル: 菌を、耐性の段（0〜{MAX_LEVEL}）と、突然変異 1 回ごとの系統に分け、3
        分ごとに、増える数と死ぬ数を決める。数が 1000
        より少ない系統は乱数で、多い系統は平均で進める。薬の無いときに増える速さは 1 時間に{" "}
        {GROWTH_RATE}、液が入れかわる速さは 1 時間に {DILUTION_RATE}
        （本物の装置に合わせた目安）。混み合いの上限は {formatCount(CAPACITY)}
        。段が 1 つ上がるごとに MIC が約 {formatFold(MIC_FOLD[1] ?? 1)} 倍になり、{MAX_LEVEL} 段で{" "}
        {formatFold(MIC_FOLD[MAX_LEVEL] ?? 1)} 倍（本物の実験のトリメトプリムに合わせた目安）。薬が
        MIC に近いほど増えにくく、超えると増えずに死ぬ。一定の薬は {DEFAULT_DRUG_START_HOUR}{" "}
        時間目に入れる。
      </p>
    </main>
  );
}
