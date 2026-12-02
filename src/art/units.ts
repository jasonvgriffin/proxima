/**
 * Original procedural unit sprites. Silhouettes are drawn for a top-down
 * map token: readable at tile size, with faction-color trim.
 * Nothing here is traced from another game or a real vehicle.
 *
 * `unitKindFor` picks the silhouette. A transport that arrives later is
 * recognized by role "transport", chassis "transport", a special named
 * transport, or a unit name that contains "transport".
 */

export const UNIT_KINDS = [
  'colony',
  'terraformer',
  'walker',
  'infantry',
  'rover',
  'naval',
  'transport',
] as const;

export type UnitKind = (typeof UNIT_KINDS)[number];

export const UNIT_KIND_LABELS: Record<UnitKind, string> = {
  colony: 'Colony Pod',
  terraformer: 'Terraformer',
  walker: 'Scout Walker',
  infantry: 'Infantry',
  rover: 'Rover',
  naval: 'Cutter',
  transport: 'Transport',
};

const KIND_SET = new Set<string>(UNIT_KINDS);

export interface UnitSpriteSpec {
  kind?: UnitKind | string;
  role?: string;
  domain?: string;
  chassis?: string | null;
  specials?: readonly string[] | null;
  name?: string;
  color: string;
  deep?: string;
  phase?: number;
  selected?: boolean;
  hp?: number;
  maxHp?: number;
  stack?: number;
  working?: boolean;
}

export function unitKindFor(spec: {
  kind?: string;
  role?: string;
  domain?: string;
  chassis?: string | null;
  specials?: readonly string[] | null;
  name?: string;
}): UnitKind {
  if (spec.kind && KIND_SET.has(spec.kind)) return spec.kind as UnitKind;
  const chassis = (spec.chassis ?? '').toLowerCase();
  const role = (spec.role ?? '').toLowerCase();
  const name = (spec.name ?? '').toLowerCase();
  const specials = (spec.specials ?? []).map((id) => id.toLowerCase());
  const transport =
    chassis === 'transport' ||
    chassis === 'barge' ||
    role === 'transport' ||
    specials.includes('transport') ||
    name.includes('transport');
  if (transport) return 'transport';
  if (chassis === 'colony' || role === 'settler') return 'colony';
  if (chassis === 'former' || role === 'terraformer') return 'terraformer';
  if (chassis === 'walker' || role === 'scout') return 'walker';
  if (chassis === 'rover') return 'rover';
  if (chassis === 'hull' || spec.domain === 'sea' || role === 'naval') return 'naval';
  return 'infantry';
}

interface Ink {
  trim: string;
  deep: string;
  line: string;
  selected: boolean;
}

function inkOf(spec: UnitSpriteSpec): Ink {
  return {
    trim: spec.color,
    deep: spec.deep || '#1b2433',
    line: spec.selected ? '#ffffff' : '#121820',
    selected: !!spec.selected,
  };
}

function stroke(ctx: CanvasRenderingContext2D, ink: Ink, width = 1.7) {
  ctx.strokeStyle = ink.line;
  ctx.lineWidth = ink.selected ? width + 0.7 : width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** Draw a unit centered on x, y. `size` is the sprite height in pixels. */
export function drawUnitSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  spec: UnitSpriteSpec,
): void {
  const kind = unitKindFor(spec);
  const phase = spec.phase ?? 0;
  const ink = inkOf(spec);
  const bob =
    kind === 'colony'
      ? Math.sin(phase * 2.4) * 1.15
      : kind === 'naval' || kind === 'transport'
        ? Math.sin(phase * 1.6) * 0.75
        : kind === 'walker' || kind === 'infantry'
          ? -Math.abs(Math.sin(phase * 4)) * 0.55
          : Math.sin(phase * 1.8) * 0.3;

  ctx.save();
  ctx.translate(x, y + bob);
  if (spec.selected) {
    ctx.beginPath();
    ctx.ellipse(0, size * 0.06, size * 0.58, size * 0.44, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = Math.max(1.5, size * 0.055);
    ctx.stroke();
  }
  ctx.save();
  ctx.scale(size / 32, size / 32);
  ctx.fillStyle = 'rgba(20, 8, 4, 0.55)';
  ctx.beginPath();
  ctx.ellipse(0, 13, kind === 'transport' ? 15 : 11, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (kind === 'colony') drawColony(ctx, ink, phase);
  else if (kind === 'terraformer') drawTerraformer(ctx, ink, phase, !!spec.working);
  else if (kind === 'walker') drawWalker(ctx, ink, phase);
  else if (kind === 'rover') drawRover(ctx, ink, phase);
  else if (kind === 'naval') drawNaval(ctx, ink, phase);
  else if (kind === 'transport') drawTransport(ctx, ink, phase);
  else drawInfantry(ctx, ink, phase);
  drawPennant(ctx, ink);
  ctx.restore();

  if (spec.maxHp != null && spec.maxHp > 0) {
    drawHealth(ctx, size, spec.hp ?? spec.maxHp, spec.maxHp);
  }
  if (spec.stack != null && spec.stack > 1) drawStack(ctx, size, spec.stack);
  ctx.restore();
}

function drawHealth(ctx: CanvasRenderingContext2D, size: number, hp: number, maxHp: number) {
  const ratio = Math.max(0, Math.min(1, hp / maxHp));
  const w = Math.max(14, size * 0.9);
  const h = Math.max(3, size * 0.1);
  const y = size * 0.56;
  ctx.fillStyle = 'rgba(8,10,16,0.9)';
  ctx.fillRect(-w / 2 - 1, y, w + 2, h + 2);
  ctx.fillStyle = ratio > 0.66 ? '#7dce7a' : ratio > 0.33 ? '#e0b15c' : '#e15d4f';
  ctx.fillRect(-w / 2, y + 1, Math.max(0, w * ratio), h);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-w / 2 - 1, y, w + 2, h + 2);
}

function drawStack(ctx: CanvasRenderingContext2D, size: number, count: number) {
  const bx = size * 0.46;
  const by = -size * 0.46;
  const r = Math.max(6.5, size * 0.24);
  ctx.beginPath();
  ctx.fillStyle = '#0c1018';
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#f4f7fb';
  ctx.stroke();
  ctx.fillStyle = '#f4f7fb';
  ctx.font = `700 ${Math.max(9, r * 1.15)}px Outfit, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(count), bx, by + 0.5);
}

/** Small faction diamond, low on the token, so the silhouette stays the signal. */
function drawPennant(ctx: CanvasRenderingContext2D, ink: Ink) {
  ctx.beginPath();
  ctx.moveTo(-13, 9);
  ctx.lineTo(-10, 6);
  ctx.lineTo(-7, 9);
  ctx.lineTo(-10, 12);
  ctx.closePath();
  ctx.fillStyle = ink.trim;
  ctx.fill();
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = '#140c08';
  ctx.stroke();
}

function band(ctx: CanvasRenderingContext2D, ink: Ink, y: number, h: number) {
  ctx.save();
  ctx.clip();
  ctx.fillStyle = ink.trim;
  ctx.fillRect(-16, y, 32, h);
  ctx.fillStyle = ink.deep;
  ctx.fillRect(-16, y + h - 1, 32, 1);
  ctx.restore();
}

function drawColony(ctx: CanvasRenderingContext2D, ink: Ink, phase: number) {
  const glow = 0.55 + Math.sin(phase * 6) * 0.35;
  ctx.fillStyle = `rgba(255, 186, 96, ${glow})`;
  ctx.beginPath();
  ctx.ellipse(0, 11, 5, 2.1, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#9aa6b4';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-5, 4);
  ctx.lineTo(-9, 11);
  ctx.moveTo(0, 6);
  ctx.lineTo(0, 12);
  ctx.moveTo(5, 4);
  ctx.lineTo(9, 11);
  ctx.stroke();
  ctx.strokeStyle = ink.trim;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-12, 11.5);
  ctx.lineTo(-6, 11.5);
  ctx.moveTo(-2.2, 12);
  ctx.lineTo(2.2, 12);
  ctx.moveTo(6, 11.5);
  ctx.lineTo(12, 11.5);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.bezierCurveTo(8, -14, 9, -4, 6.5, 5);
  ctx.bezierCurveTo(4, 9, -4, 9, -6.5, 5);
  ctx.bezierCurveTo(-9, -4, -8, -14, 0, -15);
  ctx.closePath();
  const body = ctx.createLinearGradient(0, -15, 0, 9);
  body.addColorStop(0, '#f7fbff');
  body.addColorStop(0.42, '#d5dee8');
  body.addColorStop(1, '#667484');
  ctx.fillStyle = body;
  ctx.fill();
  stroke(ctx, ink, 1.7);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.bezierCurveTo(8, -14, 9, -4, 6.5, 5);
  ctx.bezierCurveTo(4, 9, -4, 9, -6.5, 5);
  ctx.bezierCurveTo(-9, -4, -8, -14, 0, -15);
  ctx.clip();
  band(ctx, ink, 2.2, 2.8);
  ctx.fillStyle = 'rgba(255, 228, 190, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-2.2, -9, 3.4, 2.4, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#0e3040';
  ctx.beginPath();
  ctx.ellipse(0, -3.2, 3.8, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d7f6ff';
  ctx.beginPath();
  ctx.ellipse(-0.8, -4.4, 1.5, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink.line;
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.ellipse(0, -3.2, 3.8, 4.6, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#3c4654';
  ctx.beginPath();
  ctx.moveTo(5.2, -9);
  ctx.lineTo(9.4, -5);
  ctx.lineTo(5.2, -1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = ink.trim;
  ctx.beginPath();
  ctx.arc(0, -14.2, 1.15, 0, Math.PI * 2);
  ctx.fill();
}

function drawWalker(ctx: CanvasRenderingContext2D, ink: Ink, phase: number) {
  const step = Math.sin(phase * 4);
  leg(ctx, -1, step, ink);
  leg(ctx, 1, -step, ink);

  ctx.fillStyle = '#7d8b9c';
  ctx.beginPath();
  ctx.moveTo(-6.5, -2);
  ctx.lineTo(6.5, -2);
  ctx.lineTo(5.2, 5);
  ctx.lineTo(-5.2, 5);
  ctx.closePath();
  ctx.fill();
  stroke(ctx, ink, 1.5);
  ctx.fillStyle = ink.trim;
  ctx.fillRect(-4, 0.4, 8, 2.2);
  ctx.fillStyle = '#2c3542';
  ctx.fillRect(-5.4, 3.2, 2.2, 1.6);
  ctx.fillRect(3.2, 3.2, 2.2, 1.6);

  ctx.fillStyle = '#e7eef6';
  ctx.beginPath();
  ctx.moveTo(-4.2, -10);
  ctx.lineTo(4.4, -10);
  ctx.lineTo(3.2, -2);
  ctx.lineTo(-3.2, -2);
  ctx.closePath();
  ctx.fill();
  stroke(ctx, ink, 1.45);
  ctx.fillStyle = '#12343e';
  ctx.beginPath();
  ctx.moveTo(-2.4, -8.6);
  ctx.lineTo(2.6, -8.6);
  ctx.lineTo(2.2, -5.2);
  ctx.lineTo(-2, -5.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d7f6ff';
  ctx.fillRect(-1.6, -8, 1.4, 1.6);
  ctx.fillStyle = ink.trim;
  ctx.fillRect(-2.6, -4.6, 5.2, 1.3);

  ctx.strokeStyle = '#d5dde6';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(1.5, -10);
  ctx.lineTo(1.5, -14);
  ctx.lineTo(6, -14);
  ctx.stroke();
  ctx.fillStyle = '#c5ced8';
  ctx.beginPath();
  ctx.ellipse(6, -14, 2.4, 1.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ink.trim;
  ctx.globalAlpha = 0.55 + Math.sin(phase * 5) * 0.4;
  ctx.beginPath();
  ctx.arc(7.6, -14, 0.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.strokeStyle = '#2c3542';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(4.5, -1);
  ctx.lineTo(13, 2);
  ctx.stroke();
  ctx.fillStyle = ink.trim;
  ctx.fillRect(11.2, 1.1, 2.6, 1.6);
}

function leg(ctx: CanvasRenderingContext2D, side: number, step: number, ink: Ink) {
  ctx.strokeStyle = '#5d6a78';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(side * 3, 3);
  ctx.lineTo(side * 3 + step * 4, 8);
  ctx.lineTo(side * 4 + step * 6, 13);
  ctx.stroke();
  ctx.strokeStyle = ink.trim;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(side * 2 + step * 6, 13);
  ctx.lineTo(side * 7 + step * 6, 13);
  ctx.stroke();
}

function drawTerraformer(ctx: CanvasRenderingContext2D, ink: Ink, phase: number, working: boolean) {
  const spin = phase * (working ? 8 : 1.2);
  const tread = (spin * 3) % 3.2;

  ctx.fillStyle = '#1c2430';
  ctx.strokeStyle = '#0c1016';
  ctx.lineWidth = 1.2;
  round(ctx, -15, 3, 9, 8, 2);
  ctx.fill();
  ctx.stroke();
  round(ctx, 2, 3, 9, 8, 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ink.trim;
  for (let i = 0; i < 4; i++) {
    const y = 4 + ((i * 2.1 + tread) % 6.2);
    ctx.fillRect(-13.6, y, 6.2, 1.15);
    ctx.fillRect(3.4, y, 6.2, 1.15);
  }

  ctx.fillStyle = '#8e9bab';
  round(ctx, -11, -5, 20, 10, 2);
  ctx.fill();
  stroke(ctx, ink, 1.5);
  ctx.fillStyle = ink.trim;
  ctx.fillRect(-9, -0.4, 16, 2.3);
  ctx.fillStyle = ink.deep;
  ctx.fillRect(-9, 1.5, 16, 0.7);

  const cab = ctx.createLinearGradient(-2, -14, 8, -4);
  cab.addColorStop(0, '#f4f7fb');
  cab.addColorStop(1, '#9aa6b4');
  ctx.fillStyle = cab;
  round(ctx, -3, -13, 11, 9, 1.6);
  ctx.fill();
  stroke(ctx, ink, 1.35);
  ctx.fillStyle = '#12343e';
  ctx.fillRect(-1.2, -11.2, 3.6, 3.1);
  ctx.fillRect(3, -11.2, 3.4, 3.1);
  ctx.fillStyle = '#c6eef8';
  ctx.fillRect(-0.6, -10.6, 1.5, 1.3);

  ctx.fillStyle = '#d5dde6';
  ctx.beginPath();
  ctx.moveTo(-11, -1);
  ctx.lineTo(-18, -3);
  ctx.lineTo(-18, 7);
  ctx.lineTo(-11, 5);
  ctx.closePath();
  ctx.fill();
  stroke(ctx, ink, 1.3);
  ctx.fillStyle = ink.trim;
  ctx.fillRect(-17.4, 0.2, 1.5, 4.6);
  ctx.strokeStyle = '#5d6a78';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-8, -2);
  ctx.lineTo(-14, 0.4);
  ctx.stroke();

  ctx.strokeStyle = '#4c5866';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(8, -1);
  ctx.lineTo(14, 2);
  ctx.stroke();
  ctx.save();
  ctx.translate(15.5, 2.2);
  ctx.rotate(spin);
  ctx.fillStyle = '#2a3340';
  ctx.beginPath();
  ctx.arc(0, 0, 4.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink.trim;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 4.3, 0, Math.PI * 2);
  ctx.moveTo(-4, 0);
  ctx.lineTo(4, 0);
  ctx.moveTo(0, -4);
  ctx.lineTo(0, 4);
  ctx.stroke();
  ctx.fillStyle = '#d7dee6';
  ctx.beginPath();
  ctx.arc(0, 0, 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#3c4654';
  ctx.fillRect(5.5, -12.5, 1.8, 3.4);
  ctx.fillStyle = '#6a7684';
  ctx.fillRect(5.1, -13.4, 2.6, 1.2);

  if (working) {
    const puff = 3.4 + Math.sin(phase * 8) * 1.1;
    ctx.fillStyle = 'rgba(196, 168, 112, 0.55)';
    ctx.beginPath();
    ctx.ellipse(15, 8.2, puff + 1.4, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(120, 96, 60, 0.35)';
    ctx.beginPath();
    ctx.ellipse(11, 7.4, 2.2, 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawInfantry(ctx: CanvasRenderingContext2D, ink: Ink, phase: number) {
  const step = Math.sin(phase * 4);
  ctx.strokeStyle = '#3c4654';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-1.6, 2);
  ctx.lineTo(-2.4 - step * 2.2, 12);
  ctx.moveTo(1.8, 2);
  ctx.lineTo(2.6 + step * 2.2, 12);
  ctx.stroke();
  ctx.strokeStyle = ink.trim;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-5.2 - step * 2.2, 12);
  ctx.lineTo(-0.4 - step * 2.2, 12);
  ctx.moveTo(0.6 + step * 2.2, 12);
  ctx.lineTo(5.4 + step * 2.2, 12);
  ctx.stroke();

  ctx.fillStyle = '#6d7c8e';
  ctx.beginPath();
  ctx.moveTo(-4.6, -3.2);
  ctx.lineTo(3.6, -4);
  ctx.lineTo(4.6, 3.2);
  ctx.lineTo(-3.8, 3.4);
  ctx.closePath();
  ctx.fill();
  stroke(ctx, ink, 1.4);
  ctx.fillStyle = ink.trim;
  ctx.beginPath();
  ctx.moveTo(-2.2, -1.2);
  ctx.lineTo(2.4, -1.6);
  ctx.lineTo(2.2, 0.4);
  ctx.lineTo(-2, 0.8);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#3c4654';
  round(ctx, -7.2, -2.4, 3.2, 5.2, 0.8);
  ctx.fill();
  ctx.strokeStyle = ink.line;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#e2c8a4';
  ctx.beginPath();
  ctx.arc(0.4, -7.2, 3.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#24303c';
  ctx.beginPath();
  ctx.arc(0.4, -8.2, 3.5, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();
  ctx.fillStyle = '#8fd0de';
  ctx.fillRect(-1.5, -7.4, 3.6, 1.3);
  ctx.fillStyle = ink.trim;
  ctx.fillRect(-2.2, -9.2, 5, 1.2);

  ctx.strokeStyle = '#1b2430';
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  ctx.moveTo(2.4, -1.2);
  ctx.lineTo(13, 1.6);
  ctx.stroke();
  ctx.fillStyle = '#121820';
  ctx.fillRect(11.2, 0.6, 3.1, 1.8);
  ctx.fillStyle = ink.trim;
  ctx.fillRect(11.4, 0.2, 1.2, 1.1);
}

function drawRover(ctx: CanvasRenderingContext2D, ink: Ink, phase: number) {
  wheel(ctx, -8, 6.5, phase, ink);
  wheel(ctx, 7, 6.5, phase, ink);

  ctx.fillStyle = '#9aa6b4';
  round(ctx, -12, -2, 23, 8, 2.2);
  ctx.fill();
  stroke(ctx, ink, 1.55);
  ctx.fillStyle = ink.trim;
  ctx.fillRect(-10, 0.6, 19, 2);
  ctx.fillStyle = '#2c3542';
  ctx.fillRect(4, 1.2, 5, 3.2);

  ctx.strokeStyle = '#c5ced8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-8, -2);
  ctx.lineTo(-8, -8);
  ctx.lineTo(8, -8);
  ctx.lineTo(9, -2);
  ctx.moveTo(-2, -8);
  ctx.lineTo(-2, -2);
  ctx.stroke();

  ctx.fillStyle = '#d7e0ea';
  ctx.beginPath();
  ctx.moveTo(-2, -2);
  ctx.lineTo(7, -2);
  ctx.lineTo(8.4, -7.4);
  ctx.lineTo(-0.4, -7.4);
  ctx.closePath();
  ctx.fill();
  stroke(ctx, ink, 1.3);
  ctx.fillStyle = '#12343e';
  ctx.beginPath();
  ctx.moveTo(-0.4, -3);
  ctx.lineTo(5.6, -3);
  ctx.lineTo(6.6, -6.6);
  ctx.lineTo(0.4, -6.6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d7f6ff';
  ctx.fillRect(0.6, -6, 1.5, 1.4);

  ctx.fillStyle = '#f4f7fb';
  ctx.beginPath();
  ctx.arc(10.2, -0.4, 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ink.trim;
  ctx.beginPath();
  ctx.arc(-11.2, 0.2, 0.9, 0, Math.PI * 2);
  ctx.fill();
}

function wheel(ctx: CanvasRenderingContext2D, x: number, y: number, phase: number, ink: Ink) {
  ctx.beginPath();
  ctx.fillStyle = '#1c2430';
  ctx.arc(x, y, 4.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = ink.line;
  ctx.stroke();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(phase * 5);
  ctx.strokeStyle = ink.trim;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-2.6, 0);
  ctx.lineTo(2.6, 0);
  ctx.moveTo(0, -2.6);
  ctx.lineTo(0, 2.6);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.fillStyle = '#e7edf4';
  ctx.arc(x, y, 1.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawNaval(ctx: CanvasRenderingContext2D, ink: Ink, phase: number) {
  const wake = (phase * 6) % 5;
  ctx.strokeStyle = 'rgba(186, 220, 232, 0.7)';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-6 - i * 3.5 - wake, 5 + i * 1.7);
    ctx.quadraticCurveTo(-12 - i * 2 - wake, 4 + i * 1.7, -16 - i * 2.4 - wake, 6 + i * 1.6);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.moveTo(-14, 4);
  ctx.lineTo(-10, -5);
  ctx.quadraticCurveTo(0, -8, 13, -2);
  ctx.lineTo(16, 1.5);
  ctx.quadraticCurveTo(6, 8, -14, 4);
  ctx.closePath();
  const hull = ctx.createLinearGradient(0, -8, 0, 8);
  hull.addColorStop(0, '#f2f6fb');
  hull.addColorStop(0.48, '#8b9aab');
  hull.addColorStop(1, '#2e3c4c');
  ctx.fillStyle = hull;
  ctx.fill();
  stroke(ctx, ink, 1.55);
  ctx.fillStyle = ink.trim;
  ctx.beginPath();
  ctx.moveTo(-9, 0.6);
  ctx.lineTo(11, -1.4);
  ctx.lineTo(11, 0.8);
  ctx.lineTo(-9, 2.8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#12343e';
  ctx.beginPath();
  ctx.arc(-4, -1.2, 1.05, 0, Math.PI * 2);
  ctx.arc(2, -2.2, 1.05, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#e7eef6';
  round(ctx, -1, -9, 8, 5.2, 1);
  ctx.fill();
  stroke(ctx, ink, 1.25);
  ctx.fillStyle = '#12343e';
  ctx.fillRect(0.4, -7.6, 4.6, 2.1);
  ctx.fillStyle = '#d7f6ff';
  ctx.fillRect(0.8, -7.2, 1.5, 1.1);

  ctx.strokeStyle = '#d5dde6';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(2, -9);
  ctx.lineTo(2, -15);
  ctx.stroke();
  ctx.fillStyle = ink.trim;
  ctx.beginPath();
  ctx.moveTo(2, -15);
  ctx.lineTo(8.2, -13);
  ctx.lineTo(2, -11.6);
  ctx.closePath();
  ctx.fill();
}

function drawTransport(ctx: CanvasRenderingContext2D, ink: Ink, phase: number) {
  const wake = (phase * 4) % 4;
  ctx.strokeStyle = 'rgba(186, 220, 232, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-14 - wake, 7);
  ctx.quadraticCurveTo(-18 - wake, 8, -20 - wake, 9);
  ctx.moveTo(-12 - wake, 9.2);
  ctx.quadraticCurveTo(-16 - wake, 10, -18 - wake, 11);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-16, 7);
  ctx.lineTo(-16, -2);
  ctx.lineTo(10, -4);
  ctx.lineTo(15, 0);
  ctx.lineTo(13, 8);
  ctx.closePath();
  const hull = ctx.createLinearGradient(0, -5, 0, 8);
  hull.addColorStop(0, '#eef3f8');
  hull.addColorStop(0.5, '#7f8e9f');
  hull.addColorStop(1, '#2c3a48');
  ctx.fillStyle = hull;
  ctx.fill();
  stroke(ctx, ink, 1.6);
  ctx.fillStyle = ink.trim;
  ctx.fillRect(-13, 2.2, 22, 2.1);

  ctx.fillStyle = '#10161e';
  round(ctx, -8, -1, 12, 6.2, 1);
  ctx.fill();
  ctx.fillStyle = '#8e9bab';
  round(ctx, -6.2, 0.2, 5.2, 3.2, 0.6);
  ctx.fill();
  ctx.fillStyle = '#12343e';
  ctx.fillRect(-5.2, 0.8, 2.2, 1.4);
  ctx.fillStyle = '#c5ced8';
  ctx.beginPath();
  ctx.arc(-2.2, 1.6, 1.3, 0, Math.PI * 2);
  ctx.arc(0.6, 1.8, 1.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = ink.trim;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(-9, -1);
  ctx.lineTo(-9, -8);
  ctx.lineTo(6, -8);
  ctx.lineTo(6, -1);
  ctx.stroke();
  ctx.strokeStyle = '#d5dde6';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-2, -8);
  ctx.lineTo(-2, -1);
  ctx.moveTo(2, -8);
  ctx.lineTo(2, -1);
  ctx.stroke();

  ctx.strokeStyle = '#5d6a78';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(8, -3);
  ctx.lineTo(8, -11);
  ctx.lineTo(14, -11);
  ctx.stroke();
  ctx.fillStyle = '#6a7684';
  ctx.fillRect(12.2, -12.2, 1.6, 3);
  ctx.fillStyle = ink.deep;
  round(ctx, 9, -6, 5, 5, 0.8);
  ctx.fill();
  stroke(ctx, ink, 1.15);
}

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function unitIconTag(opts: {
  kind?: string;
  role?: string;
  domain?: string;
  chassis?: string | null;
  specials?: readonly string[] | null;
  name?: string;
  color: string;
  deep?: string;
  hp?: number;
  maxHp?: number;
  selected?: boolean;
  stack?: number;
  working?: boolean;
  large?: boolean;
  phase?: number;
}): string {
  const kind = unitKindFor(opts);
  const width = opts.large ? 296 : 104;
  const height = opts.large ? 208 : 80;
  const attrs = [
    `class="${opts.large ? 'unit-icon lg' : 'unit-icon'}"`,
    'data-unit-icon',
    `data-kind="${kind}"`,
    `data-color="${opts.color}"`,
    `data-deep="${opts.deep ?? ''}"`,
    `width="${width}"`,
    `height="${height}"`,
  ];
  if (opts.hp != null) attrs.push(`data-hp="${opts.hp}"`);
  if (opts.maxHp != null) attrs.push(`data-max-hp="${opts.maxHp}"`);
  if (opts.selected) attrs.push('data-selected="1"');
  if (opts.stack != null && opts.stack > 1) attrs.push(`data-stack="${opts.stack}"`);
  if (opts.working) attrs.push('data-working="1"');
  if (opts.phase != null) attrs.push(`data-phase="${opts.phase}"`);
  return `<canvas ${attrs.join(' ')}></canvas>`;
}

/** Paint a canvas that carries data-kind / data-color attributes. */
export function paintUnitIcon(canvas: HTMLCanvasElement): void {
  const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  const cssW = canvas.clientWidth || Number(canvas.getAttribute('width')) || 64;
  const cssH = canvas.clientHeight || Number(canvas.getAttribute('height')) || 48;
  canvas.width = Math.max(1, Math.round(cssW * dpr));
  canvas.height = Math.max(1, Math.round(cssH * dpr));
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  const kind = unitKindFor({
    kind: canvas.dataset.kind,
    role: canvas.dataset.role,
    domain: canvas.dataset.domain,
    chassis: canvas.dataset.chassis,
    name: canvas.dataset.name,
  });
  drawUnitSprite(ctx, cssW / 2, cssH / 2 + cssH * 0.04, Math.min(cssW, cssH) * 0.78, {
    kind,
    color: canvas.dataset.color || '#e4d2a8',
    deep: canvas.dataset.deep,
    phase: canvas.dataset.phase ? Number(canvas.dataset.phase) : 0.9,
    selected: canvas.dataset.selected === '1',
    hp: canvas.dataset.hp ? Number(canvas.dataset.hp) : undefined,
    maxHp: canvas.dataset.maxHp ? Number(canvas.dataset.maxHp) : undefined,
    stack: canvas.dataset.stack ? Number(canvas.dataset.stack) : undefined,
    working: canvas.dataset.working === '1',
  });
}
