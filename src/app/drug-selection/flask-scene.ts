import { RESISTANCE_COLORS } from "@/lib/palette";
import { CAPACITY, DILUTION_RATE, GROWTH_RATE } from "@/sim/flask";
import { createRandom } from "@/sim/random";

const MAX_DOTS = 140;
/** 薬の無いときに落ち着く数。濁りがいちばん濃くなる */
const FULL = CAPACITY * (1 - DILUTION_RATE / GROWTH_RATE);
/** これより少ないと、液は澄んで見える */
const CLEAR = 1e6;

type Dot = { x: number; y: number; phase: number };

/** 液の面と底の高さ、首の幅（キャンバスの幅と高さに対する割合） */
const NECK = { left: 0.38, right: 0.62, top: 0.1, bottom: 0.34 };
const BASE = { left: 0.08, right: 0.92, y: 0.93 };
const SURFACE_Y = 0.5;

/** 高さ y（0〜1）での、フラスコの内側の左右の端 */
function sides(y: number): [number, number] {
  if (y <= NECK.bottom) return [NECK.left, NECK.right];
  const t = (y - NECK.bottom) / (BASE.y - NECK.bottom);
  return [NECK.left + (BASE.left - NECK.left) * t, NECK.right + (BASE.right - NECK.right) * t];
}

/** 濁りの濃さ（0〜1）。数の対数で、澄んだところから、薬の無いときの数まで */
export function turbidity(total: number): number {
  if (total <= CLEAR) return 0;
  return Math.min(1, Math.log10(total / CLEAR) / Math.log10(FULL / CLEAR));
}

/**
 * 点を段に割り当てる数。全部の点の数は濁りに比べ、段ごとには割合で分ける。
 * 少しでもいる段は、割合が小さくても 1 つは描く
 */
export function dotQuota(counts: readonly number[]): number[] {
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (total <= 0) return counts.map(() => 0);
  const dots = Math.round(MAX_DOTS * turbidity(total));
  return counts.map((n) => (n >= 1 ? Math.max(1, Math.round((dots * n) / total)) : 0));
}

/** フラスコの絵。液の濁りで菌の数を、点の色で耐性の段を描く。液は左の管から入り、右の管から出る */
export class FlaskScene {
  private readonly dots: Dot[];

  constructor() {
    const random = createRandom(2);
    this.dots = [];
    while (this.dots.length < MAX_DOTS) {
      const y = SURFACE_Y + 0.03 + random() * (BASE.y - SURFACE_Y - 0.06);
      const [left, right] = sides(y);
      const x = left + 0.03 + random() * (right - left - 0.06);
      this.dots.push({ x, y, phase: random() * Math.PI * 2 });
    }
  }

  draw(canvas: HTMLCanvasElement, counts: readonly number[], time: number): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    const total = counts.reduce((sum, n) => sum + n, 0);

    const outline = new Path2D();
    outline.moveTo(NECK.left * w, NECK.top * h);
    outline.lineTo(NECK.left * w, NECK.bottom * h);
    outline.lineTo(BASE.left * w, BASE.y * h);
    outline.lineTo(BASE.right * w, BASE.y * h);
    outline.lineTo(NECK.right * w, NECK.bottom * h);
    outline.lineTo(NECK.right * w, NECK.top * h);

    const [surfaceLeft, surfaceRight] = sides(SURFACE_Y);
    const liquid = new Path2D();
    liquid.moveTo(surfaceLeft * w, SURFACE_Y * h);
    liquid.lineTo(BASE.left * w, BASE.y * h);
    liquid.lineTo(BASE.right * w, BASE.y * h);
    liquid.lineTo(surfaceRight * w, SURFACE_Y * h);
    liquid.closePath();

    ctx.fillStyle = "#121921";
    ctx.fill(outline);
    ctx.fillStyle = "#18222c";
    ctx.fill(liquid);
    ctx.fillStyle = `rgba(222, 214, 192, ${0.04 + 0.3 * turbidity(total)})`;
    ctx.fill(liquid);

    const quota = dotQuota(counts);
    const levels: number[] = [];
    for (let level = quota.length - 1; level >= 0; level--) {
      for (let k = 0; k < (quota[level] ?? 0); k++) levels.push(level);
    }
    const dominant = counts.indexOf(Math.max(...counts));
    ctx.strokeStyle = "#e6ebf0";
    ctx.lineWidth = 1.2 * dpr;
    for (const rare of [false, true]) {
      levels.forEach((level, i) => {
        const dot = this.dots[i];
        const stronger = level > dominant;
        if (!dot || stronger !== rare) return;
        const dx = Math.sin(time * 0.9 + dot.phase) * 0.006;
        const dy = Math.cos(time * 0.7 + dot.phase * 1.3) * 0.004;
        ctx.beginPath();
        ctx.arc((dot.x + dx) * w, (dot.y + dy) * h, (rare ? 3.2 : 2.6) * dpr, 0, Math.PI * 2);
        ctx.fillStyle = RESISTANCE_COLORS[level] ?? "#ffffff";
        ctx.fill();
        if (rare) ctx.stroke();
      });
    }

    ctx.lineWidth = 1.5 * dpr;
    ctx.strokeStyle = "#5d6b78";
    ctx.lineJoin = "round";
    ctx.stroke(outline);
    ctx.beginPath();
    ctx.moveTo((NECK.left - 0.03) * w, NECK.top * h);
    ctx.lineTo((NECK.right + 0.03) * w, NECK.top * h);
    ctx.stroke();

    const pipeIn = 0.45 * w;
    const pipeOut = 0.55 * w;
    ctx.strokeStyle = "#94a1ad";
    ctx.beginPath();
    ctx.moveTo(pipeIn, 0.02 * h);
    ctx.lineTo(pipeIn, (SURFACE_Y + 0.12) * h);
    ctx.moveTo(pipeOut, 0.02 * h);
    ctx.lineTo(pipeOut, (SURFACE_Y - 0.01) * h);
    ctx.stroke();
    ctx.fillStyle = "#94a1ad";
    ctx.font = `${10 * dpr}px sans-serif`;
    ctx.textBaseline = "top";
    ctx.textAlign = "right";
    ctx.fillText("新しい液 ↓", pipeIn - 4 * dpr, 0.02 * h);
    ctx.textAlign = "left";
    ctx.fillText("↑ 出る液", pipeOut + 4 * dpr, 0.02 * h);
  }
}
