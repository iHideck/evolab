export type Organism = "大腸菌" | "ショウジョウバエ" | "大腸菌とハエ";

type ChapterBase = {
  number: number;
  title: string;
  organism: Organism;
  topic: string;
};

// 公開した章だけが slug を持ち、src/app/<slug>/page.tsx に画面がある
export type Chapter =
  (ChapterBase & { status: "planned" }) | (ChapterBase & { status: "published"; slug: string });

export const chapters: readonly Chapter[] = [
  {
    number: 1,
    title: "耐性は先に生まれている",
    organism: "大腸菌",
    topic: "ルリアとデルブリュックの実験",
    status: "published",
    slug: "fluctuation-test",
  },
  {
    number: 2,
    title: "薬が選ぶ",
    organism: "大腸菌",
    topic: "フラスコの中の自然選択",
    status: "published",
    slug: "drug-selection",
  },
  {
    number: 3,
    title: "濃さの階段をのぼる",
    organism: "大腸菌",
    topic: "MEGA-plate",
    status: "published",
    slug: "mega-plate",
  },
  {
    number: 4,
    title: "通れる道はわずか",
    organism: "大腸菌",
    topic: "5つの変異の組み合わせ",
    status: "published",
    slug: "mutational-paths",
  },
  {
    number: 5,
    title: "ハエは遺伝子を2つ持つ",
    organism: "ショウジョウバエ",
    topic: "顕性と潜性",
    status: "published",
    slug: "fly-dominance",
  },
  {
    number: 6,
    title: "耐性の代償と、消えにくさ",
    organism: "大腸菌とハエ",
    topic: "薬をやめたあと",
    status: "published",
    slug: "cost-of-resistance",
  },
  {
    number: 7,
    title: "広がりを遅らせる作戦",
    organism: "大腸菌とハエ",
    topic: "薬の併用・避難所（リフュージ）",
    status: "published",
    slug: "delaying-resistance",
  },
];
