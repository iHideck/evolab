import { RESISTANCE_COLORS } from "@/lib/palette";
import { createRandom, type Random } from "@/sim/random";
import type { Generation } from "@/sim/flies";

/** 遺伝子型（R の数 0・1・2）の色。耐性の段の、いちばん弱い・中ほど・いちばん強い色 */
export const GENOTYPE_COLORS = [RESISTANCE_COLORS[0], RESISTANCE_COLORS[2], RESISTANCE_COLORS[4]];
export const DEAD_FLY_COLOR = "#59616a";
const SHOWN_FLIES = 120;

type Sprite = {
  genotype: number;
  alive: boolean;
  x: number;
  y: number;
  angle: number;
  speed: number;
  wobble: number;
  fallX: number;
  fallAngle: number;
};

/**
 * 飼育びんの絵。1 世代の中の時刻 phase（0〜1）で、生まれる・飛ぶ・散布で死んで落ちる、を描く。
 * ハエが多いときは、選んだ 120 匹だけを描く。
 */
export class VialScene {
  private sprites: Sprite[] = [];
  private source: Generation | null = null;
  private random: Random = createRandom(1);

  /** 描く世代を合わせる。世代が変わったら、ハエを選び直す */
  sync(generation: Generation | null, seed: number): void {
    if (generation === this.source) return;
    this.source = generation;
    this.random = createRandom(seed * 31 + (generation?.record.generation ?? 0));
    if (!generation) {
      this.sprites = [];
      return;
    }
    const n = generation.genotypes.length;
    const order = Array.from({ length: n }, (_, i) => i);
    const shown = Math.min(n, SHOWN_FLIES);
    for (let i = 0; i < shown; i++) {
      const j = i + Math.floor(this.random() * (n - i));
      [order[i], order[j]] = [order[j] ?? 0, order[i] ?? 0];
    }
    this.sprites = order.slice(0, shown).map((i) => ({
      genotype: generation.genotypes[i] ?? 0,
      alive: (generation.alive[i] ?? 0) === 1,
      x: 0.12 + this.random() * 0.76,
      y: 0.2 + this.random() * 0.62,
      angle: this.random() * Math.PI * 2,
      speed: 0.12 + this.random() * 0.18,
      wobble: this.random() * 10,
      fallX: 0.1 + this.random() * 0.8,
      fallAngle: this.random() * Math.PI,
    }));
  }

  /** 生きているハエを dt 秒ぶん動かす */
  move(dt: number, phase: number): void {
    for (const s of this.sprites) {
      if (!s.alive && phase > 0.58) continue;
      s.angle += (this.random() - 0.5) * 7.2 * dt;
      s.x += Math.cos(s.angle) * s.speed * dt;
      s.y += Math.sin(s.angle) * s.speed * dt * 0.8;
      if (s.x < 0.08 || s.x > 0.92) {
        s.angle = Math.PI - s.angle;
        s.x = Math.min(0.92, Math.max(0.08, s.x));
      }
      if (s.y < 0.12 || s.y > 0.8) {
        s.angle = -s.angle;
        s.y = Math.min(0.8, Math.max(0.12, s.y));
      }
    }
  }

  draw(canvas: HTMLCanvasElement, phase: number, spray: boolean, time: number): void {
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
    const vx = w * 0.1;
    const vw = w * 0.8;
    const vy = h * 0.09;
    const vh = h * 0.86;
    const radius = vw * 0.18;
    const foodTop = vy + vh * 0.84;

    ctx.save();
    roundRect(ctx, vx, vy, vw, vh, radius);
    ctx.fillStyle = "#121921";
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = "#2b2a26";
    ctx.fillRect(vx, foodTop, vw, vh);
    ctx.fillStyle = "#3a3832";
    ctx.fillRect(vx, foodTop, vw, 3 * dpr);
    if (spray && phase > 0.5 && phase < 0.95) {
      const a = Math.sin(((phase - 0.5) / 0.45) * Math.PI) * 0.28;
      const mist = ctx.createLinearGradient(0, vy, 0, foodTop);
      mist.addColorStop(0, `rgba(190,215,230,${a})`);
      mist.addColorStop(1, "rgba(190,215,230,0)");
      ctx.fillStyle = mist;
      ctx.fillRect(vx, vy, vw, foodTop - vy);
    }
    const ground = foodTop - 3 * dpr;
    for (const s of this.sprites) {
      const dying = !s.alive && phase > 0.58;
      const fall = dying ? Math.min(1, (phase - 0.58) / 0.22) : 0;
      const flyY = vy + vh * s.y;
      const px = vx + vw * (dying ? s.x + (s.fallX - s.x) * fall * 0.3 : s.x);
      const py = dying
        ? flyY + (ground - flyY) * fall * fall
        : flyY + Math.sin(time * 3 + s.wobble) * 1.2 * dpr;
      const alpha = dying ? 0.35 + 0.4 * (1 - fall) : Math.min(1, phase / 0.18);
      drawFly(ctx, px, py, dying ? s.fallAngle + fall * 2 : s.angle, 4.2 * dpr, {
        color: dying ? DEAD_FLY_COLOR : (GENOTYPE_COLORS[s.genotype] ?? DEAD_FLY_COLOR),
        alpha,
        dead: dying,
        time: time + s.wobble,
      });
    }
    ctx.restore();

    ctx.lineWidth = 1.5 * dpr;
    ctx.strokeStyle = "#5d6b78";
    roundRect(ctx, vx, vy, vw, vh, radius);
    ctx.stroke();
    ctx.fillStyle = "#c9d2da";
    roundRect(ctx, vx - 4 * dpr, vy - h * 0.05, vw + 8 * dpr, h * 0.075, 6 * dpr);
    ctx.fill();
    ctx.fillStyle = "#94a1ad";
    ctx.font = `${11 * dpr}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("えさ", vx + vw / 2, foodTop + (vy + vh - foodTop) / 2 + 4 * dpr);
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFly(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number,
  look: { color: string; alpha: number; dead: boolean; time: number },
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = look.alpha;
  const flap = look.dead ? 0 : Math.sin(look.time * 40) * 0.25;
  ctx.fillStyle = "rgba(215,228,240,0.38)";
  ctx.beginPath();
  ctx.ellipse(-size * 0.3, -size * 0.55, size * 0.95, size * 0.42, -0.5 - flap, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-size * 0.3, size * 0.55, size * 0.95, size * 0.42, 0.5 + flap, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = look.color;
  ctx.beginPath();
  ctx.ellipse(-size * 0.15, 0, size * 0.95, size * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(size * 0.85, 0, size * 0.36, 0, Math.PI * 2);
  ctx.fill();
  // ショウジョウバエの野生型の赤い目
  ctx.fillStyle = look.dead ? "#3e444b" : "#c8323a";
  ctx.beginPath();
  ctx.arc(size * 0.98, -size * 0.24, size * 0.17, 0, Math.PI * 2);
  ctx.arc(size * 0.98, size * 0.24, size * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
