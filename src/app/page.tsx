import Link from "next/link";
import { chapters, type Chapter } from "@/content/chapters";

export default function Home() {
  return (
    <main className="grid gap-8">
      <header className="grid gap-3">
        <h1 className="text-[clamp(30px,5vw,44px)] font-black tracking-wide">耐性進化ラボ</h1>
        <p className="max-w-[44em]">
          大腸菌とショウジョウバエが、薬に強くなっていくまでを、早送りのシミュレーションで見るサイトです。皿やびんの見た目と、研究者が使うグラフを、同じシミュレーションから同時に見せます。
        </p>
      </header>

      <section className="grid gap-3" aria-labelledby="chapters-heading">
        <h2 id="chapters-heading" className="text-xl font-bold">
          章
        </h2>
        <ol className="grid grid-cols-[repeat(auto-fill,minmax(min(260px,100%),1fr))] gap-2">
          {chapters.map((chapter) => (
            <li key={chapter.number} className="min-w-0">
              <ChapterCard chapter={chapter} />
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}

function ChapterCard({ chapter }: { chapter: Chapter }) {
  const body = (
    <>
      <span className="row-span-2 font-mono text-[13px] text-muted">{chapter.number}</span>
      <span className="font-bold">{chapter.title}</span>
      <span className="text-[13px] text-muted">
        {chapter.organism}・{chapter.topic}
        {chapter.status === "planned" && "（準備中）"}
      </span>
    </>
  );
  const box =
    "grid h-full grid-cols-[auto_1fr] content-start items-baseline gap-x-3 rounded-lg border px-3 py-2.5";
  if (chapter.status === "planned") {
    return <div className={`${box} border-line bg-card opacity-70`}>{body}</div>;
  }
  return (
    <Link
      href={`/${chapter.slug}/`}
      className={`${box} border-accent bg-accent-soft hover:border-fg`}
    >
      {body}
    </Link>
  );
}
