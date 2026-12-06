import React from 'react';
import { Bell, LogOut, Music, Volume2, VolumeX } from 'lucide-react';
import {
  AdherenceStatus,
  canViewHeadcount,
  isAdminRole,
  OnlineAvatar,
  YouTubeMusicState,
  ZoneId,
} from '../shared/types.ts';
import { ZONE_META } from '../shared/officeMap.ts';

export type ActiveDrawer =
  | 'none'
  | 'chat'
  | 'rewards'
  | 'profile'
  | 'alerts'
  | 'headcount'
  | 'admin';

interface TopHudBarProps {
  selfAvatar: OnlineAvatar | undefined;
  onlineCount: number;
  activeDrawer: ActiveDrawer;
  unreadPrivateCount: number;
  alertCount: number;
  isAtAssignedStation: boolean;
  onSelectDrawer: (drawer: ActiveDrawer) => void;
  onLogout: () => void;
  musicState: YouTubeMusicState;
  musicVolume: number;
  setMusicVolume: (v: number) => void;
  isMusicMuted: boolean;
  setIsMusicMuted: (v: boolean) => void;
  autoplayBlocked: boolean;
  onUnlockMusic: () => void;
}

const STATUS_LABEL: Record<AdherenceStatus, string> = {
  WORKING: 'Trabajando',
  OUT_OF_STATION: 'Fuera de lugar',
  MEETING: 'Sala de Juntas',
  BREAK: 'Comedor',
  RESTROOM: 'Baño',
  SHOWROOM: 'Showroom',
  AFK: 'AFK / Inactivo',
};

export const TopHudBar: React.FC<TopHudBarProps> = ({
  selfAvatar,
  onlineCount,
  activeDrawer,
  unreadPrivateCount,
  alertCount,
  isAtAssignedStation,
  onSelectDrawer,
  onLogout,
  musicState,
  musicVolume,
  setMusicVolume,
  isMusicMuted,
  setIsMusicMuted,
  autoplayBlocked,
  onUnlockMusic,
}) => {
  const zoneLabel = selfAvatar
    ? ZONE_META[selfAvatar.zone as ZoneId]?.shortLabel
    : 'Conectando';
  const statusLabel = selfAvatar ? STATUS_LABEL[selfAvatar.status] : 'Conectando';
  const canOpenAdmin = isAdminRole(selfAvatar?.role);
  const canOpenHeadcount = canViewHeadcount(selfAvatar?.role);

  return (
    <header className="h-14 px-4 md:px-5 bg-[#14171D] border-b border-slate-800 flex items-center justify-between gap-4 md:gap-6 shrink-0">
      {/* Zone 1: Brand Wordmark + Live Status */}
      <div className="flex items-center gap-3 min-w-0">
        <span className="font-display text-base md:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          Vento <span className="text-[#FF5500]">Virtual Office</span>
        </span>
        {selfAvatar && (
          <div className="hidden 2xl:flex items-center gap-2 text-xs text-slate-400 whitespace-nowrap">
            <span>{zoneLabel}</span>
            <span aria-hidden="true">·</span>
            <span
              className={`font-medium ${
                selfAvatar.status === 'WORKING'
                  ? 'text-emerald-400'
                  : selfAvatar.status === 'MEETING'
                  ? 'text-sky-400'
                  : selfAvatar.status === 'OUT_OF_STATION'
                  ? 'text-[#FF5500]'
                  : 'text-slate-200'
              }`}
            >
              {statusLabel}
              {selfAvatar.assignedStation ? ` (${selfAvatar.assignedStation})` : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{onlineCount}/37 en línea</span>
          </div>
        )}
      </div>

      {/* Zone 2: Clean Single-Line Navigation Links + Minimalist YouTube Audio Widget */}
      <div className="flex items-center gap-5 min-w-0">
        <nav className="flex items-center gap-4 text-xs md:text-sm font-medium overflow-x-auto">
          <button
            type="button"
            onClick={() => onSelectDrawer(activeDrawer === 'chat' ? 'none' : 'chat')}
            className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
              activeDrawer === 'chat'
                ? 'border-[#FF5500] text-white'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Chat{unreadPrivateCount > 0 ? ` (${unreadPrivateCount})` : ''}
          </button>

          <button
            type="button"
            onClick={() => onSelectDrawer(activeDrawer === 'rewards' ? 'none' : 'rewards')}
            className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
              activeDrawer === 'rewards'
                ? 'border-[#FF5500] text-white'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Canjes
          </button>

          <button
            type="button"
            onClick={() => onSelectDrawer(activeDrawer === 'profile' ? 'none' : 'profile')}
            className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
              activeDrawer === 'profile'
                ? 'border-[#FF5500] text-white'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Mi Ficha
          </button>

          <button
            type="button"
            onClick={() => onSelectDrawer(activeDrawer === 'alerts' ? 'none' : 'alerts')}
            className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeDrawer === 'alerts'
                ? 'border-[#FF5500] text-white'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Bell
              className={`w-3.5 h-3.5 ${
                isAtAssignedStation ? 'text-emerald-400' : 'text-slate-500'
              }`}
            />
            <span>
              Alertas{isAtAssignedStation && alertCount > 0 ? ` (${alertCount})` : ''}
            </span>
          </button>

          {canOpenHeadcount && !canOpenAdmin && (
            <button
              type="button"
              onClick={() => onSelectDrawer(activeDrawer === 'headcount' ? 'none' : 'headcount')}
              className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                activeDrawer === 'headcount'
                  ? 'border-[#FF5500] text-white'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              Headcount
            </button>
          )}

          {canOpenAdmin && (
            <button
              type="button"
              onClick={() => onSelectDrawer(activeDrawer === 'admin' ? 'none' : 'admin')}
              className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                activeDrawer === 'admin'
                  ? 'border-[#FF5500] text-white'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              Panel Admin
            </button>
          )}
        </nav>

        {/* Minimalist Top Bar YouTube Audio Control */}
        <div className="hidden xl:flex items-center gap-2 pl-4 border-l border-slate-800 text-xs text-slate-300">
          <Music
            className={`w-3.5 h-3.5 shrink-0 ${
              musicState.status === 'playing' ? 'text-[#FF5500]' : 'text-slate-500'
            }`}
          />
          <span className="max-w-[145px] truncate text-slate-200">
            {musicState.status === 'playing'
              ? musicState.title
              : musicState.status === 'paused'
              ? `Pausa · ${musicState.title}`
              : 'Sin música'}
          </span>

          {autoplayBlocked && musicState.status === 'playing' && (
            <button
              type="button"
              onClick={onUnlockMusic}
              className="px-2 py-0.5 bg-[#FF5500] hover:bg-[#E04B00] text-white rounded text-[11px] font-semibold whitespace-nowrap shrink-0"
            >
              Activar Audio
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsMusicMuted(!isMusicMuted)}
            aria-label={isMusicMuted ? 'Activar música' : 'Silenciar música'}
            className="p-1 text-slate-400 hover:text-white shrink-0"
          >
            {isMusicMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-slate-500" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-slate-300" />
            )}
          </button>

          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={isMusicMuted ? 0 : musicVolume}
            onChange={(e) => {
              setIsMusicMuted(false);
              setMusicVolume(Number(e.target.value));
            }}
            aria-label="Volumen personal de música"
            className="w-16 accent-[#FF5500] shrink-0"
          />
        </div>
      </div>

      {/* Zone 3: Balance & Primary Exit Action */}
      <div className="flex items-center gap-3 shrink-0">
        {selfAvatar && (
          <div className="hidden sm:flex items-center gap-2.5 text-xs text-slate-300 whitespace-nowrap">
            <span className="font-mono tabular-nums font-semibold text-[#FF5500]">
              {selfAvatar.ventoCoins} VC
            </span>
            <span aria-hidden="true" className="text-slate-600">
              /
            </span>
            <span className="truncate max-w-[130px]">{selfAvatar.displayName}</span>
          </div>
        )}
        <button
          type="button"
          onClick={onLogout}
          className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Salir</span>
        </button>
      </div>
    </header>
  );
};
