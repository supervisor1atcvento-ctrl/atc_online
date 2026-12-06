import React, { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  AvatarConfig,
  canViewHeadcount,
  ChatMessage,
  FacingDir,
  isAdminRole,
  OnlineAvatar,
  PublicUser,
  RewardRedemption,
  StationAssignment,
  YouTubeMusicState,
} from './shared/types.ts';
import {
  findPathAStar,
  isTileWalkable,
  MAP_COLS,
  MAP_ROWS,
} from './shared/officeMap.ts';
import { gridToScreen, screenToGrid, TILE_H } from './engine/isoMath.ts';
import { RenderableAvatar, renderIsometricOffice } from './engine/isoRenderer.ts';
import { soundFx } from './engine/soundFx.ts';
import { useProximityVoice } from './hooks/useProximityVoice.ts';
import { useYouTubeAudio } from './hooks/useYouTubeAudio.ts';
import { useWorkspaceAlerts } from './hooks/useWorkspaceAlerts.ts';
import {
  googleWorkspaceLogout,
  signInWithGoogleWorkspace,
} from './lib/googleWorkspace.ts';
import { LoginLobby } from './components/LoginLobby.tsx';
import { ActiveDrawer, TopHudBar } from './components/TopHudBar.tsx';
import { ProximityAudioBar } from './components/ProximityAudioBar.tsx';
import { ChatDrawer } from './components/ChatDrawer.tsx';
import { RewardsPanel } from './components/RewardsPanel.tsx';
import { ProfileDrawer } from './components/ProfileDrawer.tsx';
import { WorkspaceAlertsDrawer } from './components/WorkspaceAlertsDrawer.tsx';
import { HeadcountModal } from './components/HeadcountModal.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';

interface AvatarAnimState {
  renderX: number;
  renderY: number;
  queue: Array<{ x: number; y: number }>;
  walkPhase: number;
  bubbleText?: string;
  bubbleExpiresAt?: number;
}

const DEFAULT_YOUTUBE_STATE: YouTubeMusicState = {
  status: 'stopped',
  videoId: null,
  title: 'Sin música activa',
  baseTimeSec: 0,
  updatedAt: Date.now(),
  updatedBy: 'Sistema',
  queue: [],
};

const ZONE_DESTINATIONS = [
  { label: 'Célula 1', x: 6, y: 7 },
  { label: 'Célula 2', x: 30, y: 7 },
  { label: 'Coordinador', x: 18, y: 4 },
  { label: 'Analista', x: 15, y: 6 },
  { label: 'Capturista', x: 22, y: 6 },
  { label: 'Sala de Juntas', x: 18, y: 12 },
  { label: 'Showroom', x: 18, y: 15 },
  { label: 'Comedor', x: 11, y: 20 },
  { label: 'Baños', x: 29, y: 21 },
];

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [selfUser, setSelfUser] = useState<PublicUser | null>(null);
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);
  const [workspaceDemoMode, setWorkspaceDemoMode] = useState(false);

  const [socket, setSocket] = useState<Socket | null>(null);
  const [avatars, setAvatars] = useState<OnlineAvatar[]>([]);
  const [stations, setStations] = useState<StationAssignment[]>([]);
  const [globalMessages, setGlobalMessages] = useState<ChatMessage[]>([]);
  const [privateMessages, setPrivateMessages] = useState<ChatMessage[]>([]);
  const [youtubeState, setYoutubeState] = useState<YouTubeMusicState>(DEFAULT_YOUTUBE_STATE);

  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>('chat');
  const [unreadPrivateCount, setUnreadPrivateCount] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [showProximityRing, setShowProximityRing] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const animMapRef = useRef<Map<string, AvatarAnimState>>(new Map());
  const avatarsRef = useRef<OnlineAvatar[]>([]);
  const stationsRef = useRef<StationAssignment[]>([]);
  const hoverTileRef = useRef<{ x: number; y: number } | null>(null);
  const activePathRef = useRef<Array<{ x: number; y: number }>>([]);

  const cameraRef = useRef<{
    offsetX: number;
    offsetY: number;
    zoom: number;
    followSelf: boolean;
    isDragging: boolean;
    dragStartX: number;
    dragStartY: number;
    dragMoved: boolean;
  }>({
    offsetX: 0,
    offsetY: 0,
    zoom: 0.95,
    followSelf: true,
    isDragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragMoved: false,
  });

  avatarsRef.current = avatars;
  stationsRef.current = stations;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3800);
  }, []);

  const voice = useProximityVoice({
    socket,
    selfUserId: selfUser?.id ?? null,
    avatars,
  });

  const music = useYouTubeAudio({
    musicState: youtubeState,
    isAdmin: isAdminRole(selfUser?.role),
    onTrackEnded: () => {
      socket?.emit('music:control', { action: 'next' });
    },
    onTitleDiscovered: (videoId, title) => {
      socket?.emit('music:metadata', { videoId, title });
    },
  });

  const selfAvatar = avatars.find((a) => a.userId === selfUser?.id);
  const isAtAssignedStation = Boolean(
    selfAvatar?.assignedStation &&
      selfAvatar?.stationCode === selfAvatar?.assignedStation &&
      selfAvatar?.status !== 'AFK'
  );

  const workspaceAlerts = useWorkspaceAlerts({
    isAtAssignedStation,
    googleAccessToken,
    demoMode: workspaceDemoMode,
    userEmail: selfUser?.email ?? '',
    onAlertToast: showToast,
  });

  useEffect(() => {
    if (!token) return;

    const sock = io({
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    setSocket(sock);

    sock.on(
      'office:init',
      (payload: {
        selfUserId: string;
        avatars: OnlineAvatar[];
        stations: StationAssignment[];
        globalMessages: ChatMessage[];
        privateMessages: ChatMessage[];
        youtubeState: YouTubeMusicState;
      }) => {
        animMapRef.current.clear();
        for (const av of payload.avatars) {
          animMapRef.current.set(av.userId, {
            renderX: av.x,
            renderY: av.y,
            queue: [],
            walkPhase: 0,
          });
        }
        setAvatars(payload.avatars);
        setStations(payload.stations || []);
        setGlobalMessages(payload.globalMessages || []);
        setPrivateMessages(payload.privateMessages || []);
        setYoutubeState(payload.youtubeState || DEFAULT_YOUTUBE_STATE);
      }
    );

    sock.on('stations:updated', (nextStations: StationAssignment[]) => {
      setStations(nextStations);
    });

    sock.on('avatar:joined', (av: OnlineAvatar) => {
      animMapRef.current.set(av.userId, {
        renderX: av.x,
        renderY: av.y,
        queue: [],
        walkPhase: 0,
      });
      setAvatars((prev) => {
        if (prev.some((p) => p.userId === av.userId)) {
          return prev.map((p) => (p.userId === av.userId ? av : p));
        }
        return [...prev, av];
      });
    });

    sock.on('avatar:left', ({ userId }: { userId: string }) => {
      animMapRef.current.delete(userId);
      setAvatars((prev) => prev.filter((p) => p.userId !== userId));
    });

    sock.on(
      'avatar:moved',
      (payload: {
        userId: string;
        path: Array<{ x: number; y: number }>;
        x: number;
        y: number;
        facing: FacingDir;
        zone: OnlineAvatar['zone'];
        status: OnlineAvatar['status'];
        stationCode: string | null;
        assignedStation: string | null;
      }) => {
        const anim = animMapRef.current.get(payload.userId);
        if (anim) {
          anim.queue = [...payload.path];
        }
        setAvatars((prev) =>
          prev.map((a) =>
            a.userId === payload.userId
              ? {
                  ...a,
                  x: payload.x,
                  y: payload.y,
                  targetX: payload.x,
                  targetY: payload.y,
                  facing: payload.facing,
                  zone: payload.zone,
                  status: payload.status,
                  stationCode: payload.stationCode,
                  assignedStation: payload.assignedStation,
                }
              : a
          )
        );
      }
    );

    sock.on(
      'avatar:status',
      (payload: {
        userId: string;
        zone: OnlineAvatar['zone'];
        status: OnlineAvatar['status'];
        stationCode: string | null;
        assignedStation?: string | null;
      }) => {
        setAvatars((prev) =>
          prev.map((a) =>
            a.userId === payload.userId
              ? {
                  ...a,
                  zone: payload.zone,
                  status: payload.status,
                  stationCode: payload.stationCode,
                  assignedStation:
                    payload.assignedStation !== undefined
                      ? payload.assignedStation
                      : a.assignedStation,
                }
              : a
          )
        );
      }
    );

    sock.on(
      'avatar:coins',
      (payload: { userId: string; ventoCoins: number; earnedDelta?: number }) => {
        setAvatars((prev) =>
          prev.map((a) =>
            a.userId === payload.userId ? { ...a, ventoCoins: payload.ventoCoins } : a
          )
        );
        if (payload.userId === selfUser?.id) {
          setSelfUser((prev) => (prev ? { ...prev, ventoCoins: payload.ventoCoins } : prev));
          if (payload.earnedDelta) {
            soundFx.playCoin();
            showToast(`+${payload.earnedDelta} VentoCoins por actividad en tu estación`);
          }
        }
      }
    );

    sock.on('avatar:appearance', (payload: { userId: string; avatar: AvatarConfig }) => {
      setAvatars((prev) =>
        prev.map((a) => (a.userId === payload.userId ? { ...a, avatar: payload.avatar } : a))
      );
    });

    sock.on('avatar:profile-updated', (payload: { userId: string; displayName: string }) => {
      setAvatars((prev) =>
        prev.map((a) =>
          a.userId === payload.userId ? { ...a, displayName: payload.displayName } : a
        )
      );
    });

    sock.on('avatar:mic-state', (payload: { userId: string; isMicEnabled: boolean }) => {
      setAvatars((prev) =>
        prev.map((a) =>
          a.userId === payload.userId ? { ...a, isMicEnabled: payload.isMicEnabled } : a
        )
      );
    });

    sock.on('avatar:speaking', (payload: { userId: string; isSpeaking: boolean }) => {
      setAvatars((prev) =>
        prev.map((a) =>
          a.userId === payload.userId ? { ...a, isSpeaking: payload.isSpeaking } : a
        )
      );
    });

    sock.on('chat:message', (msg: ChatMessage) => {
      soundFx.playMessage();
      if (msg.type === 'global') {
        setGlobalMessages((prev) => [...prev.slice(-79), msg]);
        const anim = animMapRef.current.get(msg.senderId);
        if (anim) {
          anim.bubbleText = msg.content;
          anim.bubbleExpiresAt = performance.now() + 6500;
        }
      } else {
        setPrivateMessages((prev) => [...prev.slice(-79), msg]);
        if (msg.senderId !== selfUser?.id) {
          setUnreadPrivateCount((c) => c + 1);
          showToast(`Susurro de ${msg.senderName}: ${msg.content.slice(0, 48)}`);
        }
      }
    });

    sock.on(
      'redemptions:updated',
      (payload: { newRedemption?: RewardRedemption; updatedRedemption?: RewardRedemption }) => {
        if (payload?.newRedemption && isAdminRole(selfUser?.role)) {
          showToast(
            `Nuevo canje: ${payload.newRedemption.userName} pidió ${payload.newRedemption.rewardName}`
          );
        }
        if (
          payload?.updatedRedemption &&
          payload.updatedRedemption.userId === selfUser?.id
        ) {
          showToast(
            `Tu canje "${payload.updatedRedemption.rewardName}" cambió a ${payload.updatedRedemption.status}`
          );
        }
      }
    );

    sock.on('music:sync', (nextMusic: YouTubeMusicState) => {
      setYoutubeState(nextMusic);
    });

    sock.on('office:error', (errMsg: string) => {
      showToast(errMsg);
    });

    return () => {
      sock.disconnect();
      setSocket(null);
    };
  }, [token, selfUser?.id, selfUser?.role, showToast]);

  useEffect(() => {
    if (activeDrawer === 'chat') {
      setUnreadPrivateCount(0);
    }
  }, [activeDrawer]);

  const requestWalkTo = useCallback(
    (targetX: number, targetY: number) => {
      if (!socket || !selfUser) return;
      const selfAv = avatarsRef.current.find((a) => a.userId === selfUser.id);
      if (!selfAv) return;

      const path = findPathAStar(selfAv.x, selfAv.y, targetX, targetY);
      if (path.length === 0) return;

      activePathRef.current = path;
      soundFx.playStep();
      socket.emit('avatar:move', { targetX, targetY });
    },
    [selfUser, socket]
  );

  useEffect(() => {
    if (!socket || !selfUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      let dx = 0;
      let dy = 0;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') dy = -1;
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') dy = 1;
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') dx = -1;
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') dx = 1;
      else return;

      e.preventDefault();
      const selfAv = avatarsRef.current.find((a) => a.userId === selfUser.id);
      if (!selfAv) return;

      const nx = selfAv.x + dx;
      const ny = selfAv.y + dy;
      if (isTileWalkable(nx, ny)) {
        requestWalkTo(nx, ny);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [requestWalkTo, selfUser, socket]);

  useEffect(() => {
    if (!socket) return;
    let lastPing = 0;
    const ping = () => {
      const now = Date.now();
      if (now - lastPing > 15_000) {
        lastPing = now;
        socket.emit('avatar:activity');
      }
    };
    window.addEventListener('pointerdown', ping);
    window.addEventListener('keydown', ping);
    return () => {
      window.removeEventListener('pointerdown', ping);
      window.removeEventListener('keydown', ping);
    };
  }, [socket]);

  useEffect(() => {
    if (!token || !selfUser) return;
    let frameId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (canvas && container) {
        const rect = container.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        if (
          canvas.width !== Math.floor(rect.width * dpr) ||
          canvas.height !== Math.floor(rect.height * dpr)
        ) {
          canvas.width = Math.floor(rect.width * dpr);
          canvas.height = Math.floor(rect.height * dpr);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);

          const renderables: RenderableAvatar[] = avatarsRef.current.map((av) => {
            let anim = animMapRef.current.get(av.userId);
            if (!anim) {
              anim = { renderX: av.x, renderY: av.y, queue: [], walkPhase: 0 };
              animMapRef.current.set(av.userId, anim);
            }

            let isWalking = false;
            if (anim.queue.length > 0) {
              const target = anim.queue[0];
              const dx = target.x - anim.renderX;
              const dy = target.y - anim.renderY;
              const dist = Math.hypot(dx, dy);
              const speed = 5.2 * dt;
              isWalking = true;
              anim.walkPhase += dt * 14;

              if (dist <= speed) {
                anim.renderX = target.x;
                anim.renderY = target.y;
                anim.queue.shift();
                if (av.userId === selfUser.id && anim.queue.length === 0) {
                  activePathRef.current = [];
                }
              } else {
                anim.renderX += (dx / dist) * speed;
                anim.renderY += (dy / dist) * speed;
              }
            } else {
              anim.renderX += (av.x - anim.renderX) * Math.min(1, dt * 12);
              anim.renderY += (av.y - anim.renderY) * Math.min(1, dt * 12);
            }

            return {
              ...av,
              renderX: anim.renderX,
              renderY: anim.renderY,
              isWalking,
              walkPhase: anim.walkPhase,
              bubbleText: anim.bubbleText,
              bubbleExpiresAt: anim.bubbleExpiresAt,
            };
          });

          const selfRender = renderables.find((r) => r.userId === selfUser.id);
          const baseOriginX = rect.width / 2;
          const baseOriginY = 95;

          if (cameraRef.current.followSelf && selfRender) {
            const { sx, sy } = gridToScreen(
              selfRender.renderX,
              selfRender.renderY,
              baseOriginX,
              baseOriginY
            );
            const targetOffX = rect.width / 2 - sx;
            const targetOffY = rect.height / 2 - sy - TILE_H;
            cameraRef.current.offsetX += (targetOffX - cameraRef.current.offsetX) * 0.12;
            cameraRef.current.offsetY += (targetOffY - cameraRef.current.offsetY) * 0.12;
          }

          renderIsometricOffice({
            ctx,
            width: rect.width,
            height: rect.height,
            originX: baseOriginX + cameraRef.current.offsetX,
            originY: baseOriginY + cameraRef.current.offsetY,
            zoom: cameraRef.current.zoom,
            now,
            selfUserId: selfUser.id,
            avatars: renderables,
            stations: stationsRef.current,
            hoverTile: hoverTileRef.current,
            activePath: activePathRef.current,
            showProximityRing,
          });

          ctx.restore();
        }
      }

      frameId = requestAnimationFrame(loop);
    };

    frameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frameId);
  }, [selfUser, showProximityRing, token]);

  const pointerToTile = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;

    const zoom = cameraRef.current.zoom;
    const worldX = (localX - rect.width / 2) / zoom + rect.width / 2;
    const worldY = (localY - rect.height / 2) / zoom + rect.height / 2;

    const originX = rect.width / 2 + cameraRef.current.offsetX;
    const originY = 95 + cameraRef.current.offsetY;

    const { gx, gy } = screenToGrid(worldX, worldY, originX, originY);
    if (gx < 0 || gy < 0 || gx >= MAP_COLS || gy >= MAP_ROWS) return null;
    return { x: gx, y: gy };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    cameraRef.current.isDragging = true;
    cameraRef.current.dragStartX = e.clientX;
    cameraRef.current.dragStartY = e.clientY;
    cameraRef.current.dragMoved = false;
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (cameraRef.current.isDragging) {
      const dx = e.clientX - cameraRef.current.dragStartX;
      const dy = e.clientY - cameraRef.current.dragStartY;
      if (Math.hypot(dx, dy) > 6) {
        cameraRef.current.dragMoved = true;
        cameraRef.current.followSelf = false;
        cameraRef.current.offsetX += dx / cameraRef.current.zoom;
        cameraRef.current.offsetY += dy / cameraRef.current.zoom;
        cameraRef.current.dragStartX = e.clientX;
        cameraRef.current.dragStartY = e.clientY;
        return;
      }
    }
    hoverTileRef.current = pointerToTile(e.clientX, e.clientY);
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasDrag = cameraRef.current.dragMoved;
    cameraRef.current.isDragging = false;
    cameraRef.current.dragMoved = false;
    if (wasDrag) return;

    const tileCoords = pointerToTile(e.clientX, e.clientY);
    if (!tileCoords) return;

    cameraRef.current.followSelf = true;
    requestWalkTo(tileCoords.x, tileCoords.y);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const delta = e.deltaY > 0 ? -0.08 : 0.08;
    cameraRef.current.zoom = Math.max(0.55, Math.min(1.65, cameraRef.current.zoom + delta));
  };

  const handleConnectGoogleWorkspace = async () => {
    try {
      const res = await signInWithGoogleWorkspace();
      setGoogleAccessToken(res.accessToken);
      setWorkspaceDemoMode(false);
      showToast('Google Workspace conectado para Gmail y Calendar');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo conectar Google Workspace');
    }
  };

  if (!token || !selfUser) {
    return (
      <LoginLobby
        onAuthenticated={(newToken, user, gToken) => {
          setToken(newToken);
          setSelfUser(user);
          setGoogleAccessToken(gToken ?? null);
        }}
      />
    );
  }

  const myAssignedStationObj = selfAvatar?.assignedStation
    ? stations.find((s) => s.stationCode === selfAvatar.assignedStation)
    : undefined;

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0A0C10] text-slate-100">
      <TopHudBar
        selfAvatar={selfAvatar}
        onlineCount={avatars.length}
        activeDrawer={activeDrawer}
        unreadPrivateCount={unreadPrivateCount}
        alertCount={workspaceAlerts.activeAlertCount}
        isAtAssignedStation={isAtAssignedStation}
        onSelectDrawer={setActiveDrawer}
        onLogout={() => {
          voice.leaveVoice();
          socket?.disconnect();
          googleWorkspaceLogout();
          setGoogleAccessToken(null);
          setToken(null);
          setSelfUser(null);
          setAvatars([]);
        }}
        musicState={youtubeState}
        musicVolume={music.volume}
        setMusicVolume={music.setVolume}
        isMusicMuted={music.isMuted}
        setIsMusicMuted={music.setIsMuted}
        autoplayBlocked={music.autoplayBlocked}
        onUnlockMusic={music.unlockAudio}
      />

      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        <div ref={containerRef} className="flex-1 relative min-w-0 h-full overflow-hidden">
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onWheel={handleWheel}
            className="w-full h-full block cursor-pointer"
          />

          {/* Top-Left Zone & My Station Quick Navigation */}
          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 bg-[#14171D]/90 border border-slate-800 px-2.5 py-1.5 rounded-lg backdrop-blur-sm max-w-[calc(100%-24px)]">
            {myAssignedStationObj && (
              <button
                type="button"
                onClick={() => {
                  cameraRef.current.followSelf = true;
                  requestWalkTo(myAssignedStationObj.x, myAssignedStationObj.y);
                }}
                className="px-2.5 py-1 text-[11px] font-semibold bg-[#FF5500] hover:bg-[#E04B00] text-white rounded transition-colors whitespace-nowrap"
              >
                Mi Lugar ({myAssignedStationObj.stationCode})
              </button>
            )}
            <span className="text-[11px] text-slate-400 mx-0.5">Ir a:</span>
            {ZONE_DESTINATIONS.map((zd) => (
              <button
                key={zd.label}
                type="button"
                onClick={() => {
                  cameraRef.current.followSelf = true;
                  requestWalkTo(zd.x, zd.y);
                }}
                className="px-2 py-1 text-[11px] font-medium bg-slate-800 hover:bg-[#FF5500] text-slate-200 hover:text-white rounded transition-colors whitespace-nowrap"
              >
                {zd.label}
              </button>
            ))}
          </div>

          {toast && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 bg-[#14171D]/95 border border-[#FF5500]/60 rounded-lg text-xs text-white shadow-lg">
              {toast}
            </div>
          )}
        </div>

        {activeDrawer === 'chat' && (
          <ChatDrawer
            selfUserId={selfUser.id}
            avatars={avatars}
            globalMessages={globalMessages}
            privateMessages={privateMessages}
            onSendMessage={(content, type, recipientId) => {
              socket?.emit('chat:send', { content, type, recipientId });
            }}
            onClose={() => setActiveDrawer('none')}
          />
        )}

        {activeDrawer === 'rewards' && (
          <RewardsPanel
            token={token}
            ventoCoins={selfAvatar?.ventoCoins ?? selfUser.ventoCoins}
            onBalanceUpdated={(newBalance) => {
              setSelfUser((prev) => (prev ? { ...prev, ventoCoins: newBalance } : prev));
              setAvatars((prev) =>
                prev.map((a) =>
                  a.userId === selfUser.id ? { ...a, ventoCoins: newBalance } : a
                )
              );
            }}
            onClose={() => setActiveDrawer('none')}
          />
        )}

        {activeDrawer === 'profile' && (
          <ProfileDrawer
            token={token}
            user={selfUser}
            onUserUpdated={(updated) => {
              setSelfUser(updated);
              setAvatars((prev) =>
                prev.map((a) =>
                  a.userId === updated.id
                    ? { ...a, displayName: updated.displayName, avatar: updated.avatar }
                    : a
                )
              );
            }}
            onUpdateAvatarAppearance={(nextAvatar) => {
              socket?.emit('avatar:update-appearance', nextAvatar);
            }}
            onClose={() => setActiveDrawer('none')}
          />
        )}

        {activeDrawer === 'alerts' && (
          <WorkspaceAlertsDrawer
            isAtAssignedStation={isAtAssignedStation}
            assignedStation={selfAvatar?.assignedStation ?? selfUser.assignedStation}
            currentStation={selfAvatar?.stationCode ?? null}
            isConnected={workspaceAlerts.isConnected}
            hasGoogleToken={Boolean(googleAccessToken)}
            demoMode={workspaceDemoMode}
            onToggleDemoMode={setWorkspaceDemoMode}
            onConnectGoogle={handleConnectGoogleWorkspace}
            onDisconnectGoogle={() => {
              googleWorkspaceLogout();
              setGoogleAccessToken(null);
            }}
            onRefresh={workspaceAlerts.refreshNow}
            emails={workspaceAlerts.emails}
            events={workspaceAlerts.events}
            loading={workspaceAlerts.loading}
            error={workspaceAlerts.error}
            lastSyncedAt={workspaceAlerts.lastSyncedAt}
            onClose={() => setActiveDrawer('none')}
          />
        )}
      </div>

      {activeDrawer === 'headcount' && canViewHeadcount(selfUser.role) && (
        <HeadcountModal token={token} onClose={() => setActiveDrawer('none')} />
      )}

      {activeDrawer === 'admin' && isAdminRole(selfUser.role) && (
        <AdminDashboard
          token={token}
          musicState={youtubeState}
          stations={stations}
          onControlMusic={(payload) => {
            socket?.emit('music:control', payload);
          }}
          onStationsChanged={setStations}
          onClose={() => setActiveDrawer('none')}
        />
      )}

      <ProximityAudioBar
        isVoiceJoined={voice.isVoiceJoined}
        isMicEnabled={voice.isMicEnabled}
        voiceVolume={voice.voiceVolume}
        setVoiceVolume={voice.setVoiceVolume}
        nearbyPeers={voice.nearbyPeers}
        micError={voice.micError}
        onToggleMic={voice.toggleMic}
        onEnableListen={() => voice.enableVoice(false)}
        onLeaveVoice={voice.leaveVoice}
        showProximityRing={showProximityRing}
        setShowProximityRing={setShowProximityRing}
        musicError={music.playerError}
        onCenterCamera={() => {
          cameraRef.current.followSelf = true;
        }}
        onZoomIn={() => {
          cameraRef.current.zoom = Math.min(1.65, cameraRef.current.zoom + 0.12);
        }}
        onZoomOut={() => {
          cameraRef.current.zoom = Math.max(0.55, cameraRef.current.zoom - 0.12);
        }}
      />
    </div>
  );
}
