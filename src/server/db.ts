import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import type {
  AdherenceStatus,
  AdherenceSummaryRow,
  AvatarConfig,
  ChatMessage,
  HeadcountRow,
  PublicUser,
  RedemptionStatus,
  RewardCategory,
  RewardItem,
  RewardRedemption,
  StationAssignment,
  UserRole,
  ZoneId,
} from '../shared/types.ts';
import { ALL_STATIONS } from '../shared/officeMap.ts';
import { WHITELIST_ENTRIES } from '../shared/whitelist.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'vento_office.db');
export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

/**
 * Esquema SQLite V3 (Atención a Clientes Vento Motocicletas):
 * - Whitelist de 37 correos con roles ASESOR, SUPERVISOR, ANALISTA, CAPTURISTA, COORDINADOR
 * - Ficha de Perfil / Headcount ATC (nombre completo, cumpleaños, teléfono)
 * - 37 estaciones asignables + Sala de Juntas
 * - Módulo de Canjes y Recompensas con VentoCoins
 */
export function initDatabase() {
  const existingUsersSql = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'`)
    .get() as { sql: string } | undefined;

  if (existingUsersSql && !existingUsersSql.sql.includes('full_name')) {
    db.pragma('foreign_keys = OFF');
    db.exec(`
      DROP TABLE IF EXISTS adherence_logs;
      DROP TABLE IF EXISTS station_assignments;
      DROP TABLE IF EXISTS placed_items;
      DROP TABLE IF EXISTS user_inventory;
      DROP TABLE IF EXISTS furniture_catalog;
      DROP TABLE IF EXISTS users;
    `);
    db.pragma('foreign_keys = ON');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      full_name TEXT NOT NULL DEFAULT '',
      birthday TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK (role IN ('ASESOR', 'SUPERVISOR', 'ANALISTA', 'CAPTURISTA', 'COORDINADOR')),
      vento_coins INTEGER NOT NULL DEFAULT 150,
      avatar_json TEXT NOT NULL,
      is_activated INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS station_assignments (
      station_code TEXT PRIMARY KEY,
      cell_group TEXT NOT NULL,
      seat_role TEXT NOT NULL,
      x INTEGER NOT NULL,
      y INTEGER NOT NULL,
      user_id TEXT UNIQUE,
      assigned_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS reward_catalog (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('PERMISO', 'MUSICA', 'BENEFICIO', 'ESPECIAL')),
      cost INTEGER NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reward_redemptions (
      id TEXT PRIMARY KEY,
      reward_id TEXT NOT NULL,
      reward_name TEXT NOT NULL,
      category TEXT NOT NULL,
      cost INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      user_email TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('PENDING', 'APPROVED', 'COMPLETED', 'REJECTED')),
      handled_by TEXT,
      admin_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS adherence_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      zone TEXT NOT NULL,
      status TEXT NOT NULL,
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      ended_at TEXT,
      duration_sec INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      recipient_id TEXT,
      recipient_name TEXT,
      content TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('global', 'private')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedStations();
  seedWhitelistUsersAndDefaultStations();
  seedRewardCatalog();
}

function seedStations() {
  const stmt = db.prepare(`
    INSERT INTO station_assignments (station_code, cell_group, seat_role, x, y)
    VALUES (@stationCode, @cellGroup, @seatRole, @chairX, @chairY)
    ON CONFLICT(station_code) DO UPDATE SET
      cell_group = excluded.cell_group,
      seat_role = excluded.seat_role,
      x = excluded.x,
      y = excluded.y
  `);

  const tx = db.transaction(() => {
    for (const st of ALL_STATIONS) {
      stmt.run(st);
    }
  });
  tx();
}

function seedWhitelistUsersAndDefaultStations() {
  const insertUser = db.prepare(`
    INSERT INTO users (id, email, display_name, full_name, birthday, phone, password_hash, role, vento_coins, avatar_json, is_activated)
    VALUES (?, ?, ?, ?, '', '', '', ?, ?, ?, 0)
    ON CONFLICT(email) DO UPDATE SET
      role = excluded.role
  `);

  const findByEmail = db.prepare(`SELECT id FROM users WHERE lower(email) = lower(?)`);
  const checkStation = db.prepare(`SELECT user_id FROM station_assignments WHERE station_code = ?`);
  const assignStmt = db.prepare(
    `UPDATE station_assignments SET user_id = ?, assigned_at = datetime('now') WHERE station_code = ? AND user_id IS NULL`
  );

  const tx = db.transaction(() => {
    for (const entry of WHITELIST_ENTRIES) {
      const shirtColor =
        entry.role === 'COORDINADOR'
          ? '#111827'
          : entry.role === 'SUPERVISOR'
          ? '#FF5500'
          : entry.role === 'ANALISTA'
          ? '#2563EB'
          : entry.role === 'CAPTURISTA'
          ? '#059669'
          : '#334155';

      const defaultAvatar: AvatarConfig = {
        skinColor: '#E5B89B',
        shirtColor,
        hairColor: '#0F172A',
        hairStyle: 'short',
        hasHeadset: entry.role === 'ASESOR' || entry.role === 'SUPERVISOR',
      };

      const initialCoins = entry.role === 'COORDINADOR' || entry.role === 'SUPERVISOR' ? 500 : 150;

      insertUser.run(
        crypto.randomUUID(),
        entry.email,
        entry.defaultDisplayName,
        entry.defaultDisplayName,
        entry.role,
        initialCoins,
        JSON.stringify(defaultAvatar)
      );

      const userRow = findByEmail.get(entry.email) as { id: string } | undefined;
      const stRow = checkStation.get(entry.defaultStation) as { user_id: string | null } | undefined;
      if (userRow && stRow && !stRow.user_id) {
        const alreadyHas = db
          .prepare(`SELECT station_code FROM station_assignments WHERE user_id = ?`)
          .get(userRow.id);
        if (!alreadyHas) {
          assignStmt.run(userRow.id, entry.defaultStation);
        }
      }
    }
  });
  tx();
}

function seedRewardCatalog() {
  const count = db.prepare(`SELECT COUNT(*) AS c FROM reward_catalog`).get() as { c: number };
  if (count.c > 0) return;

  const initialRewards: Array<{
    id: string;
    name: string;
    description: string;
    category: RewardCategory;
    cost: number;
  }> = [
    {
      id: 'rew-song',
      name: 'Solicitud de canción para la radio de la oficina',
      description: 'Pega tu enlace o nombre de canción de YouTube para que suene en la oficina.',
      category: 'MUSICA',
      cost: 25,
    },
    {
      id: 'rew-coffee',
      name: 'Café o Snack cortesía Vento',
      description: 'Vale por una bebida de especialidad o snack en área de descanso.',
      category: 'BENEFICIO',
      cost: 45,
    },
    {
      id: 'rew-break30',
      name: '30 minutos extra de Comedor / Break',
      description: 'Extensión única de descanso aprobada por tu Supervisor.',
      category: 'BENEFICIO',
      cost: 90,
    },
    {
      id: 'rew-early',
      name: 'Salida anticipada 1 hora (Viernes)',
      description: 'Aplica previa autorización de Supervisor o Coordinador.',
      category: 'PERMISO',
      cost: 180,
    },
    {
      id: 'rew-unpaid',
      name: 'Permiso sin goce de sueldo',
      description: 'Solicitud de día de permiso sin goce de sueldo sujeta a programación ATC.',
      category: 'PERMISO',
      cost: 250,
    },
  ];

  const stmt = db.prepare(`
    INSERT INTO reward_catalog (id, name, description, category, cost, is_active)
    VALUES (@id, @name, @description, @category, @cost, 1)
  `);
  const tx = db.transaction(() => {
    for (const r of initialRewards) stmt.run(r);
  });
  tx();
}

export interface DbUserRow {
  id: string;
  email: string;
  display_name: string;
  full_name: string;
  birthday: string;
  phone: string;
  password_hash: string;
  role: UserRole;
  vento_coins: number;
  avatar_json: string;
  is_activated: number;
}

export function getAssignedStationForUser(userId: string): string | null {
  const row = db
    .prepare(`SELECT station_code FROM station_assignments WHERE user_id = ?`)
    .get(userId) as { station_code: string } | undefined;
  return row ? row.station_code : null;
}

export function rowToPublicUser(row: DbUserRow): PublicUser {
  let avatar: AvatarConfig;
  try {
    const parsed = JSON.parse(row.avatar_json);
    avatar = {
      skinColor: parsed.skinColor || '#E5B89B',
      shirtColor: parsed.shirtColor || '#FF5500',
      hairColor: parsed.hairColor || '#1E293B',
      hairStyle: parsed.hairStyle || 'short',
      hasHeadset: parsed.hasHeadset !== false,
    };
  } catch {
    avatar = {
      skinColor: '#E5B89B',
      shirtColor: '#FF5500',
      hairColor: '#1E293B',
      hairStyle: 'short',
      hasHeadset: true,
    };
  }
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    fullName: row.full_name || row.display_name,
    birthday: row.birthday || '',
    phone: row.phone || '',
    role: row.role,
    ventoCoins: row.vento_coins,
    assignedStation: getAssignedStationForUser(row.id),
    avatar,
  };
}

export function findUserByEmail(email: string): DbUserRow | undefined {
  return db
    .prepare(`SELECT * FROM users WHERE lower(email) = lower(?)`)
    .get(email.trim()) as DbUserRow | undefined;
}

export function findUserById(id: string): DbUserRow | undefined {
  return db.prepare(`SELECT * FROM users WHERE id = ?`).get(id) as DbUserRow | undefined;
}

export function activateWhitelistedUser(params: {
  email: string;
  passwordHash?: string;
  displayName?: string;
  fullName?: string;
  avatar?: AvatarConfig;
}): DbUserRow {
  const existing = findUserByEmail(params.email)!;
  const nextDisplay = params.displayName?.trim() || existing.display_name;
  const nextFull = params.fullName?.trim() || existing.full_name || nextDisplay;
  const nextAvatar = params.avatar ? JSON.stringify(params.avatar) : existing.avatar_json;
  const nextPass = params.passwordHash !== undefined ? params.passwordHash : existing.password_hash;

  db.prepare(
    `UPDATE users
     SET password_hash = ?, display_name = ?, full_name = ?, avatar_json = ?, is_activated = 1
     WHERE id = ?`
  ).run(nextPass, nextDisplay, nextFull, nextAvatar, existing.id);

  return findUserById(existing.id)!;
}

export function updateUserProfile(
  userId: string,
  profile: { fullName: string; birthday: string; phone: string }
): PublicUser | null {
  const cleanFull = profile.fullName.trim().slice(0, 64);
  const shortDisplay = cleanFull.split(/\s+/).slice(0, 2).join(' ') || cleanFull;
  db.prepare(
    `UPDATE users SET full_name = ?, display_name = ?, birthday = ?, phone = ? WHERE id = ?`
  ).run(cleanFull, shortDisplay, profile.birthday.trim().slice(0, 20), profile.phone.trim().slice(0, 24), userId);

  const updated = findUserById(userId);
  return updated ? rowToPublicUser(updated) : null;
}

export function updateUserAvatar(userId: string, avatar: AvatarConfig): void {
  db.prepare(`UPDATE users SET avatar_json = ? WHERE id = ?`).run(
    JSON.stringify(avatar),
    userId
  );
}

export function getHeadcountList(): HeadcountRow[] {
  const rows = db
    .prepare(
      `SELECT u.id, u.email, u.display_name, u.full_name, u.birthday, u.phone,
              u.role, u.vento_coins, u.is_activated, sa.station_code
       FROM users u
       LEFT JOIN station_assignments sa ON sa.user_id = u.id
       ORDER BY CASE u.role
         WHEN 'COORDINADOR' THEN 1
         WHEN 'SUPERVISOR' THEN 2
         WHEN 'ANALISTA' THEN 3
         WHEN 'CAPTURISTA' THEN 4
         ELSE 5
       END, sa.station_code ASC, u.email ASC`
    )
    .all() as Array<{
    id: string;
    email: string;
    display_name: string;
    full_name: string;
    birthday: string;
    phone: string;
    role: UserRole;
    vento_coins: number;
    is_activated: number;
    station_code: string | null;
  }>;

  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    displayName: r.display_name,
    fullName: r.full_name || r.display_name,
    birthday: r.birthday || '',
    phone: r.phone || '',
    role: r.role,
    assignedStation: r.station_code,
    ventoCoins: r.vento_coins,
    isActivated: Boolean(r.is_activated),
  }));
}

export function getStationAssignments(): StationAssignment[] {
  const rows = db
    .prepare(
      `SELECT sa.station_code, sa.cell_group, sa.seat_role, sa.x, sa.y,
              sa.user_id, u.email, u.display_name
       FROM station_assignments sa
       LEFT JOIN users u ON u.id = sa.user_id
       ORDER BY sa.cell_group ASC, sa.station_code ASC`
    )
    .all() as Array<{
    station_code: string;
    cell_group: StationAssignment['cellGroup'];
    seat_role: UserRole;
    x: number;
    y: number;
    user_id: string | null;
    email: string | null;
    display_name: string | null;
  }>;

  return rows.map((r) => ({
    stationCode: r.station_code,
    cellGroup: r.cell_group,
    seatRole: r.seat_role,
    x: r.x,
    y: r.y,
    userId: r.user_id,
    email: r.email,
    displayName: r.display_name,
  }));
}

export function assignStationToUser(
  stationCode: string,
  userId: string | null
): { ok: true } | { ok: false; error: string } {
  const tx = db.transaction((): { ok: true } | { ok: false; error: string } => {
    const station = db
      .prepare(`SELECT station_code FROM station_assignments WHERE station_code = ?`)
      .get(stationCode);
    if (!station) return { ok: false, error: 'Estación no encontrada' };

    if (userId) {
      const user = findUserById(userId);
      if (!user) return { ok: false, error: 'Usuario no encontrado' };
      db.prepare(`UPDATE station_assignments SET user_id = NULL, assigned_at = NULL WHERE user_id = ?`).run(
        userId
      );
      db.prepare(
        `UPDATE station_assignments SET user_id = ?, assigned_at = datetime('now') WHERE station_code = ?`
      ).run(userId, stationCode);
    } else {
      db.prepare(
        `UPDATE station_assignments SET user_id = NULL, assigned_at = NULL WHERE station_code = ?`
      ).run(stationCode);
    }

    return { ok: true };
  });

  return tx();
}

export function addVentoCoins(userId: string, delta: number): number {
  const tx = db.transaction(() => {
    db.prepare(`UPDATE users SET vento_coins = MAX(0, vento_coins + ?) WHERE id = ?`).run(
      delta,
      userId
    );
    const row = db.prepare(`SELECT vento_coins FROM users WHERE id = ?`).get(userId) as
      | { vento_coins: number }
      | undefined;
    return row ? row.vento_coins : 0;
  });
  return tx();
}

// ---------- CANJES DE BENEFICIOS / RECOMPENSAS ----------

export function getRewards(includeInactive = false): RewardItem[] {
  const sql = includeInactive
    ? `SELECT * FROM reward_catalog ORDER BY cost ASC, created_at ASC`
    : `SELECT * FROM reward_catalog WHERE is_active = 1 ORDER BY cost ASC, created_at ASC`;

  const rows = db.prepare(sql).all() as Array<{
    id: string;
    name: string;
    description: string;
    category: RewardCategory;
    cost: number;
    is_active: number;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    category: r.category,
    cost: r.cost,
    isActive: Boolean(r.is_active),
    createdAt: r.created_at,
  }));
}

export function createReward(params: {
  name: string;
  description: string;
  category: RewardCategory;
  cost: number;
}): RewardItem {
  const id = `rew-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO reward_catalog (id, name, description, category, cost, is_active)
     VALUES (?, ?, ?, ?, ?, 1)`
  ).run(id, params.name.trim(), params.description.trim(), params.category, Math.max(1, Math.trunc(params.cost)));

  const r = db.prepare(`SELECT * FROM reward_catalog WHERE id = ?`).get(id) as {
    id: string;
    name: string;
    description: string;
    category: RewardCategory;
    cost: number;
    is_active: number;
    created_at: string;
  };
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    category: r.category,
    cost: r.cost,
    isActive: Boolean(r.is_active),
    createdAt: r.created_at,
  };
}

export function updateReward(
  id: string,
  params: { name?: string; description?: string; category?: RewardCategory; cost?: number; isActive?: boolean }
): boolean {
  const existing = db.prepare(`SELECT * FROM reward_catalog WHERE id = ?`).get(id) as
    | { id: string; name: string; description: string; category: RewardCategory; cost: number; is_active: number }
    | undefined;
  if (!existing) return false;

  db.prepare(
    `UPDATE reward_catalog SET name = ?, description = ?, category = ?, cost = ?, is_active = ? WHERE id = ?`
  ).run(
    params.name !== undefined ? params.name.trim() : existing.name,
    params.description !== undefined ? params.description.trim() : existing.description,
    params.category !== undefined ? params.category : existing.category,
    params.cost !== undefined ? Math.max(1, Math.trunc(params.cost)) : existing.cost,
    params.isActive !== undefined ? (params.isActive ? 1 : 0) : existing.is_active,
    id
  );
  return true;
}

export function deleteReward(id: string): boolean {
  const res = db.prepare(`DELETE FROM reward_catalog WHERE id = ?`).run(id);
  return res.changes > 0;
}

export function redeemReward(
  userId: string,
  rewardId: string,
  note: string
):
  | { ok: true; newBalance: number; redemption: RewardRedemption }
  | { ok: false; error: string } {
  const tx = db.transaction(
    ():
      | { ok: true; newBalance: number; redemption: RewardRedemption }
      | { ok: false; error: string } => {
      const user = findUserById(userId);
      if (!user) return { ok: false, error: 'Usuario no encontrado' };

      const reward = db
        .prepare(`SELECT * FROM reward_catalog WHERE id = ? AND is_active = 1`)
        .get(rewardId) as
        | { id: string; name: string; category: RewardCategory; cost: number }
        | undefined;
      if (!reward) return { ok: false, error: 'El beneficio no está disponible o fue desactivado' };

      if (user.vento_coins < reward.cost) {
        return { ok: false, error: 'Saldo insuficiente de VentoCoins' };
      }

      db.prepare(`UPDATE users SET vento_coins = vento_coins - ? WHERE id = ?`).run(
        reward.cost,
        userId
      );

      const redemptionId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO reward_redemptions
         (id, reward_id, reward_name, category, cost, user_id, user_name, user_email, note, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')`
      ).run(
        redemptionId,
        reward.id,
        reward.name,
        reward.category,
        reward.cost,
        user.id,
        user.display_name,
        user.email,
        note.trim().slice(0, 280)
      );

      const updatedUser = findUserById(userId)!;
      const inserted = db
        .prepare(`SELECT * FROM reward_redemptions WHERE id = ?`)
        .get(redemptionId) as {
        id: string;
        reward_id: string;
        reward_name: string;
        category: RewardCategory;
        cost: number;
        user_id: string;
        user_name: string;
        user_email: string;
        note: string;
        status: RedemptionStatus;
        handled_by: string | null;
        admin_note: string | null;
        created_at: string;
        updated_at: string;
      };

      return {
        ok: true,
        newBalance: updatedUser.vento_coins,
        redemption: {
          id: inserted.id,
          rewardId: inserted.reward_id,
          rewardName: inserted.reward_name,
          category: inserted.category,
          cost: inserted.cost,
          userId: inserted.user_id,
          userName: inserted.user_name,
          userEmail: inserted.user_email,
          note: inserted.note,
          status: inserted.status,
          handledBy: inserted.handled_by,
          adminNote: inserted.admin_note,
          createdAt: inserted.created_at,
          updatedAt: inserted.updated_at,
        },
      };
    }
  );

  return tx();
}

function mapRedemptionRow(r: {
  id: string;
  reward_id: string;
  reward_name: string;
  category: RewardCategory;
  cost: number;
  user_id: string;
  user_name: string;
  user_email: string;
  note: string;
  status: RedemptionStatus;
  handled_by: string | null;
  admin_note: string | null;
  created_at: string;
  updated_at: string;
}): RewardRedemption {
  return {
    id: r.id,
    rewardId: r.reward_id,
    rewardName: r.reward_name,
    category: r.category,
    cost: r.cost,
    userId: r.user_id,
    userName: r.user_name,
    userEmail: r.user_email,
    note: r.note,
    status: r.status,
    handledBy: r.handled_by,
    adminNote: r.admin_note,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function getRedemptionsForUser(userId: string): RewardRedemption[] {
  const rows = db
    .prepare(`SELECT * FROM reward_redemptions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`)
    .all(userId) as Parameters<typeof mapRedemptionRow>[0][];
  return rows.map(mapRedemptionRow);
}

export function getAllRedemptions(): RewardRedemption[] {
  const rows = db
    .prepare(`SELECT * FROM reward_redemptions ORDER BY CASE status WHEN 'PENDING' THEN 1 WHEN 'APPROVED' THEN 2 ELSE 3 END, created_at DESC LIMIT 100`)
    .all() as Parameters<typeof mapRedemptionRow>[0][];
  return rows.map(mapRedemptionRow);
}

export function updateRedemptionStatus(
  redemptionId: string,
  nextStatus: RedemptionStatus,
  handledBy: string,
  adminNote: string
):
  | { ok: true; redemption: RewardRedemption; refundedBalance?: number }
  | { ok: false; error: string } {
  const tx = db.transaction(
    ():
      | { ok: true; redemption: RewardRedemption; refundedBalance?: number }
      | { ok: false; error: string } => {
      const existing = db
        .prepare(`SELECT * FROM reward_redemptions WHERE id = ?`)
        .get(redemptionId) as Parameters<typeof mapRedemptionRow>[0] | undefined;

      if (!existing) return { ok: false, error: 'Solicitud no encontrada' };

      let refundedBalance: number | undefined;
      if (nextStatus === 'REJECTED' && existing.status !== 'REJECTED') {
        refundedBalance = addVentoCoins(existing.user_id, existing.cost);
      }

      db.prepare(
        `UPDATE reward_redemptions
         SET status = ?, handled_by = ?, admin_note = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(nextStatus, handledBy, adminNote.trim().slice(0, 240), redemptionId);

      const updated = db
        .prepare(`SELECT * FROM reward_redemptions WHERE id = ?`)
        .get(redemptionId) as Parameters<typeof mapRedemptionRow>[0];

      return {
        ok: true,
        redemption: mapRedemptionRow(updated),
        refundedBalance,
      };
    }
  );

  return tx();
}

// ---------- ADHERENCE & CHAT ----------

export function openAdherenceInterval(
  userId: string,
  zone: ZoneId,
  status: AdherenceStatus
): number {
  const res = db
    .prepare(
      `INSERT INTO adherence_logs (user_id, zone, status, started_at, duration_sec)
       VALUES (?, ?, ?, datetime('now'), 0)`
    )
    .run(userId, zone, status);
  return Number(res.lastInsertRowid);
}

export function closeAdherenceInterval(logId: number | null | undefined): void {
  if (!logId) return;
  db.prepare(
    `UPDATE adherence_logs
     SET ended_at = datetime('now'),
         duration_sec = MAX(0, CAST((julianday(datetime('now')) - julianday(started_at)) * 86400 AS INTEGER))
     WHERE id = ? AND ended_at IS NULL`
  ).run(logId);
}

export function closeAnyOpenIntervalsForUser(userId: string): void {
  db.prepare(
    `UPDATE adherence_logs
     SET ended_at = datetime('now'),
         duration_sec = MAX(0, CAST((julianday(datetime('now')) - julianday(started_at)) * 86400 AS INTEGER))
     WHERE user_id = ? AND ended_at IS NULL`
  ).run(userId);
}

export function saveChatMessage(msg: ChatMessage): void {
  db.prepare(
    `INSERT INTO messages (id, sender_id, sender_name, recipient_id, recipient_name, content, type, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    msg.id,
    msg.senderId,
    msg.senderName,
    msg.recipientId,
    msg.recipientName,
    msg.content,
    msg.type,
    msg.createdAt
  );
}

export function getRecentGlobalMessages(limit = 50): ChatMessage[] {
  const rows = db
    .prepare(
      `SELECT id, sender_id, sender_name, recipient_id, recipient_name, content, type, created_at
       FROM messages
       WHERE type = 'global'
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(limit) as Array<{
    id: string;
    sender_id: string;
    sender_name: string;
    recipient_id: string | null;
    recipient_name: string | null;
    content: string;
    type: 'global' | 'private';
    created_at: string;
  }>;

  return rows
    .reverse()
    .map((r) => ({
      id: r.id,
      senderId: r.sender_id,
      senderName: r.sender_name,
      recipientId: r.recipient_id,
      recipientName: r.recipient_name,
      content: r.content,
      type: r.type,
      createdAt: r.created_at,
    }));
}

export function getPrivateMessagesForUser(userId: string, limit = 50): ChatMessage[] {
  const rows = db
    .prepare(
      `SELECT id, sender_id, sender_name, recipient_id, recipient_name, content, type, created_at
       FROM messages
       WHERE type = 'private' AND (sender_id = ? OR recipient_id = ?)
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(userId, userId, limit) as Array<{
    id: string;
    sender_id: string;
    sender_name: string;
    recipient_id: string | null;
    recipient_name: string | null;
    content: string;
    type: 'global' | 'private';
    created_at: string;
  }>;

  return rows
    .reverse()
    .map((r) => ({
      id: r.id,
      senderId: r.sender_id,
      senderName: r.sender_name,
      recipientId: r.recipient_id,
      recipientName: r.recipient_name,
      content: r.content,
      type: r.type,
      createdAt: r.created_at,
    }));
}

export function getAdherenceReport(
  onlineMap: Map<string, { zone: ZoneId; status: AdherenceStatus }>
): AdherenceSummaryRow[] {
  const users = db
    .prepare(
      `SELECT u.id, u.email, u.display_name, u.role, u.vento_coins, sa.station_code
       FROM users u
       LEFT JOIN station_assignments sa ON sa.user_id = u.id
       ORDER BY CASE u.role
         WHEN 'COORDINADOR' THEN 1
         WHEN 'SUPERVISOR' THEN 2
         WHEN 'ANALISTA' THEN 3
         WHEN 'CAPTURISTA' THEN 4
         ELSE 5
       END, sa.station_code ASC, u.email ASC`
    )
    .all() as Array<{
    id: string;
    email: string;
    display_name: string;
    role: UserRole;
    vento_coins: number;
    station_code: string | null;
  }>;

  const totals = db
    .prepare(
      `SELECT user_id,
              status,
              SUM(
                CASE
                  WHEN ended_at IS NULL THEN MAX(0, CAST((julianday(datetime('now')) - julianday(started_at)) * 86400 AS INTEGER))
                  ELSE duration_sec
                END
              ) AS total_sec
       FROM adherence_logs
       GROUP BY user_id, status`
    )
    .all() as Array<{ user_id: string; status: AdherenceStatus; total_sec: number }>;

  const agg = new Map<string, Record<AdherenceStatus, number>>();
  for (const row of totals) {
    if (!agg.has(row.user_id)) {
      agg.set(row.user_id, {
        WORKING: 0,
        OUT_OF_STATION: 0,
        MEETING: 0,
        BREAK: 0,
        RESTROOM: 0,
        SHOWROOM: 0,
        AFK: 0,
      });
    }
    agg.get(row.user_id)![row.status] = row.total_sec || 0;
  }

  return users.map((u) => {
    const counts = agg.get(u.id) ?? {
      WORKING: 0,
      OUT_OF_STATION: 0,
      MEETING: 0,
      BREAK: 0,
      RESTROOM: 0,
      SHOWROOM: 0,
      AFK: 0,
    };
    const online = onlineMap.get(u.id);
    return {
      userId: u.id,
      email: u.email,
      displayName: u.display_name,
      role: u.role,
      ventoCoins: u.vento_coins,
      assignedStation: u.station_code,
      currentZone: online ? online.zone : 'OFFLINE',
      currentStatus: online ? online.status : 'OFFLINE',
      workingSec: counts.WORKING,
      outOfStationSec: counts.OUT_OF_STATION,
      meetingSec: counts.MEETING,
      breakSec: counts.BREAK,
      restroomSec: counts.RESTROOM,
      showroomSec: counts.SHOWROOM,
      afkSec: counts.AFK,
      isOnline: Boolean(online),
    };
  });
}
