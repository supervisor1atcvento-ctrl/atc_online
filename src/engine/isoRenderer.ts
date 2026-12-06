import type {
  AdherenceStatus,
  OnlineAvatar,
  StationAssignment,
  UserRole,
} from '../shared/types.ts';
import {
  BasePropType,
  MAP_COLS,
  MAP_ROWS,
  OFFICE_MAP,
  ZONE_META,
} from '../shared/officeMap.ts';
import { gridChebyshevDistance, gridToScreen, TILE_H, TILE_W } from './isoMath.ts';

export interface RenderableAvatar extends OnlineAvatar {
  renderX: number;
  renderY: number;
  isWalking: boolean;
  walkPhase: number;
  bubbleText?: string;
  bubbleExpiresAt?: number;
}

export interface RenderSceneParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  originX: number;
  originY: number;
  zoom: number;
  now: number;
  selfUserId: string;
  avatars: RenderableAvatar[];
  stations: StationAssignment[];
  hoverTile: { x: number; y: number } | null;
  activePath: Array<{ x: number; y: number }>;
  showProximityRing: boolean;
}

const STATUS_DISPLAY: Record<AdherenceStatus, { label: string; color: string }> = {
  WORKING: { label: 'EN ESTACIÓN', color: '#10B981' },
  OUT_OF_STATION: { label: 'FUERA DE LUGAR', color: '#FF5500' },
  MEETING: { label: 'SALA DE JUNTAS', color: '#38BDF8' },
  BREAK: { label: 'COMEDOR', color: '#F59E0B' },
  RESTROOM: { label: 'BAÑO', color: '#38BDF8' },
  SHOWROOM: { label: 'SHOWROOM', color: '#F8FAFC' },
  AFK: { label: 'AFK', color: '#94A3B8' },
};

const ROLE_BADGE: Record<UserRole, { label: string; color: string }> = {
  ASESOR: { label: 'Asesor', color: '#94A3B8' },
  SUPERVISOR: { label: 'Supervisor', color: '#FF5500' },
  ANALISTA: { label: 'Analista', color: '#38BDF8' },
  CAPTURISTA: { label: 'Capturista', color: '#A78BFA' },
  COORDINADOR: { label: 'Coordinador', color: '#FACC15' },
};

function drawIsoDiamond(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  fill: string,
  stroke?: string,
  lineWidth = 1
) {
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx + TILE_W / 2, sy + TILE_H / 2);
  ctx.lineTo(sx, sy + TILE_H);
  ctx.lineTo(sx - TILE_W / 2, sy + TILE_H / 2);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawCastShadow(ctx: CanvasRenderingContext2D, sx: number, sy: number, rx = 18, ry = 9) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.ellipse(sx + 1.5, sy + TILE_H / 2 + 2.5, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  h: number,
  topColor: string,
  leftColor: string,
  rightColor: string,
  scale = 1,
  strokeColor = 'rgba(10,14,20,0.45)'
) {
  const hw = (TILE_W / 2) * scale;
  const hh = (TILE_H / 2) * scale;
  const baseCenterY = sy + TILE_H / 2;
  const topY = baseCenterY - hh - h;

  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(sx, topY);
  ctx.lineTo(sx + hw, topY + hh);
  ctx.lineTo(sx, topY + hh * 2);
  ctx.lineTo(sx - hw, topY + hh);
  ctx.closePath();
  ctx.fillStyle = topColor;
  ctx.fill();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 0.85;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(sx - hw, topY + hh);
  ctx.lineTo(sx, topY + hh * 2);
  ctx.lineTo(sx, topY + hh * 2 + h);
  ctx.lineTo(sx - hw, topY + hh + h);
  ctx.closePath();
  ctx.fillStyle = leftColor;
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(sx, topY + hh * 2);
  ctx.lineTo(sx + hw, topY + hh);
  ctx.lineTo(sx + hw, topY + hh + h);
  ctx.lineTo(sx, topY + hh * 2 + h);
  ctx.closePath();
  ctx.fillStyle = rightColor;
  ctx.fill();
  ctx.stroke();
}

function drawRoundedTopSlab(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  rx: number,
  ry: number,
  thickness: number,
  topColor: string,
  sideColor: string,
  accentColor?: string
) {
  // Cylinder / organic pill slab in isometric projection
  ctx.fillStyle = sideColor;
  ctx.beginPath();
  ctx.ellipse(sx, sy + thickness, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillRect(sx - rx, sy, rx * 2, thickness);

  ctx.fillStyle = topColor;
  ctx.beginPath();
  ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  if (accentColor) {
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}

function drawDetailedDesk(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  variant: 'ASESOR' | 'SUPERVISOR' | 'EXEC' | 'STAFF',
  facing: 'N' | 'S' | 'E' | 'W' = 'N'
) {
  drawCastShadow(ctx, sx, sy, 23, 11);

  const isExec = variant === 'EXEC';
  const isSup = variant === 'SUPERVISOR';
  const isStaff = variant === 'STAFF';
  const topCol = isExec ? '#F8FAFC' : isSup ? '#E2E8F0' : isStaff ? '#E0F2FE' : '#F1F5F9';
  const leftCol = isExec ? '#1E293B' : '#334155';
  const rightCol = isExec ? '#0F172A' : '#1E293B';

  // Tapered legs
  ctx.strokeStyle = '#090B0E';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx - 15, sy + 12);
  ctx.lineTo(sx - 13, sy + 22);
  ctx.moveTo(sx + 15, sy + 12);
  ctx.lineTo(sx + 13, sy + 22);
  ctx.moveTo(sx, sy + 18);
  ctx.lineTo(sx, sy + 27);
  ctx.stroke();

  // Beveled tabletop
  drawIsoBox(ctx, sx, sy - 4, 4, topCol, leftCol, rightCol, 0.9, 'rgba(15,23,42,0.55)');

  // Slim soft-corner acoustic privacy wing
  if (variant === 'ASESOR') {
    const divY = facing === 'N' ? sy - 11 : sy - 6;
    drawIsoBox(ctx, sx, divY, 8, '#FF5500', '#181C24', '#222733', 0.84, 'rgba(10,14,20,0.65)');
  } else {
    const trimCol = isStaff ? '#38BDF8' : '#FF5500';
    drawIsoBox(ctx, sx, sy - 1, 2, trimCol, '#0F172A', '#1E293B', 0.9, 'rgba(0,0,0,0.35)');
  }

  // Dual rounded monitors
  const monY = sy - 13;
  drawIsoBox(ctx, sx - 7, monY, 11, '#1E293B', '#090B0E', '#111827', 0.27);
  drawIsoBox(ctx, sx + 7, monY, 11, '#1E293B', '#090B0E', '#111827', 0.27);

  ctx.fillStyle = isStaff ? '#38BDF8' : '#0EA5E9';
  ctx.beginPath();
  ctx.roundRect(sx - 11, sy - 9, 8, 5, 1);
  ctx.roundRect(sx + 3, sy - 9, 8, 5, 1);
  ctx.fill();

  ctx.fillStyle = isStaff ? '#A78BFA' : '#FF5500';
  ctx.fillRect(sx - 10, sy - 7, 5, 1.5);
  ctx.fillRect(sx + 4, sy - 6, 6, 1.5);

  // Curved desk mat & keyboard
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 6, 7.5, 3.2, -0.22, 0, Math.PI * 2);
  ctx.fill();

  // Vento ceramic cup
  ctx.fillStyle = isStaff ? '#38BDF8' : '#FF5500';
  ctx.beginPath();
  ctx.roundRect(sx + 11, sy + 2, 4, 4, 1);
  ctx.fill();
}

function drawErgonomicChair(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  isExec: boolean,
  stationCode: string | null,
  assignment: StationAssignment | undefined,
  selfUserId: string
) {
  const isMine = assignment?.userId === selfUserId;
  const isAssigned = Boolean(assignment?.userId);

  const strokeCol = isMine
    ? '#FF5500'
    : isAssigned
    ? 'rgba(248, 250, 252, 0.42)'
    : 'rgba(148, 163, 184, 0.22)';
  const fillCol = isMine
    ? 'rgba(255, 85, 0, 0.22)'
    : isAssigned
    ? 'rgba(255, 255, 255, 0.05)'
    : 'rgba(15, 23, 42, 0.22)';

  drawIsoDiamond(ctx, sx, sy, fillCol, strokeCol, isMine ? 1.8 : 1);

  // 5-star caster base
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx - 7, sy + 17);
  ctx.lineTo(sx + 7, sy + 14);
  ctx.moveTo(sx - 5, sy + 13);
  ctx.lineTo(sx + 5, sy + 19);
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.fillRect(sx - 1.5, sy + 9, 3, 6);

  // Organic rounded seat cushion
  drawRoundedTopSlab(
    ctx,
    sx,
    sy + 11,
    9,
    4.8,
    3.5,
    isExec ? '#334155' : '#262B35',
    '#0F172A'
  );

  // Curved backrest with #FF5500 lumbar accent
  ctx.fillStyle = isExec ? '#1E293B' : '#181C24';
  ctx.beginPath();
  ctx.roundRect(sx - 6.5, sy - 3, 9, 13, 4);
  ctx.fill();
  ctx.fillStyle = '#FF5500';
  ctx.beginPath();
  ctx.roundRect(sx - 5, sy + 3, 6, 2.2, 1);
  ctx.fill();

  if (stationCode) {
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = isMine ? '#FF8A4C' : '#CBD5E1';
    ctx.fillText(stationCode, sx, sy + 28);

    if (assignment?.displayName) {
      const shortOwner = assignment.displayName.split(' ')[0].slice(0, 9);
      const tagText = isMine ? `TÚ · ${shortOwner}` : shortOwner;
      ctx.font = '600 8px "Plus Jakarta Sans", sans-serif';
      const tw = ctx.measureText(tagText).width + 8;
      ctx.fillStyle = isMine ? '#FF5500' : 'rgba(15, 23, 42, 0.9)';
      ctx.beginPath();
      ctx.roundRect(sx - tw / 2, sy + 30, tw, 11, 3);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(tagText, sx, sy + 38);
    }
  }
}

function drawMotorcycle(
  ctx: CanvasRenderingContext2D,
  prop: 'MOTO_NITROX' | 'MOTO_ROCKETMAN' | 'MOTO_TORNADO',
  sx: number,
  sy: number,
  now: number
) {
  const accent =
    prop === 'MOTO_NITROX'
      ? '#FF5500'
      : prop === 'MOTO_ROCKETMAN'
      ? '#F8FAFC'
      : '#F59E0B';
  const label =
    prop === 'MOTO_NITROX'
      ? 'NITROX 250'
      : prop === 'MOTO_ROCKETMAN'
      ? 'ROCKETMAN 250'
      : 'TORNADO 250';

  drawCastShadow(ctx, sx, sy, 25, 13);

  // Curved showroom circular turntable plinth
  drawRoundedTopSlab(ctx, sx, sy + 12, 23, 12, 5, '#1C2028', '#090B0E', '#FF5500');

  const pulse = 0.24 + 0.14 * Math.sin(now * 0.004);
  ctx.fillStyle = `rgba(255, 220, 130, ${pulse})`;
  ctx.beginPath();
  ctx.moveTo(sx + 14, sy - 5);
  ctx.lineTo(sx + 28, sy + 2);
  ctx.lineTo(sx + 22, sy + 9);
  ctx.closePath();
  ctx.fill();

  for (const [wx, wy] of [
    [sx - 11, sy + 5],
    [sx + 11, sy - 2],
  ]) {
    ctx.fillStyle = '#090B0E';
    ctx.beginPath();
    ctx.ellipse(wx, wy, 5.5, 7.5, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(wx, wy, 2.5, 3.8, 0.35, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(sx - 13, sy + 3);
  ctx.lineTo(sx - 1, sy + 3);
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.fillRect(sx - 4, sy - 3, 8, 6);

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(sx - 12, sy - 1);
  ctx.lineTo(sx - 4, sy - 6);
  ctx.lineTo(sx + 6, sy - 12);
  ctx.lineTo(sx + 14, sy - 7);
  ctx.lineTo(sx + 6, sy + 1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.moveTo(sx - 10, sy - 3);
  ctx.lineTo(sx - 2, sy - 7);
  ctx.lineTo(sx + 1, sy - 4);
  ctx.lineTo(sx - 7, sy - 1);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx + 8, sy - 10);
  ctx.lineTo(sx + 11, sy - 15);
  ctx.stroke();
  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.arc(sx + 14, sy - 7, 2.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '700 8px "JetBrains Mono", monospace';
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.fillText(label, sx, sy + 27);
}

function drawBaseProp(
  ctx: CanvasRenderingContext2D,
  prop: BasePropType,
  sx: number,
  sy: number,
  stationCode: string | null,
  facing: 'N' | 'S' | 'E' | 'W' | undefined,
  assignment: StationAssignment | undefined,
  selfUserId: string,
  now: number
) {
  switch (prop) {
    case 'LOW_WALL':
      // Organic low beveled architectural divider (less boxy, keeps sightlines open)
      drawIsoBox(ctx, sx, sy, 14, '#E2E8F0', '#1B2029', '#252C38', 0.94, 'rgba(10,14,20,0.65)');
      drawIsoBox(ctx, sx, sy - 13, 2.5, '#FF5500', '#C2410C', '#EA580C', 0.95, 'rgba(0,0,0,0.35)');
      // Soft rounded orange cap post
      ctx.fillStyle = '#FF5500';
      ctx.beginPath();
      ctx.arc(sx, sy + 2, 3, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'GLASS_WALL':
      drawIsoBox(ctx, sx, sy, 5, '#1E222B', '#0D0F12', '#14171D', 0.94);
      drawIsoBox(
        ctx,
        sx,
        sy - 5,
        18,
        'rgba(226, 232, 240, 0.22)',
        'rgba(56, 189, 248, 0.14)',
        'rgba(148, 163, 184, 0.18)',
        0.9,
        'rgba(248, 250, 252, 0.42)'
      );
      drawIsoBox(ctx, sx, sy - 2, 1.5, '#FF5500', '#C2410C', '#EA580C', 0.94);
      break;

    case 'DESK_WING':
      drawCastShadow(ctx, sx, sy, 18, 9);
      drawIsoBox(ctx, sx, sy - 4, 4, '#F1F5F9', '#1E293B', '#0F172A', 0.82);
      drawIsoBox(ctx, sx, sy - 8, 4, '#14171D', '#090B0E', '#111318', 0.34);
      break;

    case 'DESK_PC':
      drawDetailedDesk(ctx, sx, sy, 'ASESOR', facing);
      break;

    case 'DESK_SUP':
      drawDetailedDesk(ctx, sx, sy, 'SUPERVISOR', facing);
      break;

    case 'DESK_EXEC':
      drawDetailedDesk(ctx, sx, sy, 'EXEC', facing);
      break;

    case 'DESK_STAFF':
      drawDetailedDesk(ctx, sx, sy, 'STAFF', facing);
      break;

    case 'CHAIR_OP':
      drawErgonomicChair(ctx, sx, sy, false, stationCode, assignment, selfUserId);
      break;

    case 'CHAIR_EXEC':
      drawErgonomicChair(ctx, sx, sy, true, stationCode, assignment, selfUserId);
      break;

    case 'VISITOR_CHAIR':
      drawCastShadow(ctx, sx, sy, 13, 6.5);
      drawRoundedTopSlab(ctx, sx, sy + 12, 9, 5, 5, '#FF5500', '#9A3412');
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.roundRect(sx - 5, sy + 1, 7, 10, 3);
      ctx.fill();
      break;

    case 'MEETING_TABLE':
      drawCastShadow(ctx, sx, sy, 22, 11);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(sx - 2, sy + 14, 4, 9);
      drawRoundedTopSlab(ctx, sx, sy + 8, 22, 11.5, 4.5, '#F8FAFC', '#334155', '#38BDF8');
      // Conference laptop / microphone puck
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.ellipse(sx, sy + 7, 5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(sx, sy + 7, 1.5, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'MEETING_CHAIR':
      drawCastShadow(ctx, sx, sy, 12, 6);
      drawRoundedTopSlab(ctx, sx, sy + 13, 8, 4.5, 4, '#38BDF8', '#0284C7');
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.roundRect(sx - 5, sy + 3, 7, 9, 3);
      ctx.fill();
      break;

    case 'WHITEBOARD':
      drawCastShadow(ctx, sx, sy, 18, 9);
      drawIsoBox(ctx, sx, sy, 24, '#1E293B', '#090B0E', '#14171D', 0.88);
      // Glowing presentation screen
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.roundRect(sx - 12, sy - 12, 24, 15, 2);
      ctx.fill();
      // Vento orange + cyan bar chart graphics
      ctx.fillStyle = '#FF5500';
      ctx.fillRect(sx - 9, sy - 4, 4, 5);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(sx - 3, sy - 7, 4, 8);
      ctx.fillStyle = '#10B981';
      ctx.fillRect(sx + 3, sy - 9, 4, 10);
      break;

    case 'MOTO_NITROX':
    case 'MOTO_ROCKETMAN':
    case 'MOTO_TORNADO':
      drawMotorcycle(ctx, prop, sx, sy, now);
      break;

    case 'RECEPTION':
      drawCastShadow(ctx, sx, sy, 22, 11);
      drawRoundedTopSlab(ctx, sx, sy + 6, 21, 10.5, 14, '#F8FAFC', '#1E222B', '#FF5500');
      break;

    case 'SOFA':
      drawCastShadow(ctx, sx, sy, 20, 10);
      drawRoundedTopSlab(ctx, sx, sy + 10, 19, 9.5, 7, '#334155', '#0F172A');
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.roundRect(sx - 12, sy - 2, 16, 10, 4);
      ctx.fill();
      ctx.fillStyle = '#FF5500';
      ctx.beginPath();
      ctx.roundRect(sx - 8, sy + 7, 6, 4, 1.5);
      ctx.fill();
      break;

    case 'FRIDGE':
      drawCastShadow(ctx, sx, sy, 17, 8.5);
      drawIsoBox(ctx, sx, sy, 26, '#F1F5F9', '#94A3B8', '#CBD5E1', 0.78);
      ctx.fillStyle = '#FF5500';
      ctx.beginPath();
      ctx.roundRect(sx + 4, sy - 8, 2, 13, 1);
      ctx.fill();
      break;

    case 'COFFEE_BAR':
      drawCastShadow(ctx, sx, sy, 20, 10);
      drawRoundedTopSlab(ctx, sx, sy + 7, 20, 10, 12, '#D97706', '#451A03');
      drawIsoBox(ctx, sx, sy - 11, 10, '#F8FAFC', '#1E293B', '#475569', 0.4);
      ctx.fillStyle = '#FF5500';
      ctx.fillRect(sx - 4, sy - 6, 8, 2);
      break;

    case 'VENDING':
      drawCastShadow(ctx, sx, sy, 17, 8.5);
      drawIsoBox(ctx, sx, sy, 28, '#1E293B', '#090B0E', '#FF5500', 0.8);
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.roundRect(sx - 9, sy - 15, 9, 13, 1.5);
      ctx.fill();
      break;

    case 'DINING_TABLE':
      drawCastShadow(ctx, sx, sy, 18, 9);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(sx - 1.5, sy + 12, 3, 10);
      // Organic circular bistro table
      drawRoundedTopSlab(ctx, sx, sy + 8, 17, 9, 3.5, '#FDE68A', '#92400E', '#F59E0B');
      break;

    case 'STOOL':
      drawRoundedTopSlab(ctx, sx, sy + 13, 7, 3.8, 5, '#FF5500', '#9A3412');
      break;

    case 'TOILET_STALL':
      drawCastShadow(ctx, sx, sy, 17, 8.5);
      drawIsoBox(ctx, sx, sy, 24, '#F8FAFC', '#CBD5E1', '#E2E8F0', 0.84);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(sx + 7, sy - 2, 2, 5);
      break;

    case 'SINK':
      drawCastShadow(ctx, sx, sy, 15, 7.5);
      drawRoundedTopSlab(ctx, sx, sy + 9, 14, 7.5, 9, '#F8FAFC', '#64748B');
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(sx, sy + 8, 4, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'PLANT_LARGE':
      drawCastShadow(ctx, sx, sy, 13, 7);
      drawRoundedTopSlab(ctx, sx, sy + 11, 8, 4.5, 7, '#F8FAFC', '#9A3412');
      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      ctx.arc(sx, sy - 3, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#059669';
      ctx.beginPath();
      ctx.arc(sx - 5, sy - 7, 6.5, 0, Math.PI * 2);
      ctx.arc(sx + 5, sy - 6, 6.5, 0, Math.PI * 2);
      ctx.fill();
      break;
  }
}

function drawAvatar(
  ctx: CanvasRenderingContext2D,
  av: RenderableAvatar,
  sx: number,
  sy: number,
  isSelf: boolean,
  now: number
) {
  const bob = av.isWalking ? Math.abs(Math.sin(av.walkPhase)) * 4.5 : 0;
  const baseY = sy + TILE_H / 2;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(sx, baseY + 2, 13, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isSelf) {
    ctx.strokeStyle = '#FF5500';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(sx, baseY + 2, 16, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (av.isSpeaking) {
    const pulse = 16 + ((now * 0.03) % 10);
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(sx, baseY + 2, pulse, pulse * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const stride = av.isWalking ? Math.sin(av.walkPhase) * 3.5 : 0;
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(sx - 5.5, baseY - 11 - bob + stride * 0.45, 4.5, 11, 2);
  ctx.roundRect(sx + 1, baseY - 11 - bob - stride * 0.45, 4.5, 11, 2);
  ctx.fill();

  const armSwing = av.isWalking ? Math.cos(av.walkPhase) * 2.5 : 0;
  ctx.fillStyle = av.avatar.shirtColor;
  ctx.beginPath();
  ctx.roundRect(sx - 10, baseY - 24 - bob + armSwing * 0.4, 3.2, 11, 1.5);
  ctx.roundRect(sx + 7, baseY - 24 - bob - armSwing * 0.4, 3.2, 11, 1.5);
  ctx.fill();

  ctx.fillStyle = av.avatar.shirtColor;
  ctx.beginPath();
  ctx.roundRect(sx - 7.5, baseY - 26 - bob, 15, 16, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.38)';
  ctx.lineWidth = 1;
  ctx.stroke();

  if (av.role !== 'ASESOR') {
    ctx.fillStyle = ROLE_BADGE[av.role].color;
    ctx.fillRect(sx - 7.5, baseY - 20 - bob, 15, 2.5);
  }

  ctx.fillStyle = av.avatar.skinColor;
  ctx.beginPath();
  ctx.arc(sx, baseY - 34 - bob, 8.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.32)';
  ctx.stroke();

  if (av.avatar.hairStyle === 'cap') {
    ctx.fillStyle = '#FF5500';
    ctx.beginPath();
    ctx.arc(sx, baseY - 36 - bob, 8.6, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#14171D';
    ctx.fillRect(sx - 7, baseY - 37 - bob, 14, 2.5);
  } else if (av.avatar.hairStyle === 'parted') {
    ctx.fillStyle = av.avatar.hairColor;
    ctx.beginPath();
    ctx.arc(sx, baseY - 35.5 - bob, 8.6, Math.PI * 0.85, 0.15);
    ctx.fill();
  } else {
    ctx.fillStyle = av.avatar.hairColor;
    ctx.beginPath();
    ctx.arc(sx, baseY - 36 - bob, 8.4, Math.PI, 0);
    ctx.fill();
  }

  if (av.avatar.hasHeadset) {
    ctx.strokeStyle = '#FF5500';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(sx, baseY - 35 - bob, 9.6, Math.PI * 1.05, -0.05);
    ctx.stroke();
    ctx.fillStyle = '#090B0E';
    ctx.fillRect(sx - 10, baseY - 36 - bob, 3, 5);
    ctx.fillRect(sx + 7, baseY - 36 - bob, 3, 5);
    ctx.strokeStyle = av.isSpeaking ? '#10B981' : '#E2E8F0';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(sx + 8, baseY - 32 - bob);
    ctx.lineTo(sx + 2, baseY - 30 - bob);
    ctx.stroke();
  }

  const showFace = av.facing !== 'N' && av.facing !== 'NE' && av.facing !== 'NW';
  if (showFace) {
    const gazeX =
      av.facing === 'W' || av.facing === 'SW'
        ? -2.5
        : av.facing === 'E' || av.facing === 'SE'
        ? 2.5
        : 0;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(sx + gazeX - 3, baseY - 34 - bob, 1.8, 2.3);
    ctx.fillRect(sx + gazeX + 1, baseY - 34 - bob, 1.8, 2.3);
  }

  const st = STATUS_DISPLAY[av.status];
  const roleMeta = ROLE_BADGE[av.role];
  const labelText = `${av.displayName} · ${roleMeta.label}`;
  const labelY = baseY - 51 - bob;

  ctx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
  const nameWidth = ctx.measureText(labelText).width;
  const tagW = Math.max(nameWidth + 16, 74);

  ctx.fillStyle = 'rgba(13, 15, 18, 0.92)';
  ctx.beginPath();
  ctx.roundRect(sx - tagW / 2, labelY - 16, tagW, 18, 5);
  ctx.fill();
  ctx.strokeStyle = roleMeta.color;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.fillText(labelText, sx, labelY - 3.5);

  ctx.font = '700 8px "JetBrains Mono", monospace';
  ctx.fillStyle = st.color;
  ctx.fillText(st.label + (av.isMicEnabled ? ' · MIC' : ''), sx, labelY + 10);

  if (av.bubbleText && av.bubbleExpiresAt && av.bubbleExpiresAt > now) {
    ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
    const text = av.bubbleText.length > 46 ? av.bubbleText.slice(0, 43) + '...' : av.bubbleText;
    const bw = Math.min(230, ctx.measureText(text).width + 18);
    const bx = sx - bw / 2;
    const by = labelY - 44;

    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 22, 6);
    ctx.fill();
    ctx.strokeStyle = '#FF5500';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(sx - 4, by + 22);
    ctx.lineTo(sx + 4, by + 22);
    ctx.lineTo(sx, by + 27);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0D0F12';
    ctx.textAlign = 'center';
    ctx.fillText(text, sx, by + 15);
  }
}

export function renderIsometricOffice(params: RenderSceneParams) {
  const {
    ctx,
    width,
    height,
    originX,
    originY,
    zoom,
    now,
    selfUserId,
    avatars,
    stations,
    hoverTile,
    activePath,
    showProximityRing,
  } = params;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#0A0C10';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-width / 2, -height / 2);

  const selfAvatar = avatars.find((a) => a.userId === selfUserId);
  const pathSet = new Set(activePath.map((p) => `${p.x},${p.y}`));
  const stationByCode = new Map<string, StationAssignment>();
  for (const s of stations) {
    stationByCode.set(s.stationCode, s);
  }

  // Pass 1: Textured Zoned Floors
  for (let y = 0; y < MAP_ROWS; y++) {
    for (let x = 0; x < MAP_COLS; x++) {
      const tile = OFFICE_MAP[y][x];
      const { sx, sy } = gridToScreen(x, y, originX, originY);
      const zoneMeta = ZONE_META[tile.zone];
      const isAlt = (x + y) % 2 === 0;

      let fill = isAlt ? zoneMeta.floorBase : zoneMeta.floorAlt;
      let tileStroke = 'rgba(255, 255, 255, 0.04)';

      if (tile.zone === 'BANOS') {
        tileStroke = 'rgba(226, 232, 240, 0.14)';
      } else if (tile.zone === 'SALA_JUNTAS') {
        tileStroke = 'rgba(56, 189, 248, 0.16)';
      } else if (tile.zone === 'SHOWROOM' && (x === 16 || x === 19)) {
        tileStroke = 'rgba(255, 85, 0, 0.2)';
      } else if (tile.zone === 'COORDINADOR' && x >= 16 && x <= 20 && y >= 2 && y <= 4) {
        fill = '#241D18';
        tileStroke = 'rgba(255, 85, 0, 0.24)';
      }

      drawIsoDiamond(ctx, sx, sy, fill, tileStroke, 0.85);

      if (
        showProximityRing &&
        selfAvatar &&
        tile.walkable &&
        gridChebyshevDistance(
          x,
          y,
          Math.round(selfAvatar.renderX),
          Math.round(selfAvatar.renderY)
        ) <= 2
      ) {
        drawIsoDiamond(ctx, sx, sy, 'rgba(16, 185, 129, 0.12)', 'rgba(16, 185, 129, 0.38)', 1);
      }

      if (pathSet.has(`${x},${y}`)) {
        drawIsoDiamond(ctx, sx, sy, 'rgba(255, 85, 0, 0.2)', 'rgba(255, 85, 0, 0.72)', 1.2);
      }

      if (hoverTile && hoverTile.x === x && hoverTile.y === y) {
        const hoverColor = tile.walkable
          ? 'rgba(248, 250, 252, 0.16)'
          : 'rgba(255, 85, 0, 0.15)';
        drawIsoDiamond(ctx, sx, sy, hoverColor, 'rgba(255,255,255,0.6)', 1.2);
      }
    }
  }

  // Zone Signage painted cleanly on floor aisles
  const zoneCaptions: Array<{ gx: number; gy: number; label: string; color: string }> = [
    { gx: 6.5, gy: 1.2, label: 'CÉLULA SUPERVISOR 1 · 17 LUGARES', color: '#FF8A4C' },
    { gx: 30.5, gy: 1.2, label: 'CÉLULA SUPERVISOR 2 · 17 LUGARES', color: '#FF8A4C' },
    { gx: 18.5, gy: 1.2, label: 'OFICINA COORDINADOR', color: '#FACC15' },
    { gx: 18.5, gy: 5.7, label: 'ANALISTA & CAPTURISTA ATC', color: '#38BDF8' },
    { gx: 18.5, gy: 8.6, label: 'SALA DE JUNTAS', color: '#7DD3FC' },
    { gx: 18.5, gy: 14.2, label: 'SHOWROOM & ÁREA RECREATIVA VENTO', color: '#F8FAFC' },
    { gx: 12, gy: 18.8, label: 'COMEDOR / BREAK', color: '#FCD34D' },
    { gx: 31, gy: 18.8, label: 'BAÑOS', color: '#7DD3FC' },
  ];
  ctx.font = '700 9px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  for (const zc of zoneCaptions) {
    const { sx, sy } = gridToScreen(zc.gx, zc.gy, originX, originY);
    ctx.fillStyle = zc.color;
    ctx.globalAlpha = 0.88;
    ctx.fillText(zc.label, sx, sy + TILE_H / 2 + 4);
    ctx.globalAlpha = 1;
  }

  // Pass 2: Depth-sorted draw list
  interface DrawOp {
    depth: number;
    draw: () => void;
  }
  const ops: DrawOp[] = [];

  for (let y = 0; y < MAP_ROWS; y++) {
    for (let x = 0; x < MAP_COLS; x++) {
      const tile = OFFICE_MAP[y][x];
      if (!tile.prop) continue;
      const { sx, sy } = gridToScreen(x, y, originX, originY);
      const isChair =
        tile.prop === 'CHAIR_OP' ||
        tile.prop === 'CHAIR_EXEC' ||
        tile.prop === 'STOOL' ||
        tile.prop === 'MEETING_CHAIR';
      const assignment = tile.stationCode ? stationByCode.get(tile.stationCode) : undefined;
      ops.push({
        depth: x + y + (isChair ? -0.18 : 0.12),
        draw: () =>
          drawBaseProp(
            ctx,
            tile.prop!,
            sx,
            sy,
            tile.stationCode,
            tile.propFacing,
            assignment,
            selfUserId,
            now
          ),
      });
    }
  }

  for (const av of avatars) {
    const { sx, sy } = gridToScreen(av.renderX, av.renderY, originX, originY);
    ops.push({
      depth: av.renderX + av.renderY + 0.25,
      draw: () => drawAvatar(ctx, av, sx, sy, av.userId === selfUserId, now),
    });
  }

  ops.sort((a, b) => a.depth - b.depth);
  for (const op of ops) {
    op.draw();
  }

  ctx.restore();
}
