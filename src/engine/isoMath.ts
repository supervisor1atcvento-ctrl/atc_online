export const TILE_W = 64;
export const TILE_H = 32;

export function gridToScreen(
  gx: number,
  gy: number,
  originX: number,
  originY: number
): { sx: number; sy: number } {
  const sx = originX + (gx - gy) * (TILE_W / 2);
  const sy = originY + (gx + gy) * (TILE_H / 2);
  return { sx, sy };
}

export function screenToGrid(
  sx: number,
  sy: number,
  originX: number,
  originY: number
): { gx: number; gy: number } {
  const dx = sx - originX;
  const dy = sy - originY;
  const halfW = TILE_W / 2;
  const halfH = TILE_H / 2;
  const gx = Math.floor((dx / halfW + dy / halfH) / 2);
  const gy = Math.floor((dy / halfH - dx / halfW) / 2);
  return { gx, gy };
}

export function gridChebyshevDistance(
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}
