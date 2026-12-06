import { useCallback, useEffect, useRef, useState } from 'react';
import type { CalendarAlertEvent, GmailAlertItem } from '../shared/types.ts';
import {
  fetchUnreadGmailAlerts,
  fetchUpcomingCalendarEvents,
  getDemoCalendarEvents,
  getDemoGmailAlerts,
} from '../lib/googleWorkspace.ts';

interface UseWorkspaceAlertsParams {
  isAtAssignedStation: boolean;
  googleAccessToken: string | null;
  demoMode: boolean;
  userEmail: string;
  onAlertToast: (message: string) => void;
}

export function useWorkspaceAlerts({
  isAtAssignedStation,
  googleAccessToken,
  demoMode,
  userEmail,
  onAlertToast,
}: UseWorkspaceAlertsParams) {
  const [emails, setEmails] = useState<GmailAlertItem[]>([]);
  const [events, setEvents] = useState<CalendarAlertEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const seenEmailIdsRef = useRef<Set<string>>(new Set());
  const notifiedEventIdsRef = useRef<Set<string>>(new Set());
  const initialSyncDoneRef = useRef(false);

  const isConnected = Boolean(googleAccessToken) || demoMode;

  const refreshNow = useCallback(async () => {
    // Strictly active ONLY when the user is seated at their assigned workstation
    if (!isAtAssignedStation || !isConnected) {
      return;
    }

    setLoading(true);
    setError(null);
    try {
      let nextEmails: GmailAlertItem[] = [];
      let nextEvents: CalendarAlertEvent[] = [];

      if (googleAccessToken) {
        [nextEmails, nextEvents] = await Promise.all([
          fetchUnreadGmailAlerts(googleAccessToken),
          fetchUpcomingCalendarEvents(googleAccessToken),
        ]);
      } else if (demoMode) {
        nextEmails = getDemoGmailAlerts(userEmail);
        nextEvents = getDemoCalendarEvents();
      }

      setEmails(nextEmails);
      setEvents(nextEvents);
      setLastSyncedAt(new Date().toISOString());

      // Emit real-time popup notifications ONLY while seated at assigned station
      for (const mail of nextEmails) {
        if (!seenEmailIdsRef.current.has(mail.id)) {
          seenEmailIdsRef.current.add(mail.id);
          if (initialSyncDoneRef.current || demoMode) {
            onAlertToast(`Gmail nuevo: ${mail.subject}`);
          }
        }
      }

      const nowMs = Date.now();
      for (const ev of nextEvents) {
        const startMs = new Date(ev.startIso).getTime();
        const minsLeft = Math.round((startMs - nowMs) / 60000);
        if (minsLeft >= -2 && minsLeft <= 15 && !notifiedEventIdsRef.current.has(ev.id)) {
          notifiedEventIdsRef.current.add(ev.id);
          onAlertToast(
            minsLeft <= 0
              ? `Calendar ahora: ${ev.summary}`
              : `Calendar en ${minsLeft} min: ${ev.summary}`
          );
        }
      }

      initialSyncDoneRef.current = true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al consultar Google Workspace';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [demoMode, googleAccessToken, isAtAssignedStation, isConnected, onAlertToast, userEmail]);

  useEffect(() => {
    if (!isAtAssignedStation || !isConnected) return;
    refreshNow();
    const timer = window.setInterval(refreshNow, 45_000);
    return () => window.clearInterval(timer);
  }, [isAtAssignedStation, isConnected, refreshNow]);

  const activeAlertCount = isAtAssignedStation ? emails.length + events.length : 0;

  return {
    emails,
    events,
    loading,
    error,
    lastSyncedAt,
    isConnected,
    activeAlertCount,
    refreshNow,
  };
}
