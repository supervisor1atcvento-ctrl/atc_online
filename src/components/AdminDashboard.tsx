import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Check,
  Coins,
  Download,
  MapPin,
  Pause,
  Play,
  Plus,
  RefreshCw,
  SkipForward,
  Square,
  Trash2,
  Users,
  X,
  XCircle,
  Youtube,
} from 'lucide-react';
import type {
  AdherenceSummaryRow,
  HeadcountRow,
  RedemptionStatus,
  RewardCategory,
  RewardItem,
  RewardRedemption,
  StationAssignment,
  YouTubeMusicState,
} from '../shared/types.ts';

interface AdminDashboardProps {
  token: string;
  musicState: YouTubeMusicState;
  stations: StationAssignment[];
  onControlMusic: (payload: {
    action: 'play' | 'pause' | 'stop' | 'enqueue' | 'next' | 'seek';
    url?: string;
    title?: string;
    seekSec?: number;
  }) => void;
  onStationsChanged: (stations: StationAssignment[]) => void;
  onClose: () => void;
}

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  token,
  musicState,
  stations,
  onControlMusic,
  onStationsChanged,
  onClose,
}) => {
  const [tab, setTab] = useState<'adherence' | 'stations' | 'headcount' | 'rewards' | 'music'>(
    'adherence'
  );
  const [rows, setRows] = useState<AdherenceSummaryRow[]>([]);
  const [headcount, setHeadcount] = useState<HeadcountRow[]>([]);
  const [rewards, setRewards] = useState<RewardItem[]>([]);
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>([]);
  const [loading, setLoading] = useState(true);

  // VentoCoins bonus
  const [bonusUserId, setBonusUserId] = useState('');
  const [bonusAmount, setBonusAmount] = useState('50');
  const [bonusMsg, setBonusMsg] = useState<string | null>(null);

  // Station assignment
  const [selectedStation, setSelectedStation] = useState('A1-01');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [stationFeedback, setStationFeedback] = useState<string | null>(null);
  const [cellFilter, setCellFilter] = useState<
    'ALL' | 'CELULA_1' | 'CELULA_2' | 'STAFF_ATC' | 'COORDINADOR'
  >('ALL');

  // Rewards catalog management
  const [newRewardName, setNewRewardName] = useState('');
  const [newRewardDesc, setNewRewardDesc] = useState('');
  const [newRewardCat, setNewRewardCat] = useState<RewardCategory>('BENEFICIO');
  const [newRewardCost, setNewRewardCost] = useState('100');
  const [rewardFeedback, setRewardFeedback] = useState<string | null>(null);

  // YouTube Audio Player
  const [ytUrl, setYtUrl] = useState('');
  const [ytTitle, setYtTitle] = useState('');

  const loadAllAdminData = useCallback(async () => {
    try {
      const [adhRes, hcRes, rewRes, redRes] = await Promise.all([
        fetch('/api/admin/adherence', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/headcount', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/rewards?all=1', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/admin/redemptions', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      const adhData = await adhRes.json();
      const hcData = await hcRes.json();
      const rewData = await rewRes.json();
      const redData = await redRes.json();

      if (Array.isArray(adhData?.rows)) {
        setRows(adhData.rows);
        if (!bonusUserId && adhData.rows.length > 0) {
          setBonusUserId(adhData.rows[0].userId);
          setSelectedUserId(adhData.rows[0].userId);
        }
      }
      if (Array.isArray(adhData?.stations)) {
        onStationsChanged(adhData.stations);
      }
      if (Array.isArray(hcData?.headcount)) setHeadcount(hcData.headcount);
      if (Array.isArray(rewData?.rewards)) setRewards(rewData.rewards);
      if (Array.isArray(redData?.redemptions)) setRedemptions(redData.redemptions);
    } finally {
      setLoading(false);
    }
  }, [bonusUserId, onStationsChanged, token]);

  useEffect(() => {
    loadAllAdminData();
    const timer = window.setInterval(loadAllAdminData, 6000);
    return () => window.clearInterval(timer);
  }, [loadAllAdminData]);

  const handleGrantCoins = async (e: React.FormEvent) => {
    e.preventDefault();
    setBonusMsg(null);
    const res = await fetch('/api/admin/coins', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ userId: bonusUserId, amount: Number(bonusAmount) }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBonusMsg(data?.error || 'Error al asignar VentoCoins');
      return;
    }
    setBonusMsg(`Saldo actualizado a ${data.ventoCoins} VC`);
    loadAllAdminData();
  };

  const handleAssignStation = async (stationCode: string, userId: string | null) => {
    setStationFeedback(null);
    const res = await fetch('/api/admin/stations/assign', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ stationCode, userId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStationFeedback(data?.error || 'No se pudo asignar la estación');
      return;
    }
    if (Array.isArray(data?.stations)) {
      onStationsChanged(data.stations);
    }
    setStationFeedback(
      userId
        ? `Estación ${stationCode} asignada correctamente`
        : `Estación ${stationCode} liberada`
    );
    loadAllAdminData();
  };

  const handleCreateReward = async (e: React.FormEvent) => {
    e.preventDefault();
    setRewardFeedback(null);
    const res = await fetch('/api/admin/rewards', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name: newRewardName,
        description: newRewardDesc,
        category: newRewardCat,
        cost: Number(newRewardCost) || 50,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setRewardFeedback(data?.error || 'Error al crear beneficio');
      return;
    }
    setNewRewardName('');
    setNewRewardDesc('');
    setRewardFeedback(`Beneficio "${data.reward.name}" agregado al catálogo`);
    loadAllAdminData();
  };

  const handleToggleRewardActive = async (item: RewardItem) => {
    await fetch(`/api/admin/rewards/${item.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ isActive: !item.isActive }),
    });
    loadAllAdminData();
  };

  const handleDeleteReward = async (id: string) => {
    await fetch(`/api/admin/rewards/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    loadAllAdminData();
  };

  const handleUpdateRedemption = async (
    id: string,
    status: RedemptionStatus,
    adminNote = ''
  ) => {
    await fetch(`/api/admin/redemptions/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status, adminNote }),
    });
    loadAllAdminData();
  };

  const handleExportCsv = async (endpoint: string, filename: string) => {
    const res = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const visibleStations = stations.filter(
    (s) => cellFilter === 'ALL' || s.cellGroup === cellFilter
  );
  const pendingCount = redemptions.filter((r) => r.status === 'PENDING').length;

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-6xl max-h-[92vh] bg-[#14171D] border border-slate-700 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white">
              Panel Administrativo · Supervisores y Coordinador ATC
            </h2>
            <p className="text-xs text-slate-400">
              Control de adherencia, 37 posiciones asignables, Headcount ATC, canjes de VentoCoins y radio YouTube
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadAllAdminData}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 rounded-lg flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleExportCsv(
                  '/api/admin/adherence/export',
                  `adherencia_vento_${new Date().toISOString().slice(0, 10)}.csv`
                )
              }
              className="px-3 py-1.5 bg-[#FF5500] hover:bg-[#E04B00] text-xs font-semibold text-white rounded-lg flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV Adherencia</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar panel de administrador"
              className="p-1.5 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="px-6 pt-3 border-b border-slate-800 flex gap-5 bg-[#0D0F12] text-xs font-semibold overflow-x-auto">
          {(
            [
              { id: 'adherence', label: 'Adherencia y VentoCoins' },
              { id: 'stations', label: 'Estaciones (37 Lugares)' },
              { id: 'headcount', label: 'Headcount ATC' },
              {
                id: 'rewards',
                label: `Canjes y Beneficios${pendingCount > 0 ? ` (${pendingCount})` : ''}`,
              },
              { id: 'music', label: 'Música YouTube' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`pb-3 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'border-[#FF5500] text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {tab === 'adherence' && (
            <>
              <form
                onSubmit={handleGrantCoins}
                className="p-4 bg-[#0D0F12] border border-slate-800 rounded-lg flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Coins className="w-4 h-4 text-[#FF5500]" />
                  <span>Asignar Bono de VentoCoins</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
                  <select
                    value={bonusUserId}
                    onChange={(e) => setBonusUserId(e.target.value)}
                    className="px-3 py-2 bg-[#14171D] border border-slate-700 rounded-lg text-xs text-white min-w-[240px]"
                  >
                    {rows.map((r) => (
                      <option key={r.userId} value={r.userId}>
                        {r.displayName} ({r.email}) · {r.ventoCoins} VC
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    value={bonusAmount}
                    onChange={(e) => setBonusAmount(e.target.value)}
                    min={-5000}
                    max={5000}
                    className="w-24 px-3 py-2 bg-[#14171D] border border-slate-700 rounded-lg text-xs font-mono tabular-nums text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#FF5500] hover:bg-[#E04B00] text-white text-xs font-semibold rounded-lg"
                  >
                    Aplicar Bono
                  </button>
                </div>
                {bonusMsg && (
                  <span className="w-full text-right text-xs text-emerald-400">{bonusMsg}</span>
                )}
              </form>

              <div className="border border-slate-800 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#0D0F12] text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Integrante</th>
                        <th className="py-3 px-3 font-semibold">Estación</th>
                        <th className="py-3 px-3 font-semibold">Estado Vivo</th>
                        <th className="py-3 px-3 font-semibold text-right">Estación</th>
                        <th className="py-3 px-3 font-semibold text-right">Juntas</th>
                        <th className="py-3 px-3 font-semibold text-right">Pasillo</th>
                        <th className="py-3 px-3 font-semibold text-right">Comedor</th>
                        <th className="py-3 px-3 font-semibold text-right">Baño</th>
                        <th className="py-3 px-3 font-semibold text-right">Showroom</th>
                        <th className="py-3 px-3 font-semibold text-right">AFK</th>
                        <th className="py-3 px-3 font-semibold text-right">Adherencia</th>
                        <th className="py-3 px-4 font-semibold text-right">VC</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {loading ? (
                        <tr>
                          <td colSpan={12} className="py-8 text-center text-slate-500">
                            Cargando métricas...
                          </td>
                        </tr>
                      ) : rows.length === 0 ? (
                        <tr>
                          <td colSpan={12} className="py-8 text-center text-slate-500">
                            Sin registros todavía.
                          </td>
                        </tr>
                      ) : (
                        rows.map((r) => {
                          const total =
                            r.workingSec +
                            r.outOfStationSec +
                            r.meetingSec +
                            r.breakSec +
                            r.restroomSec +
                            r.showroomSec +
                            r.afkSec;
                          const pct =
                            total > 0
                              ? Math.round(((r.workingSec + r.meetingSec) / total) * 100)
                              : 0;
                          const statusColor =
                            r.currentStatus === 'WORKING'
                              ? 'text-emerald-400'
                              : r.currentStatus === 'MEETING'
                              ? 'text-sky-400'
                              : r.currentStatus === 'OUT_OF_STATION'
                              ? 'text-[#FF5500]'
                              : r.currentStatus === 'BREAK'
                              ? 'text-amber-400'
                              : r.currentStatus === 'RESTROOM'
                              ? 'text-sky-300'
                              : r.currentStatus === 'AFK'
                              ? 'text-rose-400'
                              : 'text-slate-500';
                          return (
                            <tr key={r.userId} className="hover:bg-slate-800/30">
                              <td className="py-2.5 px-4">
                                <div className="font-medium text-white">{r.displayName}</div>
                                <div className="text-[11px] text-slate-500 font-mono">
                                  {r.email} · {r.role}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-slate-200">
                                {r.assignedStation || 'Sin asignar'}
                              </td>
                              <td className={`py-2.5 px-3 font-semibold ${statusColor}`}>
                                {r.currentStatus}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-300">
                                {formatDuration(r.workingSec)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-sky-300">
                                {formatDuration(r.meetingSec)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#FF8A4C]">
                                {formatDuration(r.outOfStationSec)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-300">
                                {formatDuration(r.breakSec)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-sky-200">
                                {formatDuration(r.restroomSec)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                                {formatDuration(r.showroomSec)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-300">
                                {formatDuration(r.afkSec)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-white">
                                {pct}%
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#FF5500]">
                                {r.ventoCoins}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {tab === 'stations' && (
            <div className="space-y-4">
              <div className="p-4 bg-[#0D0F12] border border-slate-800 rounded-lg flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <MapPin className="w-4 h-4 text-[#FF5500]" />
                  <span>Asignar / Reasignar Posición ATC</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedUserId}
                    onChange={(e) => setSelectedUserId(e.target.value)}
                    className="px-3 py-2 bg-[#14171D] border border-slate-700 rounded-lg text-xs text-white"
                  >
                    {rows.map((u) => (
                      <option key={u.userId} value={u.userId}>
                        {u.displayName} ({u.role}) {u.assignedStation ? `[${u.assignedStation}]` : ''}
                      </option>
                    ))}
                  </select>

                  <span className="text-xs text-slate-500">&rarr;</span>

                  <select
                    value={selectedStation}
                    onChange={(e) => setSelectedStation(e.target.value)}
                    className="px-3 py-2 bg-[#14171D] border border-slate-700 rounded-lg text-xs font-mono text-white"
                  >
                    {stations.map((s) => (
                      <option key={s.stationCode} value={s.stationCode}>
                        {s.stationCode} ({s.cellGroup}) {s.displayName ? `- ${s.displayName}` : '(Libre)'}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => handleAssignStation(selectedStation, selectedUserId || null)}
                    className="px-4 py-2 bg-[#FF5500] hover:bg-[#E04B00] text-white text-xs font-semibold rounded-lg"
                  >
                    Asignar Lugar
                  </button>
                </div>

                {stationFeedback && (
                  <p className="w-full text-xs text-emerald-400">{stationFeedback}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'ALL', label: 'Todas (37)' },
                    { id: 'CELULA_1', label: 'Célula Supervisor 1 (17)' },
                    { id: 'CELULA_2', label: 'Célula Supervisor 2 (17)' },
                    { id: 'STAFF_ATC', label: 'Analista y Capturista (2)' },
                    { id: 'COORDINADOR', label: 'Coordinador (1)' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCellFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                      cellFilter === f.id
                        ? 'bg-[#FF5500] text-white'
                        : 'bg-[#0D0F12] border border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {visibleStations.map((st) => (
                  <div
                    key={st.stationCode}
                    className="p-3 bg-[#0D0F12] border border-slate-800 rounded-lg flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums text-xs font-bold text-[#FF5500]">
                          {st.stationCode}
                        </span>
                        <span className="text-[11px] text-slate-500">{st.seatRole}</span>
                      </div>
                      <p className="text-xs text-slate-200 truncate mt-0.5">
                        {st.displayName
                          ? `${st.displayName} (${st.email})`
                          : 'Disponible'}
                      </p>
                    </div>
                    {st.userId ? (
                      <button
                        type="button"
                        onClick={() => handleAssignStation(st.stationCode, null)}
                        className="px-2.5 py-1 bg-slate-800 hover:bg-red-900/70 text-slate-300 text-[11px] rounded shrink-0"
                      >
                        Liberar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedUserId) handleAssignStation(st.stationCode, selectedUserId);
                        }}
                        className="px-2.5 py-1 bg-slate-800 hover:bg-[#FF5500] text-slate-200 hover:text-white text-[11px] rounded shrink-0"
                      >
                        Asignar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'headcount' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <Users className="w-4 h-4 text-[#FF5500]" />
                  <span>
                    Plantilla oficial ATC ({headcount.filter((h) => h.isActivated).length}/37 cuentas activas)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleExportCsv(
                      '/api/headcount/export',
                      `headcount_atc_vento_${new Date().toISOString().slice(0, 10)}.csv`
                    )
                  }
                  className="px-3 py-1.5 bg-[#FF5500] hover:bg-[#E04B00] text-xs font-semibold text-white rounded-lg flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar Headcount CSV</span>
                </button>
              </div>

              <div className="border border-slate-800 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#0D0F12] text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Nombre Completo</th>
                        <th className="py-3 px-3 font-semibold">Correo</th>
                        <th className="py-3 px-3 font-semibold">Rol</th>
                        <th className="py-3 px-3 font-semibold">Estación</th>
                        <th className="py-3 px-3 font-semibold">Cumpleaños</th>
                        <th className="py-3 px-3 font-semibold">Teléfono</th>
                        <th className="py-3 px-4 font-semibold text-right">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {headcount.map((h) => (
                        <tr key={h.id} className="hover:bg-slate-800/30">
                          <td className="py-2.5 px-4 font-medium text-white">{h.fullName}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-300">{h.email}</td>
                          <td className="py-2.5 px-3 text-slate-200">{h.role}</td>
                          <td className="py-2.5 px-3 font-mono text-[#FF8A4C]">
                            {h.assignedStation || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-300">
                            {h.birthday || 'Pendiente'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-300">
                            {h.phone || 'Pendiente'}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <span
                              className={
                                h.isActivated ? 'text-emerald-400 font-medium' : 'text-slate-500'
                              }
                            >
                              {h.isActivated ? 'Activa' : 'Sin activar'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'rewards' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Pending & History Redemptions */}
              <div className="lg:col-span-7 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">
                    Solicitudes de Canje de Asesores ({redemptions.length})
                  </h3>
                </div>

                {redemptions.length === 0 ? (
                  <p className="p-4 bg-[#0D0F12] border border-slate-800 rounded-lg text-xs text-slate-500">
                    No hay solicitudes de canje registradas todavía.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {redemptions.map((red) => {
                      const hasYouTubeLink =
                        red.note &&
                        (red.note.includes('youtube.com') || red.note.includes('youtu.be'));
                      return (
                        <div
                          key={red.id}
                          className="p-3.5 bg-[#0D0F12] border border-slate-800 rounded-lg space-y-2 text-xs"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <span className="font-semibold text-white">{red.rewardName}</span>
                              <p className="text-[11px] text-slate-400">
                                {red.userName} ({red.userEmail}) ·{' '}
                                <span className="font-mono text-[#FF5500]">{red.cost} VC</span>
                              </p>
                            </div>
                            <span
                              className={`font-mono text-[11px] font-semibold ${
                                red.status === 'PENDING'
                                  ? 'text-amber-400'
                                  : red.status === 'REJECTED'
                                  ? 'text-rose-400'
                                  : 'text-emerald-400'
                              }`}
                            >
                              {red.status}
                            </span>
                          </div>

                          {red.note && (
                            <p className="text-xs text-slate-200 bg-[#14171D] px-2.5 py-1.5 rounded border border-slate-800">
                              Nota: {red.note}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {red.status === 'PENDING' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateRedemption(
                                      red.id,
                                      'APPROVED',
                                      'Aprobado por supervisión'
                                    )
                                  }
                                  className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-600 text-white rounded text-[11px] font-medium flex items-center gap-1"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>Aprobar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateRedemption(
                                      red.id,
                                      'COMPLETED',
                                      'Beneficio aplicado'
                                    )
                                  }
                                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[11px] font-medium"
                                >
                                  Completar
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateRedemption(
                                      red.id,
                                      'REJECTED',
                                      'Rechazado · VC reembolsados'
                                    )
                                  }
                                  className="px-2.5 py-1 bg-rose-900/70 hover:bg-rose-800 text-rose-100 rounded text-[11px] font-medium flex items-center gap-1"
                                >
                                  <XCircle className="w-3 h-3" />
                                  <span>Rechazar (Reembolsar)</span>
                                </button>
                              </>
                            )}

                            {red.category === 'MUSICA' && hasYouTubeLink && (
                              <button
                                type="button"
                                onClick={() => {
                                  onControlMusic({
                                    action: 'play',
                                    url: red.note,
                                    title: `Pedido de ${red.userName}`,
                                  });
                                  handleUpdateRedemption(
                                    red.id,
                                    'COMPLETED',
                                    'Reproducida en la radio de la oficina'
                                  );
                                }}
                                className="px-2.5 py-1 bg-[#FF5500] hover:bg-[#E04B00] text-white rounded text-[11px] font-semibold flex items-center gap-1"
                              >
                                <Play className="w-3 h-3" />
                                <span>Reproducir en Radio</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right: Reward Catalog CRUD */}
              <div className="lg:col-span-5 space-y-4">
                <form
                  onSubmit={handleCreateReward}
                  className="p-4 bg-[#0D0F12] border border-slate-800 rounded-lg space-y-3"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <Award className="w-4 h-4 text-[#FF5500]" />
                    <span>Agregar Beneficio / Recompensa</span>
                  </div>

                  <input
                    type="text"
                    required
                    minLength={2}
                    value={newRewardName}
                    onChange={(e) => setNewRewardName(e.target.value)}
                    placeholder="Nombre (ej. Hora de comida extendida)"
                    className="w-full px-3 py-2 bg-[#14171D] border border-slate-700 rounded-lg text-xs text-white"
                  />

                  <textarea
                    value={newRewardDesc}
                    onChange={(e) => setNewRewardDesc(e.target.value)}
                    rows={2}
                    placeholder="Descripción o condiciones del canje..."
                    className="w-full px-3 py-2 bg-[#14171D] border border-slate-700 rounded-lg text-xs text-white"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newRewardCat}
                      onChange={(e) => setNewRewardCat(e.target.value as RewardCategory)}
                      className="px-3 py-2 bg-[#14171D] border border-slate-700 rounded-lg text-xs text-white"
                    >
                      <option value="BENEFICIO">Beneficio</option>
                      <option value="PERMISO">Permiso</option>
                      <option value="MUSICA">Música Radio</option>
                      <option value="ESPECIAL">Especial</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={newRewardCost}
                      onChange={(e) => setNewRewardCost(e.target.value)}
                      placeholder="Costo VC"
                      className="px-3 py-2 bg-[#14171D] border border-slate-700 rounded-lg text-xs font-mono text-white"
                    />
                  </div>

                  {rewardFeedback && <p className="text-xs text-emerald-400">{rewardFeedback}</p>}

                  <button
                    type="submit"
                    className="w-full py-2 bg-[#FF5500] hover:bg-[#E04B00] text-white text-xs font-semibold rounded-lg"
                  >
                    Publicar Beneficio
                  </button>
                </form>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-300">
                    Catálogo Actual ({rewards.length})
                  </h4>
                  {rewards.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 bg-[#0D0F12] border border-slate-800 rounded-lg flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p
                          className={`font-semibold truncate ${
                            item.isActive ? 'text-white' : 'text-slate-500 line-through'
                          }`}
                        >
                          {item.name}
                        </p>
                        <p className="text-[11px] text-slate-400 font-mono">
                          {item.category} · {item.cost} VC
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleRewardActive(item)}
                          className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[11px]"
                        >
                          {item.isActive ? 'Pausar' : 'Activar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteReward(item.id)}
                          aria-label={`Eliminar ${item.name}`}
                          className="p-1 text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'music' && (
            <div className="space-y-4 max-w-3xl">
              <div className="p-4 bg-[#0D0F12] border border-slate-800 rounded-lg space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Youtube className="w-5 h-5 text-[#FF5500]" />
                  <span>Reproductor YouTube Sincronizado (Solo Audio en Oficina)</span>
                </div>
                <p className="text-xs text-slate-400">
                  Pega cualquier enlace de YouTube (`youtube.com/watch?v=...` o `youtu.be/...`). El reproductor permanece oculto y sincroniza exactamente el segundo actual para toda la operación.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={ytUrl}
                    onChange={(e) => setYtUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="sm:col-span-2 px-3 py-2 bg-[#14171D] border border-slate-700 rounded-lg text-xs text-white"
                  />
                  <input
                    type="text"
                    value={ytTitle}
                    onChange={(e) => setYtTitle(e.target.value)}
                    placeholder="Título opcional"
                    className="px-3 py-2 bg-[#14171D] border border-slate-700 rounded-lg text-xs text-white"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onControlMusic({
                        action: 'play',
                        url: ytUrl.trim() || undefined,
                        title: ytTitle.trim() || undefined,
                      });
                    }}
                    className="px-3.5 py-2 bg-[#FF5500] hover:bg-[#E04B00] text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{ytUrl.trim() ? 'Reproducir URL' : 'Reanudar / Play'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onControlMusic({ action: 'pause' })}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg flex items-center gap-1.5"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pausar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onControlMusic({ action: 'stop' })}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg flex items-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Detener</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onControlMusic({ action: 'next' })}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg flex items-center gap-1.5"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>Siguiente ({musicState.queue.length})</span>
                  </button>

                  <button
                    type="button"
                    disabled={!ytUrl.trim()}
                    onClick={() => {
                      onControlMusic({
                        action: 'enqueue',
                        url: ytUrl.trim(),
                        title: ytTitle.trim() || undefined,
                      });
                      setYtUrl('');
                      setYtTitle('');
                    }}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-medium rounded-lg flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Agregar a Cola</span>
                  </button>
                </div>
              </div>

              <div className="p-4 bg-[#0D0F12] border border-slate-800 rounded-lg space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-300">
                  <span>
                    Reproducción actual:{' '}
                    <strong className="text-white">{musicState.title}</strong>
                  </span>
                  <span className="font-mono uppercase text-[#FF5500]">{musicState.status}</span>
                </div>
                {musicState.queue.length > 0 && (
                  <div className="pt-2 border-t border-slate-800 space-y-1">
                    <p className="text-slate-400 font-medium">En cola:</p>
                    {musicState.queue.map((q, i) => (
                      <div key={`${q.videoId}-${i}`} className="text-slate-300">
                        {i + 1}. {q.title} · agregado por {q.addedBy}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
