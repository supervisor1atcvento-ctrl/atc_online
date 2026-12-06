import React, { useState } from 'react';
import { Headphones, LogIn, Mail, ShieldCheck, UserPlus } from 'lucide-react';
import type { AvatarConfig, PublicUser } from '../shared/types.ts';
import { googleWorkspaceLogout, signInWithGoogleWorkspace } from '../lib/googleWorkspace.ts';

interface LoginLobbyProps {
  onAuthenticated: (
    token: string,
    user: PublicUser,
    googleAccessToken?: string | null
  ) => void;
}

const SHIRT_COLORS = ['#FF5500', '#111827', '#F8FAFC', '#2563EB', '#059669', '#475569'];
const SKIN_COLORS = ['#F3D2C1', '#E5B89B', '#C68B59', '#8D5524'];
const HAIR_COLORS = ['#0F172A', '#451A03', '#92400E', '#CBD5E1'];

export const LoginLobby: React.FC<LoginLobbyProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [avatar, setAvatar] = useState<AvatarConfig>({
    skinColor: SKIN_COLORS[1],
    shirtColor: SHIRT_COLORS[0],
    hairColor: HAIR_COLORS[0],
    hairStyle: 'short',
    hasHeadset: true,
  });

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const body =
        mode === 'register'
          ? { email, fullName, password, avatar }
          : { email, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'No se pudo iniciar sesión');
        setLoading(false);
        return;
      }
      onAuthenticated(data.token, data.user, null);
    } catch {
      setError('Error de conexión con el servidor');
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      const { accessToken } = await signInWithGoogleWorkspace();
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        await googleWorkspaceLogout();
        setError(data?.error || 'Correo no autorizado en la lista blanca de Vento ATC');
        return;
      }
      onAuthenticated(data.token, data.user, accessToken);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo completar el inicio de sesión con Google';
      setError(msg);
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0C10] text-slate-100 flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 items-stretch bg-[#14171D] border border-slate-800 rounded-xl overflow-hidden shadow-2xl">
        {/* Left Visual Showcase Column */}
        <div className="lg:col-span-7 relative flex flex-col justify-between bg-[#0D0F12] min-h-[280px]">
          {!heroImgFailed ? (
            <img
              src="/src/assets/images/vento_office_hero_1796572527039.jpg"
              alt="Vista isométrica de la oficina virtual Call Center y Showroom de Vento Motocicletas"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover opacity-85"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#14171D] via-[#0D0F12] to-[#FF5500]/20 flex items-center justify-center">
              <Headphones className="w-16 h-16 text-[#FF5500]/50" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0C10] via-[#0A0C10]/50 to-transparent" />

          <div className="relative z-10 p-6 md:p-8">
            <p className="text-xs font-semibold tracking-wide text-[#FF5500]">
              Vento Motocicletas · Atención a Clientes (ATC)
            </p>
          </div>

          <div className="relative z-10 p-6 md:p-8 space-y-3">
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-white text-balance">
              Vento Virtual Office
            </h1>
            <p className="text-sm text-slate-300 max-w-md leading-relaxed">
              Sede operativa isométrica para 37 integrantes autorizados: 2 células de asesores, supervisores, analista, capturista, coordinación, sala de juntas, alertas de Google Workspace y canjes de VentoCoins.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400">
              <span>37 Estaciones ATC</span>
              <span aria-hidden="true">·</span>
              <span>Audio WebRTC &le; 2 Bloques</span>
              <span aria-hidden="true">·</span>
              <span>Gmail y Calendar en Estación</span>
            </div>
          </div>
        </div>

        {/* Right Auth Form Column */}
        <div className="lg:col-span-5 p-6 md:p-8 flex flex-col justify-between bg-[#14171D] border-t lg:border-t-0 lg:border-l border-slate-800">
          <div className="space-y-5">
            {/* Official Sign in with Google Workspace */}
            <div className="space-y-2">
              <button
                type="button"
                disabled={googleLoading || loading}
                onClick={handleGoogleSignIn}
                className="w-full h-11 px-4 bg-white hover:bg-slate-100 disabled:opacity-60 text-[#1F1F1F] rounded-lg border border-[#747775] text-sm font-medium flex items-center justify-center gap-3 transition-colors shadow-sm"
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
                <span>{googleLoading ? 'Validando con Google...' : 'Sign in with Google'}</span>
              </button>
              <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#FF5500] shrink-0" />
                <span>Acceso exclusivo para los 37 correos autorizados de ATC Vento.</span>
              </p>
            </div>

            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <div className="flex-1 h-px bg-slate-800" />
              <span>o con tu correo y contraseña</span>
              <div className="flex-1 h-px bg-slate-800" />
            </div>

            {/* Segmented Mode Selector */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#0A0C10] border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Ingresar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-[#FF5500] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Activar Cuenta
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#FF5500]" />
                  <span>Correo autorizado (Gmail)</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ej. ventosoluciones01@gmail.com"
                  className="w-full px-3 py-2.5 bg-[#0A0C10] border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#FF5500]"
                />
              </div>

              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Nombre completo
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nombre y Apellido"
                    className="w-full px-3 py-2.5 bg-[#0A0C10] border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#FF5500]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Contraseña
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 4 caracteres"
                  className="w-full px-3 py-2.5 bg-[#0A0C10] border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#FF5500]"
                />
              </div>

              {mode === 'register' && (
                <div className="p-3 bg-[#0A0C10] border border-slate-800 rounded-lg space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>Avatar inicial</span>
                    <label className="flex items-center gap-1.5 cursor-pointer text-slate-400">
                      <input
                        type="checkbox"
                        checked={avatar.hasHeadset}
                        onChange={(e) =>
                          setAvatar((prev) => ({ ...prev, hasHeadset: e.target.checked }))
                        }
                        className="accent-[#FF5500]"
                      />
                      <span>Diadema ATC</span>
                    </label>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-400">Estilo</span>
                    <div className="flex gap-1">
                      {(['short', 'parted', 'cap'] as const).map((hs) => (
                        <button
                          key={hs}
                          type="button"
                          onClick={() => setAvatar((prev) => ({ ...prev, hairStyle: hs }))}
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
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-400">Camisa</span>
                    <div className="flex gap-1.5">
                      {SHIRT_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setAvatar((prev) => ({ ...prev, shirtColor: c }))}
                          style={{ backgroundColor: c }}
                          aria-label={`Color de camisa ${c}`}
                          className={`w-5 h-5 rounded-full border ${
                            avatar.shirtColor === c ? 'border-white scale-110' : 'border-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-400">Piel</span>
                    <div className="flex gap-1.5">
                      {SKIN_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setAvatar((prev) => ({ ...prev, skinColor: c }))}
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
              )}

              {error && (
                <div className="p-2.5 bg-red-950/60 border border-red-800 rounded-lg text-xs text-red-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || googleLoading}
                className="w-full py-2.5 px-4 bg-[#FF5500] hover:bg-[#E04B00] disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {mode === 'register' ? (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>{loading ? 'Activando...' : 'Activar cuenta y entrar'}</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>{loading ? 'Validando...' : 'Entrar a la oficina'}</span>
                  </>
                )}
              </button>
            </form>
          </div>

          <div className="pt-5 mt-5 border-t border-slate-800/80 text-xs text-slate-500 flex items-center justify-between">
            <span>Vento Motocicletas · V3</span>
            <span>37 Integrantes · Whitelist</span>
          </div>
        </div>
      </div>
    </div>
  );
};
