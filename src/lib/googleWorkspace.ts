import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { CalendarAlertEvent, GmailAlertItem } from '../shared/types.ts';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events.readonly',
  'https://www.googleapis.com/auth/gmail.readonly',
] as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

let isSigningIn = false;
// Keep OAuth access token strictly in memory (never localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

export function initGoogleAuth(
  onAuthReady?: (user: User, token: string) => void,
  onAuthCleared?: () => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthReady?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) cachedAccessToken = null;
      onAuthCleared?.();
    }
  });
}

export async function signInWithGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string;
}> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('No se obtuvo el token de acceso de Google Workspace');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export async function googleWorkspaceLogout(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut().catch(() => {});
}

export async function fetchUnreadGmailAlerts(accessToken: string): Promise<GmailAlertItem[]> {
  const listRes = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages?q=is:unread&maxResults=6',
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!listRes.ok) {
    throw new Error(`Gmail API ${listRes.status}`);
  }
  const listData = (await listRes.json()) as { messages?: Array<{ id: string }> };
  const ids = (listData.messages || []).slice(0, 5);
  if (ids.length === 0) return [];

  const items = await Promise.all(
    ids.map(async ({ id }) => {
      const msgRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!msgRes.ok) return null;
      const msg = (await msgRes.json()) as {
        id: string;
        snippet?: string;
        payload?: { headers?: Array<{ name: string; value: string }> };
      };
      const headers = msg.payload?.headers || [];
      const getHeader = (n: string) =>
        headers.find((h) => h.name.toLowerCase() === n.toLowerCase())?.value || '';

      return {
        id: msg.id,
        subject: getHeader('Subject') || '(Sin asunto)',
        from: getHeader('From') || 'Remitente desconocido',
        snippet: msg.snippet || '',
        date: getHeader('Date') || new Date().toISOString(),
      } satisfies GmailAlertItem;
    })
  );

  return items.filter((item): item is GmailAlertItem => item !== null);
}

export async function fetchUpcomingCalendarEvents(
  accessToken: string
): Promise<CalendarAlertEvent[]> {
  const now = new Date();
  const endOfWindow = new Date(now.getTime() + 18 * 60 * 60 * 1000);
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: now.toISOString(),
    timeMax: endOfWindow.toISOString(),
    maxResults: '6',
  });

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) {
    throw new Error(`Calendar API ${res.status}`);
  }
  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
      location?: string;
      hangoutLink?: string;
    }>;
  };

  return (data.items || []).map((ev) => ({
    id: ev.id,
    summary: ev.summary || '(Evento sin título)',
    startIso: ev.start?.dateTime || ev.start?.date || now.toISOString(),
    endIso: ev.end?.dateTime || ev.end?.date || now.toISOString(),
    location: ev.location,
    hangoutLink: ev.hangoutLink,
  }));
}

export function getDemoGmailAlerts(userEmail: string): GmailAlertItem[] {
  return [
    {
      id: 'demo-mail-1',
      subject: 'Seguimiento Garantía Nitrox 250 · Folio ATC-4819',
      from: 'garantias@vento.com',
      snippet: `Hola (${userEmail}), el cliente confirmó recepción de refacción en agencia satélite.`,
      date: new Date(Date.now() - 6 * 60 * 1000).toISOString(),
    },
    {
      id: 'demo-mail-2',
      subject: 'Actualización de métricas SLA Turno Vespertino',
      from: 'coordinadoratcvento@gmail.com',
      snippet: 'Revisar tiempos de respuesta en tickets prioritarios antes de la junta de las 17:00.',
      date: new Date(Date.now() - 22 * 60 * 1000).toISOString(),
    },
  ];
}

export function getDemoCalendarEvents(): CalendarAlertEvent[] {
  const soonStart = new Date(Date.now() + 8 * 60 * 1000);
  const soonEnd = new Date(Date.now() + 38 * 60 * 1000);
  const laterStart = new Date(Date.now() + 95 * 60 * 1000);
  const laterEnd = new Date(Date.now() + 125 * 60 * 1000);

  return [
    {
      id: 'demo-cal-1',
      summary: 'Briefing Diario ATC · Calidad y Adherencia',
      startIso: soonStart.toISOString(),
      endIso: soonEnd.toISOString(),
      location: 'Sala de Juntas Virtual (Vento Office)',
    },
    {
      id: 'demo-cal-2',
      summary: 'Revisión de Casos Escalados · Motos Tornado 250',
      startIso: laterStart.toISOString(),
      endIso: laterEnd.toISOString(),
      location: 'Célula Operativa',
    },
  ];
}
