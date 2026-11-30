import { DEAD_FLY_COLOR, GENOTYPE_COLORS } from "@/app/fly-dominance/vial-scene";
import { survival } from "@/sim/flies";
import { createRandom, type Random } from "@/sim/random";
import { bornShares, type RefugeParams } from "@/sim/refuge";

const SHOWN_FLIES = 240;
/** 区画の地の色。ちがいは緑みと、境の線と、区画の名前で見せる */
export const SPRAYED_GROUND = "#161c23";
export const REFUGE_GROUND = "#122019";
const SPRAYED_CROP = "#222b35";
const REFUGE_CROP = "#1d3326";
const EDGE_COLOR = "#5d6b78";
const LABEL_COLOR = "#94a1ad";
/** 散布の霧が出ている時刻と、死ぬハエが落ち始める時刻（1 世代を 0〜1 とする） */
const SPRAY_FROM = 0.35;
const SPRAY_TO = 0.8;
const DIE_FROM = 0.55;

type Sprite = {
  genotype: number;
  inRefuge: boolean;
  alive: boolean;
  x: number;
  y: number;
  angle: number;
  speed: number;
  wobble: number;
  fallAngle: number;
};

/**
 * 畑の地図。左が殺虫剤をまく区画、右が避難所で、横幅は広さの割合。
 * 1 世代の中の時刻 phase（0〜1）で、生まれる・散布で死ぬ、を描く。ハエは、選んだ 240 匹だけを描く。
 */
export class FieldScene {
  private sprites: Sprite[] = [];
  private key = "";
  private refuge = 0;
  private random: Random = createRandom(1);

  /** 描く世代を合わせる。世代か条件が変わったら、ハエを選び直す */
  sync(r: number, p: RefugeParams, generation: number): void {
    const key = `${generation}:${r}:${p.refuge}:${p.dominance}`;
    if (key === this.key) return;
    this.key = key;
    this.refuge = p.refuge;
    const random = createRandom(generation * 7919 + Math.round(p.refuge * 100) * 31 + 7);
    this.random = random;
    const born = bornShares(r);
    const base = { kill: p.kill, dominance: p.dominance, cost: p.cost };
    const sprayed = survival({ ...base, spray: true });
    const refuge = survival({ ...base, spray: false });
    this.sprites = Array.from({ length: SHOWN_FLIES }, () => {
      const u = random();
      const genotype = u < born[0] ? 0 : u < born[0] + born[1] ? 1 : 2;
      const inRefuge = random() < p.refuge;
      const [left, width] = this.area(inRefuge);
      return {
        genotype,
        inRefuge,
        alive: random() < ((inRefuge ? refuge : sprayed)[genotype] ?? 0),
        x: left + width * (0.08 + 0.84 * random()),
        y: 0.22 + 0.7 * random(),
        angle: random() * Math.PI * 2,
        speed: 0.03 + 0.04 * random(),
        wobble: random() * 10,
        fallAngle: random() * Math.PI,
      };
    });
  }

  /** 生きているハエを、自分の区画の中で dt 秒ぶん動かす */
  move(dt: number, phase: number): void {
    for (const s of this.sprites) {
      if (!s.alive && phase > DIE_FROM) continue;
      const [left, width] = this.area(s.inRefuge);
      s.angle += (this.random() - 0.5) * 6 * dt;
      s.x += Math.cos(s.angle) * s.speed * dt * 0.5;
      s.y += Math.sin(s.angle) * s.speed * dt;
      const minX = left + width * 0.06;
      const maxX = left + width * 0.94;
      if (s.x < minX || s.x > maxX) {
        s.angle = Math.PI - s.angle;
        s.x = Math.min(maxX, Math.max(minX, s.x));
      }
      if (s.y < 0.2 || s.y > 0.94) {
        s.angle = -s.angle;
        s.y = Math.min(0.94, Math.max(0.2, s.y));
      }
    }
  }

  draw(canvas: HTMLCanvasElement, phase: number, time: number): void {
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
    const edge = Math.round(w * (1 - this.refuge));

    ctx.fillStyle = SPRAYED_GROUND;
    ctx.fillRect(0, 0, edge, h);
    ctx.fillStyle = REFUGE_GROUND;
    ctx.fillRect(edge, 0, w - edge, h);
    drawCrop(ctx, 0, edge, h, SPRAYED_CROP, dpr);
    drawCrop(ctx, edge, w, h, REFUGE_CROP, dpr);

    if (phase > SPRAY_FROM && phase < SPRAY_TO && edge > 0) {
      const a = Math.sin(((phase - SPRAY_FROM) / (SPRAY_TO - SPRAY_FROM)) * Math.PI) * 0.3;
      const mist = ctx.createLinearGradient(0, 0, 0, h);
      mist.addColorStop(0, `rgba(190,215,230,${a})`);
      mist.addColorStop(1, `rgba(190,215,230,${a * 0.35})`);
      ctx.fillStyle = mist;
      ctx.fillRect(0, 0, edge, h);
    }

    if (this.refuge > 0) {
      ctx.save();
      ctx.strokeStyle = EDGE_COLOR;
      ctx.lineWidth = 1.5 * dpr;
      ctx.setLineDash([5 * dpr, 4 * dpr]);
      ctx.beginPath();
      ctx.moveTo(edge + 0.5, 0);
      ctx.lineTo(edge + 0.5, h);
      ctx.stroke();
      ctx.restore();
    }

    ctx.font = `${12 * dpr}px sans-serif`;
    ctx.textBaseline = "top";
    ctx.fillStyle = LABEL_COLOR;
    const pad = 8 * dpr;
    const sprayedLabel = "散布する区画";
    const refugeLabel = "避難所";
    if (ctx.measureText(sprayedLabel).width + pad * 2 < edge) ctx.fillText(sprayedLabel, pad, pad);
    if (ctx.measureText(refugeLabel).width + pad * 2 < w - edge) {
      ctx.fillText(refugeLabel, edge + pad, pad);
    }

    const size = Math.max(2.6, Math.min(4, w / dpr / 110)) * dpr;
    for (const s of this.sprites) {
      const dying = !s.alive && phase > DIE_FROM;
      const fall = dying ? Math.min(1, (phase - DIE_FROM) / 0.2) : 0;
      const px = w * s.x;
      const py =
        h * Math.min(0.97, s.y + fall * 0.04) + (dying ? 0 : Math.sin(time * 3 + s.wobble));
      drawFly(ctx, px, py, dying ? s.fallAngle + fall * 2 : s.angle, size, {
        color: dying ? DEAD_FLY_COLOR : (GENOTYPE_COLORS[s.genotype] ?? DEAD_FLY_COLOR),
        alpha: dying ? 0.3 + 0.45 * (1 - fall) : Math.min(1, phase / 0.15),
        dead: dying,
        time: time + s.wobble,
      });
    }
  }

  /** 区画の左の端と幅（0〜1） */
  private area(inRefuge: boolean): [left: number, width: number] {
    return inRefuge ? [1 - this.refuge, this.refuge] : [0, 1 - this.refuge];
  }
}

/** 作物の株を、うすい点の並びで描く */
function drawCrop(
  ctx: CanvasRenderingContext2D,
  from: number,
  to: number,
  h: number,
  color: string,
  dpr: number,
) {
  const step = 14 * dpr;
  ctx.fillStyle = color;
  for (let y = step * 1.6; y < h - step * 0.3; y += step) {
    for (let x = from + step * 0.5; x < to - step * 0.3; x += step) {
      ctx.fillRect(Math.round(x), Math.round(y), 2 * dpr, 2 * dpr);
    }
  }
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
  ctx.fillStyle = "rgba(215,228,240,0.32)";
  ctx.beginPath();
  ctx.ellipse(-size * 0.3, -size * 0.55, size * 0.9, size * 0.4, -0.5 - flap, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-size * 0.3, size * 0.55, size * 0.9, size * 0.4, 0.5 + flap, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = look.color;
  ctx.beginPath();
  ctx.ellipse(-size * 0.1, 0, size * 0.95, size * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(size * 0.85, 0, size * 0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
