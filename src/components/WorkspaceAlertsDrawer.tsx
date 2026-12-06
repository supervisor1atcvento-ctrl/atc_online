import React from 'react';
import {
  BellOff,
  CalendarClock,
  ExternalLink,
  Mail,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { CalendarAlertEvent, GmailAlertItem } from '../shared/types.ts';

interface WorkspaceAlertsDrawerProps {
  isAtAssignedStation: boolean;
  assignedStation: string | null;
  currentStation: string | null;
  isConnected: boolean;
  hasGoogleToken: boolean;
  demoMode: boolean;
  onToggleDemoMode: (v: boolean) => void;
  onConnectGoogle: () => void;
  onDisconnectGoogle: () => void;
  onRefresh: () => void;
  emails: GmailAlertItem[];
  events: CalendarAlertEvent[];
  loading: boolean;
  error: string | null;
  lastSyncedAt: string | null;
  onClose: () => void;
}

export const WorkspaceAlertsDrawer: React.FC<WorkspaceAlertsDrawerProps> = ({
  isAtAssignedStation,
  assignedStation,
  currentStation,
  isConnected,
  hasGoogleToken,
  demoMode,
  onToggleDemoMode,
  onConnectGoogle,
  onDisconnectGoogle,
  onRefresh,
  emails,
  events,
  loading,
  error,
  lastSyncedAt,
  onClose,
}) => {
  return (
    <aside className="w-full sm:w-96 bg-[#131922] border-l border-slate-800 flex flex-col h-full shrink-0">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">Alertas Google Workspace</h2>
          <p className="text-[11px] text-slate-400">Gmail no leídos y Agenda de hoy</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar alertas"
          className="p-1 text-slate-400 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Station Gate Banner */}
      <div
        className={`mx-3 mt-3 p-3 rounded-lg border text-xs ${
          isAtAssignedStation
            ? 'bg-emerald-950/35 border-emerald-800/70 text-emerald-200'
            : 'bg-amber-950/40 border-amber-800/70 text-amber-200'
        }`}
      >
        {isAtAssignedStation ? (
          <div className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                Alertas activas en tu estación ({assignedStation})
              </p>
              <p className="text-[11px] text-emerald-300/80 mt-0.5">
                Recibirás notificaciones en vivo mientras permanezcas en tu lugar asignado.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-2">
            <BellOff className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Alertas pausadas fuera de estación</p>
              <p className="text-[11px] text-amber-200/80 mt-0.5">
                {assignedStation
                  ? `Siéntate en tu lugar asignado (${assignedStation}) para activar Gmail y Calendar. Ubicación actual: ${currentStation || 'Pasillo / Área común'}.`
                  : 'No tienes una estación asignada aún. Solicita una a tu Supervisor.'}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Google Connection / Demo Controls */}
      <div className="p-3 border-b border-slate-800 space-y-2.5">
        {!hasGoogleToken ? (
          <button
            type="button"
            onClick={onConnectGoogle}
            className="w-full h-10 px-3 bg-white hover:bg-slate-100 text-[#1F1F1F] rounded-md border border-[#747775] text-xs font-medium flex items-center justify-center gap-2.5 transition-colors shadow-sm"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            <span>Sign in with Google</span>
          </button>
        ) : (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-emerald-400 font-medium">Google Workspace conectado</span>
            <button
              type="button"
              onClick={onDisconnectGoogle}
              className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[11px]"
            >
              Desvincular
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={demoMode}
              onChange={(e) => onToggleDemoMode(e.target.checked)}
              className="accent-[#FF5500]"
            />
            <span>Modo Demo local (simular alertas)</span>
          </label>
          {isConnected && isAtAssignedStation && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded flex items-center gap-1"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              <span>Sincronizar</span>
            </button>
          )}
        </div>
        {lastSyncedAt && isAtAssignedStation && (
          <p className="text-[10px] text-slate-500 font-mono">
            Última consulta: {new Date(lastSyncedAt).toLocaleTimeString()}
          </p>
        )}
      </div>

      {error && (
        <div className="mx-3 mt-3 p-2.5 bg-red-950/60 border border-red-800 rounded-lg text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Alerts Lists */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {!isConnected ? (
          <p className="text-xs text-slate-500 text-center py-8">
            Conecta tu cuenta de Google o activa el Modo Demo para recibir avisos de Gmail y Calendar en tu estación.
          </p>
        ) : !isAtAssignedStation ? (
          <p className="text-xs text-slate-500 text-center py-8">
            Vista pausada por privacidad mientras estás fuera de tu lugar asignado.
          </p>
        ) : (
          <>
            <section className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span className="flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-sky-400" />
                  <span>Próximas Juntas (Calendar)</span>
                </span>
                <span className="font-mono text-slate-400">{events.length}</span>
              </div>
              {events.length === 0 ? (
                <p className="text-[11px] text-slate-500">Sin eventos próximos hoy.</p>
              ) : (
                events.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-2.5 bg-[#0F141B] border border-slate-800 rounded-lg text-xs space-y-1"
                  >
                    <p className="font-semibold text-white">{ev.summary}</p>
                    <p className="text-[11px] font-mono text-sky-300">
                      {new Date(ev.startIso).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      -{' '}
                      {new Date(ev.endIso).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                    {ev.location && <p className="text-[11px] text-slate-400">{ev.location}</p>}
                    {ev.hangoutLink && (
                      <a
                        href={ev.hangoutLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-[#FF5500] hover:underline"
                      >
                        <span>Abrir Meet</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))
              )}
            </section>

            <section className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span className="flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#FF5500]" />
                  <span>Correos No Leídos (Gmail)</span>
                </span>
                <span className="font-mono text-slate-400">{emails.length}</span>
              </div>
              {emails.length === 0 ? (
                <p className="text-[11px] text-slate-500">Bandeja sin mensajes no leídos.</p>
              ) : (
                emails.map((m) => (
                  <div
                    key={m.id}
                    className="p-2.5 bg-[#0F141B] border border-slate-800 rounded-lg text-xs space-y-1"
                  >
                    <p className="font-semibold text-white leading-snug">{m.subject}</p>
                    <p className="text-[11px] text-[#FF8A4C] truncate">{m.from}</p>
                    {m.snippet && (
                      <p className="text-[11px] text-slate-400 line-clamp-2">{m.snippet}</p>
                    )}
                  </div>
                ))
              )}
            </section>
          </>
        )}
      </div>
    </aside>
  );
};
