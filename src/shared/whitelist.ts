import type { UserRole } from './types.ts';

export interface WhitelistEntry {
  email: string;
  role: UserRole;
  defaultDisplayName: string;
  defaultStation: string;
}

const ADVISOR_EMAILS: string[] = [
  'asesorho3.vna@gmail.com',
  'ventosoluciones01@gmail.com',
  'ventosoluciones02@gmail.com',
  'ventosoluciones03@gmail.com',
  'ventosoluciones06@gmail.com',
  'ventosoluciones07@gmail.com',
  'ventosoluciones14@gmail.com',
  'ventosoluciones12@gmail.com',
  'ventosoluciones13@gmail.com',
  'ventosoluciones22@gmail.com',
  'ventosoluciones26@gmail.com',
  'ventosoluciones27@gmail.com',
  'ventosoluciones28@gmail.com',
  'ventosoluciones29@gmail.com',
  'ventosoluciones31@gmail.com',
  'ventosoluciones32@gmail.com',
  'asesorho2.vento@gmail.com',
  'ventosoluciones04@gmail.com',
  'ventosoluciones05@gmail.com',
  'ventosoluciones15@gmail.com',
  'ventosoluciones08@gmail.com',
  'ventosoluciones09@gmail.com',
  'ventosoluciones10@gmail.com',
  'ventosoluciones16@gmail.com',
  'ventosoluciones17@gmail.com',
  'ventosoluciones19@gmail.com',
  'ventosoluciones20@gmail.com',
  'ventosoluciones21@gmail.com',
  'ventosoluciones23@gmail.com',
  'ventosoluciones24@gmail.com',
  'ventosoluciones25@gmail.com',
  'ventosoluciones30@gmail.com',
];

function buildAdvisorLabel(email: string, idx: number): string {
  const local = email.split('@')[0];
  if (local.startsWith('ventosoluciones')) {
    return `Asesor ${local.replace('ventosoluciones', '')}`;
  }
  return `Asesor ${idx + 1}`;
}

export const WHITELIST_ENTRIES: WhitelistEntry[] = [
  ...ADVISOR_EMAILS.map((email, idx) => {
    const cell = idx < 16 ? 1 : 2;
    const seatNum = idx < 16 ? idx + 1 : idx - 15;
    return {
      email: email.toLowerCase(),
      role: 'ASESOR' as UserRole,
      defaultDisplayName: buildAdvisorLabel(email, idx),
      defaultStation: `A${cell}-${String(seatNum).padStart(2, '0')}`,
    };
  }),
  {
    email: 'supervisor1.atcvento@gmail.com',
    role: 'SUPERVISOR',
    defaultDisplayName: 'Supervisor 1 ATC',
    defaultStation: 'SUP-01',
  },
  {
    email: 'supervisor2.atcvento@gmail.com',
    role: 'SUPERVISOR',
    defaultDisplayName: 'Supervisor 2 ATC',
    defaultStation: 'SUP-02',
  },
  {
    email: 'analista.atc.vento@gmail.com',
    role: 'ANALISTA',
    defaultDisplayName: 'Analista de Datos ATC',
    defaultStation: 'ANA-01',
  },
  {
    email: 'capturista.vento@gmail.com',
    role: 'CAPTURISTA',
    defaultDisplayName: 'Capturista ATC',
    defaultStation: 'CAP-01',
  },
  {
    email: 'coordinadoratcvento@gmail.com',
    role: 'COORDINADOR',
    defaultDisplayName: 'Coordinador ATC Vento',
    defaultStation: 'COORD-01',
  },
];

const WHITELIST_MAP = new Map<string, WhitelistEntry>(
  WHITELIST_ENTRIES.map((e) => [e.email.toLowerCase(), e])
);

export function getWhitelistEntry(email: string | undefined | null): WhitelistEntry | null {
  if (!email) return null;
  return WHITELIST_MAP.get(email.trim().toLowerCase()) ?? null;
}
