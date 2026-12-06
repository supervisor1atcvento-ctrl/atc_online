import React, { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Clock, Coins, Music, Send, X, XCircle } from 'lucide-react';
import type { RewardCategory, RewardItem, RewardRedemption } from '../shared/types.ts';

interface RewardsPanelProps {
  token: string;
  ventoCoins: number;
  onBalanceUpdated: (newBalance: number) => void;
  onClose: () => void;
}

const CATEGORY_LABEL: Record<RewardCategory, string> = {
  PERMISO: 'Permiso',
  MUSICA: 'Música Radio',
  BENEFICIO: 'Beneficio',
  ESPECIAL: 'Especial',
};

export const RewardsPanel: React.FC<RewardsPanelProps> = ({
  token,
  ventoCoins,
  onBalanceUpdated,
  onClose,
}) => {
  const [tab, setTab] = useState<'catalog' | 'mine'>('catalog');
  const [rewards, setRewards] = useState<RewardItem[]>([]);
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>([]);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [rRes, mRes] = await Promise.all([
        fetch('/api/rewards', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/redemptions/mine', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      const rData = await rRes.json();
      const mData = await mRes.json();
      if (Array.isArray(rData?.rewards)) setRewards(rData.rewards);
      if (Array.isArray(mData?.redemptions)) setRedemptions(mData.redemptions);
    } catch {
      setFeedback({ text: 'No se pudo cargar el catálogo de canjes', isError: true });
    }
  }, [token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRedeem = async (reward: RewardItem) => {
    setFeedback(null);
    setLoadingId(reward.id);
    try {
      const note = (notesById[reward.id] || '').trim();
      const res = await fetch('/api/redemptions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ rewardId: reward.id, note }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ text: data?.error || 'No se pudo procesar el canje', isError: true });
        return;
      }

      onBalanceUpdated(data.newBalance);
      setNotesById((prev) => ({ ...prev, [reward.id]: '' }));
      setFeedback({ text: `Solicitud enviada: ${reward.name}` });
      await loadData();
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <aside className="w-full sm:w-96 bg-[#131922] border-l border-slate-800 flex flex-col h-full shrink-0">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">Canjes de VentoCoins</h2>
          <p className="text-[11px] text-slate-400">
            Saldo disponible:{' '}
            <span className="font-mono tabular-nums text-[#FF5500] font-semibold">
              {ventoCoins} VC
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar canjes"
          className="p-1 text-slate-400 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-2 border-b border-slate-800 grid grid-cols-2 gap-1 bg-[#0F141B]">
        <button
          type="button"
          onClick={() => setTab('catalog')}
          className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
            tab === 'catalog' ? 'bg-[#FF5500] text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Beneficios ({rewards.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('mine')}
          className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
            tab === 'mine' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Mis Solicitudes ({redemptions.length})
        </button>
      </div>

      {feedback && (
        <div
          className={`mx-3 mt-3 px-3 py-2 rounded-lg text-xs border ${
            feedback.isError
              ? 'bg-red-950/60 border-red-800 text-red-200'
              : 'bg-emerald-950/50 border-emerald-800 text-emerald-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {tab === 'catalog' ? (
          rewards.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">
              No hay beneficios disponibles por el momento.
            </p>
          ) : (
            rewards.map((item) => {
              const canAfford = ventoCoins >= item.cost;
              const isMusic = item.category === 'MUSICA';
              return (
                <div
                  key={item.id}
                  className="p-3 bg-[#0F141B] border border-slate-800 rounded-lg space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
                        {isMusic ? (
                          <Music className="w-3 h-3 text-[#FF5500]" />
                        ) : (
                          <Award className="w-3 h-3 text-[#FF5500]" />
                        )}
                        {CATEGORY_LABEL[item.category]}
                      </span>
                      <h3 className="text-xs font-semibold text-white mt-0.5">{item.name}</h3>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-bold text-[#FF5500] shrink-0 flex items-center gap-1">
                      <Coins className="w-3 h-3" />
                      {item.cost} VC
                    </span>
                  </div>

                  {item.description && (
                    <p className="text-[11px] text-slate-400 leading-relaxed">{item.description}</p>
                  )}

                  <input
                    type="text"
                    value={notesById[item.id] || ''}
                    onChange={(e) =>
                      setNotesById((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder={
                      isMusic
                        ? 'Enlace de YouTube o nombre de canción...'
                        : 'Fecha, horario o nota para tu supervisor...'
                    }
                    maxLength={220}
                    className="w-full px-2.5 py-1.5 bg-[#14171D] border border-slate-700 rounded text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-[#FF5500]"
                  />

                  <button
                    type="button"
                    disabled={!canAfford || loadingId === item.id}
                    onClick={() => handleRedeem(item)}
                    className="w-full py-1.5 px-3 bg-[#FF5500] hover:bg-[#E04B00] disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold rounded-md transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3 h-3" />
                    <span>
                      {loadingId === item.id
                        ? 'Enviando...'
                        : canAfford
                        ? 'Canjear y Enviar Solicitud'
                        : `Te faltan ${item.cost - ventoCoins} VC`}
                    </span>
                  </button>
                </div>
              );
            })
          )
        ) : redemptions.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-8">
            Aún no has realizado solicitudes de canje.
          </p>
        ) : (
          redemptions.map((red) => {
            const statusColor =
              red.status === 'APPROVED' || red.status === 'COMPLETED'
                ? 'text-emerald-400'
                : red.status === 'REJECTED'
                ? 'text-rose-400'
                : 'text-amber-400';
            const statusLabel =
              red.status === 'PENDING'
                ? 'Pendiente'
                : red.status === 'APPROVED'
                ? 'Aprobado'
                : red.status === 'COMPLETED'
                ? 'Completado'
                : 'Rechazado (VC devueltos)';
            return (
              <div
                key={red.id}
                className="p-3 bg-[#0F141B] border border-slate-800 rounded-lg space-y-1.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-white">{red.rewardName}</span>
                  <span className="font-mono tabular-nums text-[#FF5500] shrink-0">
                    {red.cost} VC
                  </span>
                </div>
                <div className={`flex items-center gap-1.5 text-[11px] font-medium ${statusColor}`}>
                  {red.status === 'PENDING' ? (
                    <Clock className="w-3 h-3" />
                  ) : red.status === 'REJECTED' ? (
                    <XCircle className="w-3 h-3" />
                  ) : (
                    <CheckCircle2 className="w-3 h-3" />
                  )}
                  <span>{statusLabel}</span>
                </div>
                {red.note && <p className="text-[11px] text-slate-300">Nota: {red.note}</p>}
                {red.adminNote && (
                  <p className="text-[11px] text-slate-400">Respuesta admin: {red.adminNote}</p>
                )}
                <p className="text-[10px] text-slate-500 font-mono tabular-nums">
                  {new Date(red.createdAt).toLocaleString()}
                </p>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
