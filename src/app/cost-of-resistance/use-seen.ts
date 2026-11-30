import { useEffect, useState, type RefObject } from "react";

/**
 * 要素の上の端が一度でも、画面の下の 2 割より上に入ったら true。ページの下の実験を、見る前に自動で再生し終えないため。
 * パネルの高さは画面の幅で変わるので、高さに対する割合ではなく、画面の中の位置で決める
 */
export function useSeen(ref: RefObject<Element | null>): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setSeen(true);
      },
      { rootMargin: "0px 0px -20% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, seen]);
  return seen;
}
