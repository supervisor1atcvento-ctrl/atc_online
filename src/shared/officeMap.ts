import type { UserRole, ZoneId } from './types.ts';

export const MAP_COLS = 38;
export const MAP_ROWS = 26;

export type BasePropType =
  | 'LOW_WALL'
  | 'GLASS_WALL'
  | 'DESK_WING'
  | 'DESK_PC'
  | 'DESK_SUP'
  | 'DESK_EXEC'
  | 'DESK_STAFF'
  | 'CHAIR_OP'
  | 'CHAIR_EXEC'
  | 'VISITOR_CHAIR'
  | 'MEETING_TABLE'
  | 'MEETING_CHAIR'
  | 'WHITEBOARD'
  | 'MOTO_NITROX'
  | 'MOTO_ROCKETMAN'
  | 'MOTO_TORNADO'
  | 'RECEPTION'
  | 'SOFA'
  | 'COFFEE_BAR'
  | 'FRIDGE'
  | 'DINING_TABLE'
  | 'STOOL'
  | 'TOILET_STALL'
  | 'SINK'
  | 'PLANT_LARGE'
  | 'VENDING';

export interface StationMeta {
  stationCode: string;
  cellGroup: 'CELULA_1' | 'CELULA_2' | 'COORDINADOR' | 'STAFF_ATC';
  seatRole: UserRole;
  chairX: number;
  chairY: number;
  deskX: number;
  deskY: number;
  facing: 'N' | 'S';
}

export interface MapTile {
  x: number;
  y: number;
  zone: ZoneId;
  walkable: boolean;
  prop: BasePropType | null;
  stationCode: string | null;
  propFacing?: 'N' | 'S' | 'E' | 'W';
}

export const ZONE_META: Record<
  ZoneId,
  { label: string; shortLabel: string; floorBase: string; floorAlt: string; accent: string }
> = {
  OPERATIVA: {
    label: 'Zona Operativa',
    shortLabel: 'Operativa',
    floorBase: '#14171D',
    floorAlt: '#181C24',
    accent: '#FF5500',
  },
  COORDINADOR: {
    label: 'Oficina Coordinador',
    shortLabel: 'Coordinación',
    floorBase: '#1D1A17',
    floorAlt: '#24201C',
    accent: '#FF5500',
  },
  SALA_JUNTAS: {
    label: 'Sala de Juntas',
    shortLabel: 'Sala de Juntas',
    floorBase: '#1A1F29',
    floorAlt: '#202633',
    accent: '#38BDF8',
  },
  COMEDOR: {
    label: 'Comedor / Break',
    shortLabel: 'Comedor',
    floorBase: '#27201A',
    floorAlt: '#2E261F',
    accent: '#F59E0B',
  },
  BANOS: {
    label: 'Baños',
    shortLabel: 'Baños',
    floorBase: '#1D252B',
    floorAlt: '#263038',
    accent: '#38BDF8',
  },
  SHOWROOM: {
    label: 'Showroom / Área Vento',
    shortLabel: 'Showroom',
    floorBase: '#0F1115',
    floorAlt: '#14171D',
    accent: '#FF5500',
  },
};

export function getZoneForCoords(x: number, y: number): ZoneId {
  if (y >= 19) {
    return x >= 25 ? 'BANOS' : 'COMEDOR';
  }
  if (x >= 14 && x <= 23) {
    if (y <= 5) return 'COORDINADOR';
    if (y >= 9 && y <= 13) return 'SALA_JUNTAS';
    return 'SHOWROOM'; // includes ANA-01 / CAP-01 hub and showroom promenade
  }
  return 'OPERATIVA';
}

// Exact 37 Workstations:
// - Célula 1 (17): SUP-01 + A1-01..A1-16
// - Célula 2 (17): SUP-02 + A2-01..A2-16
// - Coordinador (1): COORD-01
// - Analista de Datos (1): ANA-01
// - Capturista (1): CAP-01
function buildStationsList(): StationMeta[] {
  const list: StationMeta[] = [];

  // Supervisor 1 (x=1..12, y=1..15)
  list.push({
    stationCode: 'SUP-01',
    cellGroup: 'CELULA_1',
    seatRole: 'SUPERVISOR',
    chairX: 6,
    chairY: 2,
    deskX: 6,
    deskY: 3,
    facing: 'S',
  });

  const c1Cols = [2, 5, 8, 11];
  const rows = [
    { deskY: 5, chairY: 6 },
    { deskY: 8, chairY: 9 },
    { deskY: 11, chairY: 12 },
    { deskY: 14, chairY: 15 },
  ];
  let idx1 = 1;
  for (const r of rows) {
    for (const cx of c1Cols) {
      list.push({
        stationCode: `A1-${String(idx1).padStart(2, '0')}`,
        cellGroup: 'CELULA_1',
        seatRole: 'ASESOR',
        chairX: cx,
        chairY: r.chairY,
        deskX: cx,
        deskY: r.deskY,
        facing: 'N',
      });
      idx1++;
    }
  }

  // Supervisor 2 (x=25..36, y=1..15)
  list.push({
    stationCode: 'SUP-02',
    cellGroup: 'CELULA_2',
    seatRole: 'SUPERVISOR',
    chairX: 30,
    chairY: 2,
    deskX: 30,
    deskY: 3,
    facing: 'S',
  });

  const c2Cols = [26, 29, 32, 35];
  let idx2 = 1;
  for (const r of rows) {
    for (const cx of c2Cols) {
      list.push({
        stationCode: `A2-${String(idx2).padStart(2, '0')}`,
        cellGroup: 'CELULA_2',
        seatRole: 'ASESOR',
        chairX: cx,
        chairY: r.chairY,
        deskX: cx,
        deskY: r.deskY,
        facing: 'N',
      });
      idx2++;
    }
  }

  // Coordinador Office (1 seat)
  list.push({
    stationCode: 'COORD-01',
    cellGroup: 'COORDINADOR',
    seatRole: 'COORDINADOR',
    chairX: 18,
    chairY: 2,
    deskX: 18,
    deskY: 3,
    facing: 'S',
  });

  // Analista de Datos (1 dedicated seat in central staff bay)
  list.push({
    stationCode: 'ANA-01',
    cellGroup: 'STAFF_ATC',
    seatRole: 'ANALISTA',
    chairX: 15,
    chairY: 6,
    deskX: 15,
    deskY: 7,
    facing: 'S',
  });

  // Capturista (1 dedicated seat in central staff bay)
  list.push({
    stationCode: 'CAP-01',
    cellGroup: 'STAFF_ATC',
    seatRole: 'CAPTURISTA',
    chairX: 22,
    chairY: 6,
    deskX: 22,
    deskY: 7,
    facing: 'S',
  });

  return list;
}

export const ALL_STATIONS: StationMeta[] = buildStationsList();

export function buildOfficeMap(): MapTile[][] {
  const grid: MapTile[][] = [];

  for (let y = 0; y < MAP_ROWS; y++) {
    const row: MapTile[] = [];
    for (let x = 0; x < MAP_COLS; x++) {
      const zone = getZoneForCoords(x, y);
      const isOuterWall = x === 0 || y === 0 || x === MAP_COLS - 1 || y === MAP_ROWS - 1;
      row.push({
        x,
        y,
        zone,
        walkable: !isOuterWall,
        prop: isOuterWall ? 'LOW_WALL' : null,
        stationCode: null,
      });
    }
    grid.push(row);
  }

  // Organic low/glass dividers between Célula 1/2 and Central Promenade (wide open corridors!)
  for (let y = 2; y <= 14; y++) {
    if (y === 2 || y === 3 || y === 7 || y === 8 || y === 12 || y === 13) {
      grid[y][13].walkable = false;
      grid[y][13].prop = 'GLASS_WALL';
      grid[y][24].walkable = false;
      grid[y][24].prop = 'GLASS_WALL';
    }
  }

  // Coordinator Office semi-open glass enclosure at y=5 (wide doorway x=17,18,19,20)
  for (let x = 14; x <= 23; x++) {
    if (x < 17 || x > 20) {
      grid[5][x].walkable = false;
      grid[5][x].prop = 'GLASS_WALL';
    }
  }

  // Sala de Juntas semi-enclosed glass corners (x=14..23, y=9..13) with open access paths
  for (const x of [15, 16, 21, 22]) {
    grid[9][x].walkable = false;
    grid[9][x].prop = 'GLASS_WALL';
    grid[13][x].walkable = false;
    grid[13][x].prop = 'GLASS_WALL';
  }
  // Whiteboard at head of Sala de Juntas
  grid[9][18].walkable = false;
  grid[9][18].prop = 'WHITEBOARD';
  grid[9][19].walkable = false;
  grid[9][19].prop = 'WHITEBOARD';

  // Conference table (3 segments) & 6 walkable conference chairs
  for (const tx of [17, 18, 19]) {
    grid[11][tx].walkable = false;
    grid[11][tx].prop = 'MEETING_TABLE';
    grid[10][tx].walkable = true;
    grid[10][tx].prop = 'MEETING_CHAIR';
    grid[12][tx].walkable = true;
    grid[12][tx].prop = 'MEETING_CHAIR';
  }

  // Soft low wall dividing common areas at y=18 with generous wide openings
  for (let x = 1; x <= 36; x++) {
    if (
      !(x >= 5 && x <= 8) &&
      !(x >= 17 && x <= 20) &&
      !(x >= 29 && x <= 32)
    ) {
      grid[18][x].walkable = false;
      grid[18][x].prop = x >= 14 && x <= 23 ? 'GLASS_WALL' : 'LOW_WALL';
    }
  }

  // Divider between Comedor and Baños at x=25, y=19..24 (wide arch y=20..22)
  for (let y = 19; y <= 24; y++) {
    if (y < 20 || y > 22) {
      grid[y][25].walkable = false;
      grid[y][25].prop = 'LOW_WALL';
    }
  }

  // Place all 37 Workstations
  for (const st of ALL_STATIONS) {
    const deskProp: BasePropType =
      st.seatRole === 'COORDINADOR'
        ? 'DESK_EXEC'
        : st.seatRole === 'SUPERVISOR'
        ? 'DESK_SUP'
        : st.seatRole === 'ANALISTA' || st.seatRole === 'CAPTURISTA'
        ? 'DESK_STAFF'
        : 'DESK_PC';

    grid[st.deskY][st.deskX].walkable = false;
    grid[st.deskY][st.deskX].prop = deskProp;
    grid[st.deskY][st.deskX].stationCode = st.stationCode;
    grid[st.deskY][st.deskX].propFacing = st.facing;

    grid[st.chairY][st.chairX].walkable = true;
    grid[st.chairY][st.chairX].prop =
      st.seatRole === 'COORDINADOR' ? 'CHAIR_EXEC' : 'CHAIR_OP';
    grid[st.chairY][st.chairX].stationCode = st.stationCode;
    grid[st.chairY][st.chairX].propFacing = st.facing;

    // Ensure ANA-01 and CAP-01 count as OPERATIVA zone for working adherence even inside the hub
    if (st.stationCode === 'ANA-01' || st.stationCode === 'CAP-01') {
      grid[st.chairY][st.chairX].zone = 'OPERATIVA';
    }
  }

  // L-desk wings for Supervisors & Coordinator
  grid[3][7].walkable = false;
  grid[3][7].prop = 'DESK_WING';
  grid[3][31].walkable = false;
  grid[3][31].prop = 'DESK_WING';
  grid[3][19].walkable = false;
  grid[3][19].prop = 'DESK_WING';

  // Coordinator visitor chairs & plants
  grid[4][16].walkable = false;
  grid[4][16].prop = 'VISITOR_CHAIR';
  grid[4][21].walkable = false;
  grid[4][21].prop = 'VISITOR_CHAIR';
  grid[1][14].walkable = false;
  grid[1][14].prop = 'PLANT_LARGE';
  grid[1][23].walkable = false;
  grid[1][23].prop = 'PLANT_LARGE';

  // Plants softening corners across office
  for (const [px, py] of [
    [1, 1],
    [12, 1],
    [25, 1],
    [36, 1],
    [14, 14],
    [23, 14],
    [1, 17],
    [36, 17],
  ]) {
    grid[py][px].walkable = false;
    grid[py][px].prop = 'PLANT_LARGE';
  }

  // Showroom / Recreational Vento Area (y=14..17, x=14..23)
  grid[15][15].walkable = false;
  grid[15][15].prop = 'MOTO_NITROX';
  grid[15][22].walkable = false;
  grid[15][22].prop = 'MOTO_ROCKETMAN';
  grid[16][18].walkable = false;
  grid[16][18].prop = 'MOTO_TORNADO';

  grid[17][15].walkable = false;
  grid[17][15].prop = 'SOFA';
  grid[17][22].walkable = false;
  grid[17][22].prop = 'SOFA';
  grid[17][20].walkable = false;
  grid[17][20].prop = 'RECEPTION';

  // Comedor / Break Area (x=1..24, y=19..24)
  grid[20][2].walkable = false;
  grid[20][2].prop = 'FRIDGE';
  grid[20][3].walkable = false;
  grid[20][3].prop = 'COFFEE_BAR';
  grid[20][4].walkable = false;
  grid[20][4].prop = 'COFFEE_BAR';
  grid[20][5].walkable = false;
  grid[20][5].prop = 'VENDING';

  const diningSpots = [
    { x: 9, y: 21 },
    { x: 13, y: 21 },
    { x: 18, y: 21 },
    { x: 9, y: 23 },
    { x: 13, y: 23 },
    { x: 18, y: 23 },
  ];
  for (const ds of diningSpots) {
    grid[ds.y][ds.x].walkable = false;
    grid[ds.y][ds.x].prop = 'DINING_TABLE';
    grid[ds.y][ds.x + 1].walkable = true;
    grid[ds.y][ds.x + 1].prop = 'STOOL';
  }

  // Baños (x=26..36, y=19..24)
  for (const sx of [27, 29, 31, 33]) {
    grid[23][sx].walkable = false;
    grid[23][sx].prop = 'TOILET_STALL';
  }
  for (const sy of [20, 21, 22]) {
    grid[sy][35].walkable = false;
    grid[sy][35].prop = 'SINK';
  }

  return grid;
}

export const OFFICE_MAP = buildOfficeMap();

export const SPAWN_POINTS: Array<{ x: number; y: number }> = [
  { x: 17, y: 15 },
  { x: 20, y: 15 },
  { x: 16, y: 16 },
  { x: 21, y: 16 },
  { x: 18, y: 14 },
  { x: 19, y: 14 },
];

export function isTileWalkable(x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= MAP_COLS || y >= MAP_ROWS) return false;
  return OFFICE_MAP[y][x].walkable;
}

export function findPathAStar(
  startX: number,
  startY: number,
  goalX: number,
  goalY: number
): Array<{ x: number; y: number }> {
  if (!isTileWalkable(goalX, goalY)) return [];
  if (startX === goalX && startY === goalY) return [];

  interface Node {
    x: number;
    y: number;
    g: number;
    f: number;
    parent: Node | null;
  }

  const key = (x: number, y: number) => `${x},${y}`;
  const open: Node[] = [
    {
      x: startX,
      y: startY,
      g: 0,
      f: Math.abs(goalX - startX) + Math.abs(goalY - startY),
      parent: null,
    },
  ];
  const closed = new Set<string>();
  const bestG = new Map<string, number>([[key(startX, startY), 0]]);

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (open.length > 0) {
    open.sort((a, b) => a.f - b.f);
    const current = open.shift()!;
    const cKey = key(current.x, current.y);

    if (current.x === goalX && current.y === goalY) {
      const path: Array<{ x: number; y: number }> = [];
      let ptr: Node | null = current;
      while (ptr && !(ptr.x === startX && ptr.y === startY)) {
        path.unshift({ x: ptr.x, y: ptr.y });
        ptr = ptr.parent;
      }
      return path;
    }

    closed.add(cKey);

    for (const [dx, dy] of dirs) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      const nKey = key(nx, ny);
      if (closed.has(nKey)) continue;
      if (!isTileWalkable(nx, ny)) continue;

      const tentativeG = current.g + 1;
      const prevG = bestG.get(nKey);
      if (prevG === undefined || tentativeG < prevG) {
        bestG.set(nKey, tentativeG);
        const h = Math.abs(goalX - nx) + Math.abs(goalY - ny);
        open.push({
          x: nx,
          y: ny,
          g: tentativeG,
          f: tentativeG + h,
          parent: current,
        });
      }
    }
  }

  return [];
}
