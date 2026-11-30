/** 凡例の色見本。line なら線の形、そうでなければ四角 */
export function Swatch({ color, line = false }: { color: string; line?: boolean }) {
  return (
    <i
      className={`mr-1.5 inline-block align-middle ${line ? "h-1 w-3.5 rounded-sm" : "size-3 rounded-[3px] align-[-1px]"}`}
      style={{ background: color }}
    />
  );
}
