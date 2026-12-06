import { useCallback, useEffect, useRef, useState } from 'react';
import { YouTubeMusicState } from '../shared/types.ts';

interface YTPlayer {
  loadVideoById: (opts: { videoId: string; startSeconds?: number }) => void;
  cueVideoById: (opts: { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getPlayerState: () => number;
  getVideoData?: () => { title?: string; video_id?: string };
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        config: {
          height?: string | number;
          width?: string | number;
          videoId?: string;
          playerVars?: Record<string, number | string>;
          events?: {
            onReady?: () => void;
            onStateChange?: (event: { data: number }) => void;
            onError?: () => void;
          };
        }
      ) => YTPlayer;
      PlayerState: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeAPI(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevCallback) prevCallback();
      resolve();
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    document.head.appendChild(tag);
  });

  return ytApiPromise;
}

export function useYouTubeAudio(params: {
  musicState: YouTubeMusicState;
  isAdmin: boolean;
  onTrackEnded: () => void;
  onTitleDiscovered: (videoId: string, title: string) => void;
}) {
  const { musicState, isAdmin, onTrackEnded, onTitleDiscovered } = params;

  const [volume, setVolume] = useState(0.45);
  const [isMuted, setIsMuted] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);

  const playerRef = useRef<YTPlayer | null>(null);
  const readyRef = useRef(false);
  const currentVideoIdRef = useRef<string | null>(null);
  const musicStateRef = useRef(musicState);
  const volRef = useRef(volume);
  const mutedRef = useRef(isMuted);
  const isAdminRef = useRef(isAdmin);
  const onEndedRef = useRef(onTrackEnded);
  const onTitleRef = useRef(onTitleDiscovered);

  musicStateRef.current = musicState;
  volRef.current = volume;
  mutedRef.current = isMuted;
  isAdminRef.current = isAdmin;
  onEndedRef.current = onTrackEnded;
  onTitleRef.current = onTitleDiscovered;

  const syncPlayerToState = useCallback((state: YouTubeMusicState) => {
    const player = playerRef.current;
    if (!player || !readyRef.current) return;

    setPlayerError(null);

    if (!state.videoId || state.status === 'stopped') {
      currentVideoIdRef.current = null;
      try {
        player.stopVideo();
      } catch {
        // ignore
      }
      return;
    }

    const expectedSec =
      state.status === 'playing'
        ? Math.max(0, state.baseTimeSec + (Date.now() - state.updatedAt) / 1000)
        : Math.max(0, state.baseTimeSec);

    if (currentVideoIdRef.current !== state.videoId) {
      currentVideoIdRef.current = state.videoId;
      if (state.status === 'playing') {
        player.loadVideoById({ videoId: state.videoId, startSeconds: expectedSec });
      } else {
        player.cueVideoById({ videoId: state.videoId, startSeconds: expectedSec });
      }
      return;
    }

    const ytState = player.getPlayerState?.();
    const playingCode = window.YT?.PlayerState?.PLAYING ?? 1;
    const pausedCode = window.YT?.PlayerState?.PAUSED ?? 2;

    try {
      const curTime = player.getCurrentTime?.() ?? 0;
      if (Math.abs(curTime - expectedSec) > 2.5) {
        player.seekTo(expectedSec, true);
      }
      if (state.status === 'playing' && ytState !== playingCode) {
        player.playVideo();
      } else if (state.status === 'paused' && ytState !== pausedCode) {
        player.pauseVideo();
      }
    } catch {
      // ignore player transient state
    }
  }, []);

  // Mount hidden off-screen audio-only YouTube IFrame Player
  useEffect(() => {
    let destroyed = false;
    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.style.position = 'fixed';
    host.style.left = '-9999px';
    host.style.top = '-9999px';
    host.style.width = '0px';
    host.style.height = '0px';
    host.style.overflow = 'hidden';
    host.style.visibility = 'hidden';
    host.style.pointerEvents = 'none';

    const inner = document.createElement('div');
    host.appendChild(inner);
    document.body.appendChild(host);

    loadYouTubeIframeAPI().then(() => {
      if (destroyed || !window.YT?.Player) return;

      const player = new window.YT.Player(inner, {
        height: '1',
        width: '1',
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          playsinline: 1,
          rel: 0,
        },
        events: {
          onReady: () => {
            readyRef.current = true;
            player.setVolume(Math.round(volRef.current * 100));
            if (mutedRef.current) player.mute();
            else player.unMute();
            syncPlayerToState(musicStateRef.current);
          },
          onStateChange: (ev) => {
            const playingCode = window.YT?.PlayerState?.PLAYING ?? 1;
            const endedCode = window.YT?.PlayerState?.ENDED ?? 0;

            if (ev.data === playingCode) {
              setAutoplayBlocked(false);
              const data = player.getVideoData?.();
              if (
                isAdminRef.current &&
                data?.title &&
                data.video_id &&
                data.video_id === musicStateRef.current.videoId
              ) {
                onTitleRef.current(data.video_id, data.title);
              }
            } else if (ev.data === endedCode && isAdminRef.current) {
              onEndedRef.current();
            }
          },
          onError: () => {
            setPlayerError('El video de YouTube no permite reproducción embebida');
          },
        },
      });

      playerRef.current = player;
    });

    return () => {
      destroyed = true;
      readyRef.current = false;
      try {
        playerRef.current?.destroy();
      } catch {
        // ignore
      }
      playerRef.current = null;
      host.remove();
    };
  }, [syncPlayerToState]);

  // Sync on incoming server state changes
  useEffect(() => {
    syncPlayerToState(musicState);

    // Check if autoplay was blocked after 1.5s when state is playing
    if (musicState.status === 'playing' && musicState.videoId) {
      const timer = window.setTimeout(() => {
        const player = playerRef.current;
        if (!player || !readyRef.current) return;
        const playingCode = window.YT?.PlayerState?.PLAYING ?? 1;
        if (player.getPlayerState?.() !== playingCode) {
          setAutoplayBlocked(true);
        }
      }, 1500);
      return () => window.clearTimeout(timer);
    } else {
      setAutoplayBlocked(false);
    }
  }, [musicState, syncPlayerToState]);

  // Apply local personal volume & mute without affecting anyone else
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !readyRef.current) return;
    try {
      player.setVolume(Math.round(volume * 100));
      if (isMuted) player.mute();
      else player.unMute();
    } catch {
      // ignore
    }
  }, [isMuted, volume]);

  const unlockAudio = useCallback(() => {
    const player = playerRef.current;
    if (!player || !readyRef.current) return;
    try {
      if (!mutedRef.current) player.unMute();
      player.setVolume(Math.round(volRef.current * 100));
      player.playVideo();
      setAutoplayBlocked(false);
    } catch {
      // ignore
    }
  }, []);

  return {
    volume,
    setVolume,
    isMuted,
    setIsMuted,
    autoplayBlocked,
    unlockAudio,
    playerError,
  };
}
