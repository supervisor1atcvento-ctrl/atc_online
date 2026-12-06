import React, { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw, Search, Users, X } from 'lucide-react';
import type { HeadcountRow, UserRole } from '../shared/types.ts';

interface HeadcountModalProps {
  token: string;
  onClose: () => void;
}

export const HeadcountModal: React.FC<HeadcountModalProps> = ({ token, onClose }) => {
  const [rows, setRows] = useState<HeadcountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');

  const loadHeadcount = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/headcount', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (Array.isArray(data?.headcount)) {
        setRows(data.headcount);
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadHeadcount();
  }, [loadHeadcount]);

  const handleExportCsv = async () => {
    const res = await fetch('/api/headcount/export', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `headcount_atc_vento_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const filtered = rows.filter((r) => {
    if (roleFilter !== 'ALL' && r.role !== roleFilter) return false;
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return (
      r.email.toLowerCase().includes(q) ||
      r.fullName.toLowerCase().includes(q) ||
      (r.assignedStation || '').toLowerCase().includes(q) ||
      (r.phone || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-6xl max-h-[88vh] bg-[#14171D] border border-slate-700 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Users className="w-5 h-5 text-[#FF5500]" />
            <div>
              <h2 className="text-lg font-bold text-white">Headcount ATC · Vento Motocicletas</h2>
              <p className="text-xs text-slate-400">
                Directorio consolidado de los 37 integrantes autorizados ({rows.filter((r) => r.isActivated).length}/37 activados)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadHeadcount}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 rounded-lg flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-1.5 bg-[#FF5500] hover:bg-[#E04B00] text-xs font-semibold text-white rounded-lg flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Headcount CSV</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar Headcount"
              className="p-1.5 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search & Role Filters */}
        <div className="px-6 py-3 border-b border-slate-800 bg-[#0D0F12] flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre, correo, estación o teléfono..."
              className="w-full pl-8 pr-3 py-1.5 bg-[#14171D] border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#FF5500]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5 text-xs">
            {(['ALL', 'ASESOR', 'SUPERVISOR', 'ANALISTA', 'CAPTURISTA', 'COORDINADOR'] as const).map(
              (r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    roleFilter === r
                      ? 'bg-[#FF5500] text-white'
                      : 'bg-[#14171D] border border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {r === 'ALL' ? 'Todos (37)' : r}
                </button>
              )
            )}
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-auto p-6">
          <div className="border border-slate-800 rounded-lg overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#0D0F12] text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Nombre Completo</th>
                  <th className="py-3 px-3 font-semibold">Correo Institucional / Gmail</th>
                  <th className="py-3 px-3 font-semibold">Rol</th>
                  <th className="py-3 px-3 font-semibold">Estación</th>
                  <th className="py-3 px-3 font-semibold">Cumpleaños</th>
                  <th className="py-3 px-3 font-semibold">Teléfono</th>
                  <th className="py-3 px-3 font-semibold text-right">VC</th>
                  <th className="py-3 px-4 font-semibold text-right">Cuenta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      Cargando plantilla ATC...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      Sin coincidencias con los filtros actuales.
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 px-4 font-medium text-white">{r.fullName}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-300">{r.email}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-200">{r.role}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-[#FF8A4C]">
                        {r.assignedStation || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-300">
                        {r.birthday || 'Pendiente'}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-300">
                        {r.phone || 'Pendiente'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#FF5500] font-semibold">
                        {r.ventoCoins}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <span
                          className={`text-[11px] font-medium ${
                            r.isActivated ? 'text-emerald-400' : 'text-slate-500'
                          }`}
                        >
                          {r.isActivated ? 'Activa' : 'Sin activar'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
