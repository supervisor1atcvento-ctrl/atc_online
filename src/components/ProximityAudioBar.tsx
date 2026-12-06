import React from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  Crosshair,
  ZoomIn,
  ZoomOut,
  Radio,
} from 'lucide-react';
import { NearbyPeerInfo } from '../hooks/useProximityVoice.ts';

interface ProximityAudioBarProps {
  isVoiceJoined: boolean;
  isMicEnabled: boolean;
  voiceVolume: number;
  setVoiceVolume: (v: number) => void;
  nearbyPeers: NearbyPeerInfo[];
  micError: string | null;
  onToggleMic: () => void;
  onEnableListen: () => void;
  onLeaveVoice: () => void;
  showProximityRing: boolean;
  setShowProximityRing: (v: boolean) => void;
  musicError: string | null;
  onCenterCamera: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
}

export const ProximityAudioBar: React.FC<ProximityAudioBarProps> = ({
  isVoiceJoined,
  isMicEnabled,
  voiceVolume,
  setVoiceVolume,
  nearbyPeers,
  micError,
  onToggleMic,
  onEnableListen,
  onLeaveVoice,
  showProximityRing,
  setShowProximityRing,
  musicError,
  onCenterCamera,
  onZoomIn,
  onZoomOut,
}) => {
  return (
    <div className="px-4 py-2.5 bg-[#14171D] border-t border-slate-800 flex flex-wrap items-center justify-between gap-4 shrink-0">
      {/* Proximity Voice Controls (<= 2 tiles) */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onToggleMic}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            isMicEnabled
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
          }`}
        >
          {isMicEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
          <span>{isMicEnabled ? 'Micrófono Activo' : 'Activar Micrófono'}</span>
        </button>

        {!isVoiceJoined ? (
          <button
            type="button"
            onClick={onEnableListen}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Solo Escuchar</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onLeaveVoice}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-red-900/60 text-slate-300 whitespace-nowrap"
          >
            Desconectar Voz
          </button>
        )}

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Volume2 className="w-3.5 h-3.5 text-slate-400" />
          <span className="hidden md:inline">Voz</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={voiceVolume}
            onChange={(e) => setVoiceVolume(Number(e.target.value))}
            aria-label="Volumen de voz por proximidad"
            className="w-20 accent-emerald-500"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowProximityRing(!showProximityRing)}
          className={`px-2.5 py-1 rounded-md text-xs border transition-colors whitespace-nowrap ${
            showProximityRing
              ? 'border-emerald-600/60 text-emerald-300 bg-emerald-950/30'
              : 'border-slate-700 text-slate-400 hover:text-slate-200'
          }`}
        >
          Radio &le;2 bloques
        </button>

        <span className="text-xs text-slate-400 tabular-nums">
          {nearbyPeers.length === 0
            ? 'Sin compañeros cercanos'
            : `${nearbyPeers.length} en rango: ${nearbyPeers
                .map((p) => `${p.displayName} (${p.distance}b)`)
                .join(', ')}`}
        </span>

        {micError && <span className="text-xs text-amber-400">{micError}</span>}
        {musicError && <span className="text-xs text-amber-400">{musicError}</span>}
      </div>

      {/* Camera Controls */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onCenterCamera}
          title="Centrar en mi avatar"
          className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1"
        >
          <Crosshair className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Centrar</span>
        </button>
        <button
          type="button"
          onClick={onZoomOut}
          title="Alejar zoom"
          className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onZoomIn}
          title="Acercar zoom"
          className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
