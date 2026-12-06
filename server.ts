import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import { Server as SocketIOServer } from 'socket.io';
import type { Socket } from 'socket.io';
import {
  initDatabase,
  findUserByEmail,
  findUserById,
  activateWhitelistedUser,
  rowToPublicUser,
  updateUserProfile,
  updateUserAvatar,
  getHeadcountList,
  getAssignedStationForUser,
  getStationAssignments,
  assignStationToUser,
  getRewards,
  createReward,
  updateReward,
  deleteReward,
  redeemReward,
  getRedemptionsForUser,
  getAllRedemptions,
  updateRedemptionStatus,
  openAdherenceInterval,
  closeAdherenceInterval,
  closeAnyOpenIntervalsForUser,
  saveChatMessage,
  getRecentGlobalMessages,
  getPrivateMessagesForUser,
  getAdherenceReport,
  addVentoCoins,
} from './src/server/db.ts';
import type { SessionPayload } from './src/server/auth.ts';
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './src/server/auth.ts';
import { canViewHeadcount, isAdminRole } from './src/shared/types.ts';
import type {
  AdherenceStatus,
  AvatarConfig,
  ChatMessage,
  FacingDir,
  OnlineAvatar,
  RedemptionStatus,
  RewardCategory,
  YouTubeMusicState,
  YouTubeTrack,
  ZoneId,
} from './src/shared/types.ts';
import { getWhitelistEntry } from './src/shared/whitelist.ts';
import {
  findPathAStar,
  getZoneForCoords,
  MAP_COLS,
  MAP_ROWS,
  OFFICE_MAP,
  SPAWN_POINTS,
} from './src/shared/officeMap.ts';

initDatabase();

const PORT = Number(process.env.PORT) || 3000;
const AFK_THRESHOLD_MS = 120_000;

const app = express();
app.use(express.json({ limit: '256kb' }));

const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: { origin: false },
});

const onlineByUserId = new Map<string, OnlineAvatar>();
const userSocketIds = new Map<string, string>();
const activeAdherenceLogId = new Map<string, number>();

let youtubeState: YouTubeMusicState = {
  status: 'stopped',
  videoId: null,
  title: 'Sin música activa',
  baseTimeSec: 0,
  updatedAt: Date.now(),
  updatedBy: 'Sistema',
  queue: [],
};

function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = url.pathname.replace(/^\//, '').split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      const idx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
      if (idx >= 0 && parts[idx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[idx + 1])) {
        return parts[idx + 1];
      }
    }
    return null;
  } catch {
    return null;
  }
}

function resolveStatusForTile(
  x: number,
  y: number,
  assignedStation: string | null
): {
  zone: ZoneId;
  status: AdherenceStatus;
  stationCode: string | null;
} {
  const tile = OFFICE_MAP[y]?.[x];
  const zone = tile ? tile.zone : getZoneForCoords(x, y);
  const stationCode = tile?.stationCode ?? null;

  let status: AdherenceStatus;
  if (zone === 'COMEDOR') {
    status = 'BREAK';
  } else if (zone === 'BANOS') {
    status = 'RESTROOM';
  } else if (zone === 'SALA_JUNTAS') {
    status = 'MEETING';
  } else if (zone === 'SHOWROOM') {
    status = 'SHOWROOM';
  } else {
    if (assignedStation && stationCode === assignedStation) {
      status = 'WORKING';
    } else {
      status = 'OUT_OF_STATION';
    }
  }

  return { zone, status, stationCode };
}

function transitionAdherence(userId: string, zone: ZoneId, status: AdherenceStatus) {
  const prevId = activeAdherenceLogId.get(userId);
  if (prevId) {
    closeAdherenceInterval(prevId);
  } else {
    closeAnyOpenIntervalsForUser(userId);
  }
  const newId = openAdherenceInterval(userId, zone, status);
  activeAdherenceLogId.set(userId, newId);
}

function isWithinProximity(a: OnlineAvatar, b: OnlineAvatar): boolean {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 2;
}

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesión inválida o expirada' });
    return;
  }
  req.session = payload;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.session || !isAdminRole(req.session.role)) {
    res.status(403).json({ error: 'Acceso restringido a Supervisores y Coordinador' });
    return;
  }
  next();
}

function requireHeadcountAccess(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.session || !canViewHeadcount(req.session.role)) {
    res.status(403).json({ error: 'Acceso restringido a Supervisores, Coordinador o Analista' });
    return;
  }
  next();
}

// ---------- AUTH (STRICT 37-EMAIL WHITELIST) ----------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, onlineUsers: onlineByUserId.size });
});

app.post('/api/auth/register', (req, res) => {
  const { email, fullName, password, avatar } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Correo y contraseña requeridos' });
    return;
  }

  const cleanEmail = email.trim().toLowerCase();
  const wl = getWhitelistEntry(cleanEmail);
  if (!wl) {
    res.status(403).json({
      error: 'Correo no autorizado. Solo personal de ATC Vento en la lista blanca puede ingresar.',
    });
    return;
  }

  if (password.length < 4) {
    res.status(400).json({ error: 'La contraseña debe tener al menos 4 caracteres' });
    return;
  }

  const existing = findUserByEmail(cleanEmail);
  if (existing && existing.is_activated && existing.password_hash) {
    res.status(409).json({
      error: 'Esta cuenta ya fue activada. Usa la pestaña "Ingresar" o Google.',
    });
    return;
  }

  const cleanFull = typeof fullName === 'string' && fullName.trim().length >= 2
    ? fullName.trim().slice(0, 64)
    : wl.defaultDisplayName;
  const shortDisplay = cleanFull.split(/\s+/).slice(0, 2).join(' ') || cleanFull;

  const safeAvatar: AvatarConfig = {
    skinColor: typeof avatar?.skinColor === 'string' ? avatar.skinColor : '#E5B89B',
    shirtColor: typeof avatar?.shirtColor === 'string' ? avatar.shirtColor : '#FF5500',
    hairColor: typeof avatar?.hairColor === 'string' ? avatar.hairColor : '#0F172A',
    hairStyle:
      avatar?.hairStyle === 'parted' || avatar?.hairStyle === 'cap' ? avatar.hairStyle : 'short',
    hasHeadset: avatar?.hasHeadset !== false,
  };

  const activatedRow = activateWhitelistedUser({
    email: cleanEmail,
    passwordHash: hashPassword(password),
    displayName: shortDisplay,
    fullName: cleanFull,
    avatar: safeAvatar,
  });

  const user = rowToPublicUser(activatedRow);
  const token = signSessionToken({
    userId: user.id,
    email: user.email,
    role: user.role,
  });

  res.status(201).json({ token, user });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Correo y contraseña requeridos' });
    return;
  }

  const cleanEmail = email.trim().toLowerCase();
  const wl = getWhitelistEntry(cleanEmail);
  if (!wl) {
    res.status(403).json({
      error: 'Correo no autorizado. Solo personal de ATC Vento en la lista blanca puede ingresar.',
    });
    return;
  }

  const row = findUserByEmail(cleanEmail);
  if (!row || !row.is_activated || !row.password_hash) {
    res.status(400).json({
      error: 'Cuenta pendiente de activar. Ve a "Activar Cuenta" para crear tu contraseña o entra con Google.',
    });
    return;
  }

  if (!verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Contraseña incorrecta' });
    return;
  }

  const user = rowToPublicUser(row);
  const token = signSessionToken({
    userId: user.id,
    email: user.email,
    role: user.role,
  });
  res.json({ token, user });
});

app.post('/api/auth/google', async (req, res) => {
  const { accessToken } = req.body ?? {};
  if (typeof accessToken !== 'string' || !accessToken.trim()) {
    res.status(400).json({ error: 'Token de Google requerido' });
    return;
  }

  try {
    const gRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!gRes.ok) {
      res.status(401).json({ error: 'No se pudo verificar la sesión de Google' });
      return;
    }
    const profile = (await gRes.json()) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (!profile.email || !profile.email_verified) {
      res.status(401).json({ error: 'El correo de Google no está verificado' });
      return;
    }

    const cleanEmail = profile.email.trim().toLowerCase();
    const wl = getWhitelistEntry(cleanEmail);
    if (!wl) {
      res.status(403).json({
        error: `El correo ${cleanEmail} no está autorizado en la lista blanca de Vento ATC.`,
      });
      return;
    }

    const existing = findUserByEmail(cleanEmail)!;
    const row = existing.is_activated
      ? existing
      : activateWhitelistedUser({
          email: cleanEmail,
          displayName: profile.name?.split(/\s+/).slice(0, 2).join(' ') || wl.defaultDisplayName,
          fullName: profile.name || wl.defaultDisplayName,
        });

    const user = rowToPublicUser(row);
    const token = signSessionToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });
    res.json({ token, user });
  } catch {
    res.status(502).json({ error: 'Error al validar credenciales con Google' });
  }
});

// ---------- PROFILE & HEADCOUNT ATC ----------

app.get('/api/me', requireAuth, (req: AuthedRequest, res) => {
  const row = findUserById(req.session!.userId);
  if (!row) {
    res.status(404).json({ error: 'Usuario no encontrado' });
    return;
  }
  res.json({ user: rowToPublicUser(row) });
});

app.put('/api/me/profile', requireAuth, (req: AuthedRequest, res) => {
  const { fullName, birthday, phone } = req.body ?? {};
  if (typeof fullName !== 'string' || fullName.trim().length < 2) {
    res.status(400).json({ error: 'El nombre completo debe tener al menos 2 caracteres' });
    return;
  }

  const updated = updateUserProfile(req.session!.userId, {
    fullName,
    birthday: typeof birthday === 'string' ? birthday : '',
    phone: typeof phone === 'string' ? phone : '',
  });
  if (!updated) {
    res.status(404).json({ error: 'Usuario no encontrado' });
    return;
  }

  const online = onlineByUserId.get(updated.id);
  if (online) {
    online.displayName = updated.displayName;
    io.emit('avatar:profile-updated', {
      userId: updated.id,
      displayName: updated.displayName,
    });
  }
  io.emit('stations:updated', getStationAssignments());

  res.json({ user: updated });
});

app.get('/api/headcount', requireAuth, requireHeadcountAccess, (_req, res) => {
  res.json({ headcount: getHeadcountList() });
});

app.get('/api/headcount/export', requireAuth, requireHeadcountAccess, (_req, res) => {
  const rows = getHeadcountList();
  const escapeCsv = (val: string | number) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const header = [
    'Correo',
    'Nombre Completo',
    'Rol',
    'Estación Asignada',
    'Fecha de Cumpleaños',
    'Teléfono',
    'VentoCoins',
    'Cuenta Activada',
  ].join(',');

  const lines = rows.map((r) =>
    [
      escapeCsv(r.email),
      escapeCsv(r.fullName),
      escapeCsv(r.role),
      escapeCsv(r.assignedStation ?? 'SIN ASIGNAR'),
      escapeCsv(r.birthday || 'No registrado'),
      escapeCsv(r.phone || 'No registrado'),
      escapeCsv(r.ventoCoins),
      escapeCsv(r.isActivated ? 'Sí' : 'Pendiente'),
    ].join(',')
  );

  const dateTag = new Date().toISOString().slice(0, 10);
  const csv = '\uFEFF' + [header, ...lines].join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="headcount_atc_vento_${dateTag}.csv"`);
  res.send(csv);
});

// ---------- STATIONS & ADHERENCE ----------

app.get('/api/stations', requireAuth, (_req, res) => {
  res.json({ stations: getStationAssignments() });
});

app.post('/api/admin/stations/assign', requireAuth, requireAdmin, (req, res) => {
  const { stationCode, userId } = req.body ?? {};
  if (typeof stationCode !== 'string' || !stationCode.trim()) {
    res.status(400).json({ error: 'stationCode requerido' });
    return;
  }

  const targetUserId = typeof userId === 'string' && userId.trim() ? userId.trim() : null;
  const result = assignStationToUser(stationCode.trim(), targetUserId);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }

  const stations = getStationAssignments();
  io.emit('stations:updated', stations);

  for (const av of onlineByUserId.values()) {
    const newAssigned = getAssignedStationForUser(av.userId);
    if (newAssigned !== av.assignedStation) {
      av.assignedStation = newAssigned;
      if (av.status !== 'AFK') {
        const resolved = resolveStatusForTile(av.x, av.y, newAssigned);
        if (resolved.status !== av.status || resolved.zone !== av.zone) {
          av.zone = resolved.zone;
          av.status = resolved.status;
          av.stationCode = resolved.stationCode;
          transitionAdherence(av.userId, av.zone, av.status);
        }
      }
      io.emit('avatar:status', {
        userId: av.userId,
        zone: av.zone,
        status: av.status,
        stationCode: av.stationCode,
        assignedStation: av.assignedStation,
      });
    }
  }

  res.json({ ok: true, stations });
});

app.get('/api/admin/adherence', requireAuth, requireAdmin, (_req, res) => {
  const onlineLookup = new Map<string, { zone: ZoneId; status: AdherenceStatus }>();
  for (const [uid, av] of onlineByUserId.entries()) {
    onlineLookup.set(uid, { zone: av.zone, status: av.status });
  }
  res.json({ rows: getAdherenceReport(onlineLookup), stations: getStationAssignments() });
});

app.get('/api/admin/adherence/export', requireAuth, requireAdmin, (_req, res) => {
  const onlineLookup = new Map<string, { zone: ZoneId; status: AdherenceStatus }>();
  for (const [uid, av] of onlineByUserId.entries()) {
    onlineLookup.set(uid, { zone: av.zone, status: av.status });
  }
  const rows = getAdherenceReport(onlineLookup);

  const fmt = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const escapeCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;

  const header = [
    'Correo',
    'Nombre',
    'Rol',
    'Estación Asignada',
    'Estado Actual',
    'Zona Actual',
    'Trabajando en Estación (HH:MM:SS)',
    'Fuera de Lugar / Pasillo (HH:MM:SS)',
    'Sala de Juntas (HH:MM:SS)',
    'Comedor (HH:MM:SS)',
    'Baño (HH:MM:SS)',
    'Showroom (HH:MM:SS)',
    'AFK (HH:MM:SS)',
    'Adherencia %',
    'VentoCoins',
  ].join(',');

  const lines = rows.map((r) => {
    const total =
      r.workingSec +
      r.outOfStationSec +
      r.meetingSec +
      r.breakSec +
      r.restroomSec +
      r.showroomSec +
      r.afkSec;
    const adherencePct = total > 0 ? Math.round(((r.workingSec + r.meetingSec) / total) * 100) : 0;
    return [
      escapeCsv(r.email),
      escapeCsv(r.displayName),
      escapeCsv(r.role),
      escapeCsv(r.assignedStation ?? 'SIN ASIGNAR'),
      escapeCsv(r.currentStatus),
      escapeCsv(r.currentZone),
      escapeCsv(fmt(r.workingSec)),
      escapeCsv(fmt(r.outOfStationSec)),
      escapeCsv(fmt(r.meetingSec)),
      escapeCsv(fmt(r.breakSec)),
      escapeCsv(fmt(r.restroomSec)),
      escapeCsv(fmt(r.showroomSec)),
      escapeCsv(fmt(r.afkSec)),
      escapeCsv(`${adherencePct}%`),
      escapeCsv(r.ventoCoins),
    ].join(',');
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  const csvContent = '\uFEFF' + [header, ...lines].join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="adherencia_vento_${dateTag}.csv"`);
  res.send(csvContent);
});

app.post('/api/admin/coins', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const { userId, amount } = req.body ?? {};
  const delta = Number(amount);
  if (typeof userId !== 'string' || !Number.isFinite(delta) || Math.abs(delta) > 10000) {
    res.status(400).json({ error: 'Parámetros de VentoCoins inválidos' });
    return;
  }
  const target = findUserById(userId);
  if (!target) {
    res.status(404).json({ error: 'Integrante no encontrado' });
    return;
  }
  const newBalance = addVentoCoins(userId, Math.trunc(delta));
  const online = onlineByUserId.get(userId);
  if (online) {
    online.ventoCoins = newBalance;
    io.emit('avatar:coins', { userId, ventoCoins: newBalance });
  }
  res.json({ ok: true, userId, ventoCoins: newBalance });
});

// ---------- CANJES DE BENEFICIOS / RECOMPENSAS ----------

app.get('/api/rewards', requireAuth, (req: AuthedRequest, res) => {
  const showAll = req.query.all === '1' && isAdminRole(req.session!.role);
  res.json({ rewards: getRewards(showAll) });
});

app.post('/api/admin/rewards', requireAuth, requireAdmin, (req, res) => {
  const { name, description, category, cost } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Nombre del beneficio requerido' });
    return;
  }
  const validCat: RewardCategory =
    category === 'PERMISO' || category === 'MUSICA' || category === 'ESPECIAL'
      ? category
      : 'BENEFICIO';
  const reward = createReward({
    name,
    description: typeof description === 'string' ? description : '',
    category: validCat,
    cost: Number(cost) || 50,
  });
  io.emit('rewards:updated');
  res.status(201).json({ reward });
});

app.put('/api/admin/rewards/:id', requireAuth, requireAdmin, (req, res) => {
  const { name, description, category, cost, isActive } = req.body ?? {};
  const ok = updateReward(req.params.id, {
    name: typeof name === 'string' ? name : undefined,
    description: typeof description === 'string' ? description : undefined,
    category:
      category === 'PERMISO' ||
      category === 'MUSICA' ||
      category === 'BENEFICIO' ||
      category === 'ESPECIAL'
        ? category
        : undefined,
    cost: cost !== undefined ? Number(cost) : undefined,
    isActive: typeof isActive === 'boolean' ? isActive : undefined,
  });
  if (!ok) {
    res.status(404).json({ error: 'Beneficio no encontrado' });
    return;
  }
  io.emit('rewards:updated');
  res.json({ ok: true });
});

app.delete('/api/admin/rewards/:id', requireAuth, requireAdmin, (req, res) => {
  const ok = deleteReward(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Beneficio no encontrado' });
    return;
  }
  io.emit('rewards:updated');
  res.json({ ok: true });
});

app.get('/api/redemptions/mine', requireAuth, (req: AuthedRequest, res) => {
  res.json({ redemptions: getRedemptionsForUser(req.session!.userId) });
});

app.post('/api/redemptions', requireAuth, (req: AuthedRequest, res) => {
  const { rewardId, note } = req.body ?? {};
  if (typeof rewardId !== 'string' || !rewardId.trim()) {
    res.status(400).json({ error: 'rewardId requerido' });
    return;
  }
  const result = redeemReward(
    req.session!.userId,
    rewardId.trim(),
    typeof note === 'string' ? note : ''
  );
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }

  const online = onlineByUserId.get(req.session!.userId);
  if (online) {
    online.ventoCoins = result.newBalance;
    io.emit('avatar:coins', { userId: online.userId, ventoCoins: result.newBalance });
  }

  io.emit('redemptions:updated', { newRedemption: result.redemption });
  res.status(201).json({
    newBalance: result.newBalance,
    redemption: result.redemption,
  });
});

app.get('/api/admin/redemptions', requireAuth, requireAdmin, (_req, res) => {
  res.json({ redemptions: getAllRedemptions() });
});

app.put('/api/admin/redemptions/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const { status, adminNote } = req.body ?? {};
  const validStatus: RedemptionStatus | null =
    status === 'APPROVED' || status === 'COMPLETED' || status === 'REJECTED' || status === 'PENDING'
      ? status
      : null;
  if (!validStatus) {
    res.status(400).json({ error: 'Estado de solicitud inválido' });
    return;
  }

  const result = updateRedemptionStatus(
    req.params.id,
    validStatus,
    req.session!.email,
    typeof adminNote === 'string' ? adminNote : ''
  );
  if (!result.ok) {
    res.status(404).json({ error: result.error });
    return;
  }

  if (result.refundedBalance !== undefined) {
    const online = onlineByUserId.get(result.redemption.userId);
    if (online) {
      online.ventoCoins = result.refundedBalance;
      io.emit('avatar:coins', {
        userId: online.userId,
        ventoCoins: result.refundedBalance,
      });
    }
  }

  io.emit('redemptions:updated', { updatedRedemption: result.redemption });
  res.json({ redemption: result.redemption });
});

// ---------- SOCKET.IO REAL-TIME ENGINE ----------

io.use((socket, next) => {
  const token = socket.handshake.auth?.token as string | undefined;
  const session = verifySessionToken(token);
  if (!session) {
    next(new Error('No autorizado'));
    return;
  }
  (socket.data as { session: SessionPayload }).session = session;
  next();
});

function computeFacingFromDelta(dx: number, dy: number, fallback: FacingDir): FacingDir {
  if (dx === 0 && dy === 0) return fallback;
  if (dx > 0 && dy === 0) return 'SE';
  if (dx < 0 && dy === 0) return 'NW';
  if (dx === 0 && dy > 0) return 'SW';
  if (dx === 0 && dy < 0) return 'NE';
  if (dx > 0 && dy > 0) return 'S';
  if (dx < 0 && dy < 0) return 'N';
  if (dx > 0 && dy < 0) return 'E';
  return 'W';
}

io.on('connection', (socket: Socket) => {
  const session = (socket.data as { session: SessionPayload }).session;
  const dbUser = findUserById(session.userId);
  if (!dbUser) {
    socket.disconnect(true);
    return;
  }

  const oldSocketId = userSocketIds.get(session.userId);
  if (oldSocketId && oldSocketId !== socket.id) {
    const oldSock = io.sockets.sockets.get(oldSocketId);
    if (oldSock) oldSock.disconnect(true);
  }
  userSocketIds.set(session.userId, socket.id);

  const publicUser = rowToPublicUser(dbUser);
  const stations = getStationAssignments();
  const ownStation = stations.find((s) => s.stationCode === publicUser.assignedStation);
  const spawn = ownStation
    ? { x: ownStation.x, y: ownStation.y }
    : SPAWN_POINTS[onlineByUserId.size % SPAWN_POINTS.length];

  const initialZoneState = resolveStatusForTile(spawn.x, spawn.y, publicUser.assignedStation);

  const avatar: OnlineAvatar = {
    userId: publicUser.id,
    socketId: socket.id,
    email: publicUser.email,
    displayName: publicUser.displayName,
    role: publicUser.role,
    avatar: publicUser.avatar,
    x: spawn.x,
    y: spawn.y,
    targetX: spawn.x,
    targetY: spawn.y,
    facing: 'S',
    zone: initialZoneState.zone,
    status: initialZoneState.status,
    stationCode: initialZoneState.stationCode,
    assignedStation: publicUser.assignedStation,
    ventoCoins: publicUser.ventoCoins,
    isMicEnabled: false,
    isSpeaking: false,
    lastActivityAt: Date.now(),
  };

  onlineByUserId.set(avatar.userId, avatar);
  transitionAdherence(avatar.userId, avatar.zone, avatar.status);

  socket.emit('office:init', {
    selfUserId: avatar.userId,
    avatars: Array.from(onlineByUserId.values()),
    stations,
    globalMessages: getRecentGlobalMessages(50),
    privateMessages: getPrivateMessagesForUser(avatar.userId, 50),
    youtubeState,
  });

  socket.broadcast.emit('avatar:joined', avatar);

  socket.on('avatar:move', (payload: { targetX: number; targetY: number; facing?: FacingDir }) => {
    const current = onlineByUserId.get(session.userId);
    if (!current) return;
    const tx = Math.trunc(Number(payload?.targetX));
    const ty = Math.trunc(Number(payload?.targetY));
    if (tx < 0 || ty < 0 || tx >= MAP_COLS || ty >= MAP_ROWS) return;

    const path = findPathAStar(current.x, current.y, tx, ty);
    if (path.length === 0) return;

    const dest = path[path.length - 1];
    const prevStep = path.length >= 2 ? path[path.length - 2] : { x: current.x, y: current.y };
    const facing =
      payload.facing ||
      computeFacingFromDelta(dest.x - prevStep.x, dest.y - prevStep.y, current.facing);

    const prevStatus = current.status;
    const prevZone = current.zone;
    const assigned = getAssignedStationForUser(current.userId);
    current.assignedStation = assigned;
    const nextMeta = resolveStatusForTile(dest.x, dest.y, assigned);

    current.x = dest.x;
    current.y = dest.y;
    current.targetX = dest.x;
    current.targetY = dest.y;
    current.facing = facing;
    current.zone = nextMeta.zone;
    current.status = nextMeta.status;
    current.stationCode = nextMeta.stationCode;
    current.lastActivityAt = Date.now();

    if (prevStatus !== current.status || prevZone !== current.zone) {
      transitionAdherence(current.userId, current.zone, current.status);
    }

    io.emit('avatar:moved', {
      userId: current.userId,
      path,
      x: current.x,
      y: current.y,
      facing: current.facing,
      zone: current.zone,
      status: current.status,
      stationCode: current.stationCode,
      assignedStation: current.assignedStation,
    });
  });

  socket.on('avatar:activity', () => {
    const current = onlineByUserId.get(session.userId);
    if (!current) return;
    current.lastActivityAt = Date.now();
    if (current.status === 'AFK') {
      const nextMeta = resolveStatusForTile(current.x, current.y, current.assignedStation);
      current.zone = nextMeta.zone;
      current.status = nextMeta.status;
      current.stationCode = nextMeta.stationCode;
      transitionAdherence(current.userId, current.zone, current.status);
      io.emit('avatar:status', {
        userId: current.userId,
        zone: current.zone,
        status: current.status,
        stationCode: current.stationCode,
        assignedStation: current.assignedStation,
      });
    }
  });

  socket.on('avatar:update-appearance', (newAvatar: AvatarConfig) => {
    const current = onlineByUserId.get(session.userId);
    if (!current || !newAvatar) return;
    const sanitized: AvatarConfig = {
      skinColor: String(newAvatar.skinColor || current.avatar.skinColor).slice(0, 16),
      shirtColor: String(newAvatar.shirtColor || current.avatar.shirtColor).slice(0, 16),
      hairColor: String(newAvatar.hairColor || current.avatar.hairColor).slice(0, 16),
      hairStyle:
        newAvatar.hairStyle === 'parted' || newAvatar.hairStyle === 'cap'
          ? newAvatar.hairStyle
          : 'short',
      hasHeadset: Boolean(newAvatar.hasHeadset),
    };
    current.avatar = sanitized;
    updateUserAvatar(current.userId, sanitized);
    io.emit('avatar:appearance', { userId: current.userId, avatar: sanitized });
  });

  // Global & Private 1-to-1 Chat
  socket.on(
    'chat:send',
    (payload: { content: string; type: 'global' | 'private'; recipientId?: string }) => {
      const current = onlineByUserId.get(session.userId);
      if (!current) return;
      const content = typeof payload?.content === 'string' ? payload.content.trim().slice(0, 320) : '';
      if (!content) return;

      current.lastActivityAt = Date.now();
      if (current.status === 'AFK') {
        const nextMeta = resolveStatusForTile(current.x, current.y, current.assignedStation);
        current.status = nextMeta.status;
        transitionAdherence(current.userId, current.zone, current.status);
        io.emit('avatar:status', {
          userId: current.userId,
          zone: current.zone,
          status: current.status,
          stationCode: current.stationCode,
          assignedStation: current.assignedStation,
        });
      }

      if (payload.type === 'private' && payload.recipientId) {
        const recipientRow = findUserById(payload.recipientId);
        if (!recipientRow) return;
        const msg: ChatMessage = {
          id: crypto.randomUUID(),
          senderId: current.userId,
          senderName: current.displayName,
          recipientId: recipientRow.id,
          recipientName: recipientRow.display_name,
          content,
          type: 'private',
          createdAt: new Date().toISOString(),
        };
        saveChatMessage(msg);
        socket.emit('chat:message', msg);
        const targetSocketId = userSocketIds.get(recipientRow.id);
        if (targetSocketId && targetSocketId !== socket.id) {
          io.to(targetSocketId).emit('chat:message', msg);
        }
        return;
      }

      const msg: ChatMessage = {
        id: crypto.randomUUID(),
        senderId: current.userId,
        senderName: current.displayName,
        recipientId: null,
        recipientName: null,
        content,
        type: 'global',
        createdAt: new Date().toISOString(),
      };
      saveChatMessage(msg);
      io.emit('chat:message', msg);
    }
  );

  // WebRTC Proximity Voice Signaling (<= 2 tiles)
  socket.on('webrtc:mic-state', (payload: { isMicEnabled: boolean }) => {
    const current = onlineByUserId.get(session.userId);
    if (!current) return;
    current.isMicEnabled = Boolean(payload?.isMicEnabled);
    current.lastActivityAt = Date.now();
    io.emit('avatar:mic-state', {
      userId: current.userId,
      isMicEnabled: current.isMicEnabled,
    });
  });

  socket.on('webrtc:speaking', (payload: { isSpeaking: boolean }) => {
    const current = onlineByUserId.get(session.userId);
    if (!current) return;
    current.isSpeaking = Boolean(payload?.isSpeaking);
    socket.broadcast.emit('avatar:speaking', {
      userId: current.userId,
      isSpeaking: current.isSpeaking,
    });
  });

  socket.on('webrtc:offer', (payload: { targetUserId: string; sdp: unknown }) => {
    const sender = onlineByUserId.get(session.userId);
    const target = onlineByUserId.get(payload?.targetUserId);
    if (!sender || !target || !isWithinProximity(sender, target)) return;
    io.to(target.socketId).emit('webrtc:offer', {
      fromUserId: sender.userId,
      sdp: payload.sdp,
    });
  });

  socket.on('webrtc:answer', (payload: { targetUserId: string; sdp: unknown }) => {
    const sender = onlineByUserId.get(session.userId);
    const target = onlineByUserId.get(payload?.targetUserId);
    if (!sender || !target || !isWithinProximity(sender, target)) return;
    io.to(target.socketId).emit('webrtc:answer', {
      fromUserId: sender.userId,
      sdp: payload.sdp,
    });
  });

  socket.on('webrtc:ice-candidate', (payload: { targetUserId: string; candidate: unknown }) => {
    const sender = onlineByUserId.get(session.userId);
    const target = onlineByUserId.get(payload?.targetUserId);
    if (!sender || !target || !isWithinProximity(sender, target)) return;
    io.to(target.socketId).emit('webrtc:ice-candidate', {
      fromUserId: sender.userId,
      candidate: payload.candidate,
    });
  });

  // Synchronized YouTube Audio-Only Controller (Supervisor & Coordinator)
  socket.on(
    'music:control',
    (payload: {
      action: 'play' | 'pause' | 'stop' | 'enqueue' | 'next' | 'seek';
      url?: string;
      title?: string;
      seekSec?: number;
    }) => {
      if (!isAdminRole(session.role)) {
        socket.emit('office:error', 'Solo Supervisores o el Coordinador pueden controlar la música');
        return;
      }

      const now = Date.now();
      const currentElapsed =
        youtubeState.status === 'playing'
          ? youtubeState.baseTimeSec + (now - youtubeState.updatedAt) / 1000
          : youtubeState.baseTimeSec;

      switch (payload.action) {
        case 'play': {
          if (payload.url && payload.url.trim()) {
            const vid = extractYouTubeVideoId(payload.url);
            if (!vid) {
              socket.emit('office:error', 'Enlace de YouTube no válido');
              return;
            }
            const trackTitle = payload.title?.trim() || `YouTube (${vid})`;
            youtubeState = {
              ...youtubeState,
              status: 'playing',
              videoId: vid,
              title: trackTitle,
              baseTimeSec: 0,
              updatedAt: now,
              updatedBy: session.email,
            };
          } else if (youtubeState.videoId) {
            youtubeState = {
              ...youtubeState,
              status: 'playing',
              baseTimeSec: currentElapsed,
              updatedAt: now,
              updatedBy: session.email,
            };
          } else if (youtubeState.queue.length > 0) {
            const nextTrack = youtubeState.queue[0];
            youtubeState = {
              status: 'playing',
              videoId: nextTrack.videoId,
              title: nextTrack.title,
              baseTimeSec: 0,
              updatedAt: now,
              updatedBy: session.email,
              queue: youtubeState.queue.slice(1),
            };
          }
          break;
        }

        case 'pause': {
          if (!youtubeState.videoId) return;
          youtubeState = {
            ...youtubeState,
            status: 'paused',
            baseTimeSec: currentElapsed,
            updatedAt: now,
            updatedBy: session.email,
          };
          break;
        }

        case 'stop': {
          youtubeState = {
            ...youtubeState,
            status: 'stopped',
            baseTimeSec: 0,
            updatedAt: now,
            updatedBy: session.email,
          };
          break;
        }

        case 'seek': {
          const sec = Math.max(0, Number(payload.seekSec) || 0);
          youtubeState = {
            ...youtubeState,
            baseTimeSec: sec,
            updatedAt: now,
            updatedBy: session.email,
          };
          break;
        }

        case 'enqueue': {
          const vid = payload.url ? extractYouTubeVideoId(payload.url) : null;
          if (!vid) {
            socket.emit('office:error', 'Enlace de YouTube no válido para agregar a la cola');
            return;
          }
          const track: YouTubeTrack = {
            videoId: vid,
            url: payload.url!.trim(),
            title: payload.title?.trim() || `Pista YouTube (${vid})`,
            addedBy: session.email,
          };
          if (!youtubeState.videoId || youtubeState.status === 'stopped') {
            youtubeState = {
              status: 'playing',
              videoId: track.videoId,
              title: track.title,
              baseTimeSec: 0,
              updatedAt: now,
              updatedBy: session.email,
              queue: youtubeState.queue,
            };
          } else {
            youtubeState = {
              ...youtubeState,
              queue: [...youtubeState.queue, track],
            };
          }
          break;
        }

        case 'next': {
          if (youtubeState.queue.length > 0) {
            const nextTrack = youtubeState.queue[0];
            youtubeState = {
              status: 'playing',
              videoId: nextTrack.videoId,
              title: nextTrack.title,
              baseTimeSec: 0,
              updatedAt: now,
              updatedBy: session.email,
              queue: youtubeState.queue.slice(1),
            };
          } else {
            youtubeState = {
              ...youtubeState,
              status: 'stopped',
              videoId: null,
              title: 'Cola finalizada',
              baseTimeSec: 0,
              updatedAt: now,
              updatedBy: session.email,
            };
          }
          break;
        }
      }

      io.emit('music:sync', youtubeState);
    }
  );

  socket.on('music:metadata', (payload: { videoId: string; title: string }) => {
    if (!isAdminRole(session.role)) return;
    if (
      payload?.videoId &&
      payload.videoId === youtubeState.videoId &&
      typeof payload.title === 'string' &&
      payload.title.trim()
    ) {
      youtubeState = {
        ...youtubeState,
        title: payload.title.trim().slice(0, 90),
      };
      io.emit('music:sync', youtubeState);
    }
  });

  socket.on('disconnect', () => {
    const existingSocketId = userSocketIds.get(session.userId);
    if (existingSocketId === socket.id) {
      userSocketIds.delete(session.userId);
      onlineByUserId.delete(session.userId);
      const logId = activeAdherenceLogId.get(session.userId);
      closeAdherenceInterval(logId);
      activeAdherenceLogId.delete(session.userId);
      io.emit('avatar:left', { userId: session.userId });
    }
  });
});

// 15-second Adherence AFK Check & VentoCoins Earning Ticker (WORKING or MEETING)
setInterval(() => {
  const now = Date.now();
  for (const avatar of onlineByUserId.values()) {
    const idleMs = now - avatar.lastActivityAt;
    if (idleMs >= AFK_THRESHOLD_MS && avatar.status !== 'AFK') {
      avatar.status = 'AFK';
      transitionAdherence(avatar.userId, avatar.zone, 'AFK');
      io.emit('avatar:status', {
        userId: avatar.userId,
        zone: avatar.zone,
        status: 'AFK',
        stationCode: avatar.stationCode,
        assignedStation: avatar.assignedStation,
      });
      continue;
    }

    if (avatar.status === 'WORKING') {
      const earned = 3;
      const newBalance = addVentoCoins(avatar.userId, earned);
      avatar.ventoCoins = newBalance;
      io.emit('avatar:coins', {
        userId: avatar.userId,
        ventoCoins: newBalance,
        earnedDelta: earned,
      });
    }
  }
}, 15_000);

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Vento Virtual Office V3 running at http://localhost:${PORT}`);
  });
}

startServer();
