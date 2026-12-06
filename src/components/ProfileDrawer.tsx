import React, { useState } from 'react';
import { Calendar, Mail, MapPin, Phone, Save, Shield, UserCheck, X } from 'lucide-react';
import type { AvatarConfig, PublicUser } from '../shared/types.ts';

interface ProfileDrawerProps {
  token: string;
  user: PublicUser;
  onUserUpdated: (updated: PublicUser) => void;
  onUpdateAvatarAppearance: (avatar: AvatarConfig) => void;
  onClose: () => void;
}

const SHIRT_COLORS = ['#FF5500', '#111827', '#F8FAFC', '#2563EB', '#059669', '#475569'];
const SKIN_COLORS = ['#F3D2C1', '#E5B89B', '#C68B59', '#8D5524'];
const HAIR_COLORS = ['#0F172A', '#451A03', '#92400E', '#CBD5E1'];

export const ProfileDrawer: React.FC<ProfileDrawerProps> = ({
  token,
  user,
  onUserUpdated,
  onUpdateAvatarAppearance,
  onClose,
}) => {
  const [fullName, setFullName] = useState(user.fullName || user.displayName);
  const [birthday, setBirthday] = useState(user.birthday || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [avatar, setAvatar] = useState<AvatarConfig>(user.avatar);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const res = await fetch('/api/me/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ fullName, birthday, phone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ text: data?.error || 'No se pudo actualizar tu ficha', isError: true });
        return;
      }
      onUserUpdated(data.user);
      setFeedback({ text: 'Ficha personal guardada en Headcount ATC' });
    } catch {
      setFeedback({ text: 'Error de red al guardar ficha', isError: true });
    } finally {
      setSaving(false);
    }
  };

  const applyAvatar = (next: AvatarConfig) => {
    setAvatar(next);
    onUpdateAvatarAppearance(next);
    onUserUpdated({ ...user, avatar: next });
  };

  return (
    <aside className="w-full sm:w-96 bg-[#131922] border-l border-slate-800 flex flex-col h-full shrink-0">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">Mi Ficha ATC</h2>
          <p className="text-[11px] text-slate-400">Datos personales y apariencia en oficina</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar ficha personal"
          className="p-1 text-slate-400 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Read-only Role & Assigned Workstation Summary */}
        <div className="p-3 bg-[#0F141B] border border-slate-800 rounded-lg space-y-2 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <Mail className="w-3.5 h-3.5 text-[#FF5500] shrink-0" />
            <span className="truncate font-mono">{user.email}</span>
          </div>
          <div className="flex items-center justify-between text-slate-300">
            <span className="flex items-center gap-2">
              <Shield className="w-3.5 h-3.5 text-[#FF5500]" />
              Rol: <strong className="text-white">{user.role}</strong>
            </span>
            <span className="flex items-center gap-1.5 font-mono tabular-nums text-emerald-400">
              <MapPin className="w-3.5 h-3.5" />
              {user.assignedStation || 'Sin estación'}
            </span>
          </div>
        </div>

        {/* Editable Headcount Fields */}
        <form onSubmit={handleSaveProfile} className="space-y-3">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-1">
              <UserCheck className="w-3.5 h-3.5 text-[#FF5500]" />
              <span>Nombre Completo</span>
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Tu nombre y apellidos"
              className="w-full px-3 py-2 bg-[#0B0F15] border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-[#FF5500]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-1">
              <Calendar className="w-3.5 h-3.5 text-[#FF5500]" />
              <span>Fecha de Cumpleaños</span>
            </label>
            <input
              type="date"
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
              className="w-full px-3 py-2 bg-[#0B0F15] border border-slate-700 rounded-lg text-xs text-white font-mono focus:outline-none focus:border-[#FF5500]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-1">
              <Phone className="w-3.5 h-3.5 text-[#FF5500]" />
              <span>Teléfono / WhatsApp de Contacto</span>
            </label>
            <input
              type="tel"
              value={phone}
              maxLength={32}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Ej. 55 1234 5678"
              className="w-full px-3 py-2 bg-[#0B0F15] border border-slate-700 rounded-lg text-xs text-white font-mono focus:outline-none focus:border-[#FF5500]"
            />
          </div>

          {feedback && (
            <div
              className={`px-3 py-2 rounded-lg text-xs border ${
                feedback.isError
                  ? 'bg-red-950/60 border-red-800 text-red-200'
                  : 'bg-emerald-950/50 border-emerald-800 text-emerald-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2 px-3 bg-[#FF5500] hover:bg-[#E04B00] disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Guardando...' : 'Guardar Ficha Personal'}</span>
          </button>
        </form>

        {/* Avatar Appearance Controls */}
        <div className="p-3 bg-[#0F141B] border border-slate-800 rounded-lg space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-white">
            <span>Personalizar Avatar en Vivo</span>
            <label className="flex items-center gap-1.5 text-slate-300 font-normal cursor-pointer">
              <input
                type="checkbox"
                checked={avatar.hasHeadset}
                onChange={(e) => applyAvatar({ ...avatar, hasHeadset: e.target.checked })}
                className="accent-[#FF5500]"
              />
              <span>Diadema</span>
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-400">Cabello</span>
            <div className="flex gap-1">
              {(['short', 'parted', 'cap'] as const).map((hs) => (
                <button
                  key={hs}
                  type="button"
                  onClick={() => applyAvatar({ ...avatar, hairStyle: hs })}
                  className={`px-2 py-0.5 text-[11px] rounded border ${
                    avatar.hairStyle === hs
                      ? 'border-[#FF5500] text-white bg-[#FF5500]/20'
                      : 'border-slate-700 text-slate-400'
                  }`}
                >
                  {hs === 'short' ? 'Corto' : hs === 'parted' ? 'Clásico' : 'Gorra'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-400">Color Cabello</span>
            <div className="flex gap-1.5">
              {HAIR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => applyAvatar({ ...avatar, hairColor: c })}
                  style={{ backgroundColor: c }}
                  aria-label={`Color de cabello ${c}`}
                  className={`w-5 h-5 rounded-full border ${
                    avatar.hairColor === c ? 'border-white scale-110' : 'border-slate-700'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-400">Camisa</span>
            <div className="flex gap-1.5">
              {SHIRT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => applyAvatar({ ...avatar, shirtColor: c })}
                  style={{ backgroundColor: c }}
                  aria-label={`Color de camisa ${c}`}
                  className={`w-5 h-5 rounded-full border ${
                    avatar.shirtColor === c ? 'border-white scale-110' : 'border-slate-700'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-400">Piel</span>
            <div className="flex gap-1.5">
              {SKIN_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => applyAvatar({ ...avatar, skinColor: c })}
                  style={{ backgroundColor: c }}
                  aria-label={`Tono de piel ${c}`}
                  className={`w-5 h-5 rounded-full border ${
                    avatar.skinColor === c ? 'border-white scale-110' : 'border-slate-700'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
