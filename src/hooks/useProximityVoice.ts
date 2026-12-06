import { useCallback, useEffect, useRef, useState } from 'react';
import { Socket } from 'socket.io-client';
import { OnlineAvatar } from '../shared/types.ts';
import { gridChebyshevDistance } from '../engine/isoMath.ts';

interface PeerEntry {
  pc: RTCPeerConnection;
  gainNode: GainNode;
  audioEl: HTMLAudioElement;
  pendingCandidates: RTCIceCandidateInit[];
  remoteDescSet: boolean;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export interface NearbyPeerInfo {
  userId: string;
  displayName: string;
  distance: number;
  isMicEnabled: boolean;
  isSpeaking: boolean;
}

export function useProximityVoice(params: {
  socket: Socket | null;
  selfUserId: string | null;
  avatars: OnlineAvatar[];
}) {
  const { socket, selfUserId, avatars } = params;

  const [isVoiceJoined, setIsVoiceJoined] = useState(false);
  const [isMicEnabled, setIsMicEnabled] = useState(false);
  const [voiceVolume, setVoiceVolume] = useState(0.85);
  const [micError, setMicError] = useState<string | null>(null);
  const [nearbyPeers, setNearbyPeers] = useState<NearbyPeerInfo[]>([]);

  const peersRef = useRef<Map<string, PeerEntry>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const voiceVolRef = useRef(voiceVolume);
  const avatarsRef = useRef(avatars);
  const selfIdRef = useRef(selfUserId);
  const isJoinedRef = useRef(isVoiceJoined);

  voiceVolRef.current = voiceVolume;
  avatarsRef.current = avatars;
  selfIdRef.current = selfUserId;
  isJoinedRef.current = isVoiceJoined;

  const getAudioCtx = useCallback(() => {
    if (!audioCtxRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new Ctx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const closePeer = useCallback((peerId: string) => {
    const entry = peersRef.current.get(peerId);
    if (!entry) return;
    try {
      entry.pc.close();
    } catch {
      // ignore
    }
    entry.audioEl.pause();
    entry.audioEl.srcObject = null;
    try {
      entry.gainNode.disconnect();
    } catch {
      // ignore
    }
    peersRef.current.delete(peerId);
  }, []);

  const createPeerConnection = useCallback(
    (peerId: string, distance: number): PeerEntry => {
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;

      const ctx = getAudioCtx();
      const gainNode = ctx.createGain();
      const attenuation = distance <= 1 ? 1.0 : 0.65;
      gainNode.gain.value = voiceVolRef.current * attenuation;
      gainNode.connect(ctx.destination);

      const audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      // Muted element unlocks WebRTC remote MediaStream playback inside Chrome while AudioContext outputs audio
      audioEl.muted = true;

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

      const entry: PeerEntry = {
        pc,
        gainNode,
        audioEl,
        pendingCandidates: [],
        remoteDescSet: false,
      };
      peersRef.current.set(peerId, entry);

      // Attach local audio track if mic stream is active, otherwise receive-only transceiver
      const localStream = localStreamRef.current;
      if (localStream && localStream.getAudioTracks().length > 0) {
        for (const track of localStream.getAudioTracks()) {
          pc.addTrack(track, localStream);
        }
      } else {
        pc.addTransceiver('audio', { direction: 'recvonly' });
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate && socket) {
          socket.emit('webrtc:ice-candidate', {
            targetUserId: peerId,
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (ev) => {
        const remoteStream = ev.streams[0] || new MediaStream([ev.track]);
        entry.audioEl.srcObject = remoteStream;
        entry.audioEl.play().catch(() => {});
        try {
          const source = ctx.createMediaStreamSource(remoteStream);
          source.connect(entry.gainNode);
        } catch {
          // Fallback if AudioContext fails: unmute audio element directly
          entry.audioEl.muted = false;
          entry.audioEl.volume = voiceVolRef.current;
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          closePeer(peerId);
        }
      };

      return entry;
    },
    [closePeer, getAudioCtx, socket]
  );

  // Toggle Voice Room & Mic
  const enableVoice = useCallback(
    async (withMic: boolean) => {
      setMicError(null);
      getAudioCtx();

      if (withMic && !localStreamRef.current) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
          localStreamRef.current = stream;

          // Replace or add track on any already-open peer connections
          for (const [peerId, entry] of peersRef.current.entries()) {
            const senders = entry.pc.getSenders();
            const audioTrack = stream.getAudioTracks()[0];
            if (audioTrack) {
              const existingSender = senders.find((s) => s.track?.kind === 'audio');
              if (existingSender) {
                await existingSender.replaceTrack(audioTrack);
              } else {
                entry.pc.addTrack(audioTrack, stream);
                // Renegotiate if we are initiator
                if (selfIdRef.current && selfIdRef.current < peerId && socket) {
                  const offer = await entry.pc.createOffer();
                  await entry.pc.setLocalDescription(offer);
                  socket.emit('webrtc:offer', { targetUserId: peerId, sdp: offer });
                }
              }
            }
          }
        } catch {
          setMicError('Permiso de micrófono denegado o sin dispositivo disponible (modo escucha activo)');
          withMic = false;
        }
      }

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getAudioTracks()) {
          track.enabled = withMic;
        }
      }

      setIsVoiceJoined(true);
      setIsMicEnabled(withMic);
      socket?.emit('webrtc:mic-state', { isMicEnabled: withMic });
    },
    [getAudioCtx, socket]
  );

  const toggleMic = useCallback(async () => {
    if (!isVoiceJoined) {
      await enableVoice(true);
      return;
    }
    const nextMic = !isMicEnabled;
    if (nextMic && !localStreamRef.current) {
      await enableVoice(true);
      return;
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getAudioTracks()) {
        track.enabled = nextMic;
      }
    }
    setIsMicEnabled(nextMic);
    socket?.emit('webrtc:mic-state', { isMicEnabled: nextMic });
    if (!nextMic) {
      socket?.emit('webrtc:speaking', { isSpeaking: false });
    }
  }, [enableVoice, isMicEnabled, isVoiceJoined, socket]);

  const leaveVoice = useCallback(() => {
    setIsVoiceJoined(false);
    setIsMicEnabled(false);
    for (const peerId of Array.from(peersRef.current.keys())) {
      closePeer(peerId);
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    socket?.emit('webrtc:mic-state', { isMicEnabled: false });
    socket?.emit('webrtc:speaking', { isSpeaking: false });
  }, [closePeer, socket]);

  // Speaking activity detector via Web Audio AnalyserNode
  useEffect(() => {
    if (!isVoiceJoined || !isMicEnabled || !localStreamRef.current || !socket) return;

    const ctx = getAudioCtx();
    const source = ctx.createMediaStreamSource(localStreamRef.current);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);

    const data = new Uint8Array(analyser.frequencyBinCount);
    let lastSpeaking = false;

    const timer = window.setInterval(() => {
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      const avg = sum / data.length;
      const speaking = avg > 14;
      if (speaking !== lastSpeaking) {
        lastSpeaking = speaking;
        socket.emit('webrtc:speaking', { isSpeaking: speaking });
      }
    }, 180);

    return () => {
      window.clearInterval(timer);
      try {
        source.disconnect();
      } catch {
        // ignore
      }
    };
  }, [getAudioCtx, isMicEnabled, isVoiceJoined, socket]);

  // Recompute nearby peers (<= 2 tiles) and manage WebRTC mesh
  useEffect(() => {
    const self = avatars.find((a) => a.userId === selfUserId);
    if (!self) {
      setNearbyPeers([]);
      return;
    }

    const nearby: NearbyPeerInfo[] = [];
    const nearbyIds = new Set<string>();

    for (const av of avatars) {
      if (av.userId === self.userId) continue;
      const dist = gridChebyshevDistance(self.x, self.y, av.x, av.y);
      if (dist <= 2) {
        nearbyIds.add(av.userId);
        nearby.push({
          userId: av.userId,
          displayName: av.displayName,
          distance: dist,
          isMicEnabled: av.isMicEnabled,
          isSpeaking: av.isSpeaking,
        });
      }
    }
    setNearbyPeers(nearby);

    if (!isVoiceJoined || !socket) {
      for (const peerId of Array.from(peersRef.current.keys())) {
        closePeer(peerId);
      }
      return;
    }

    // Disconnect peers that moved > 2 tiles away
    for (const peerId of Array.from(peersRef.current.keys())) {
      if (!nearbyIds.has(peerId)) {
        closePeer(peerId);
      }
    }

    // Connect or update attenuation for peers within <= 2 tiles
    for (const peer of nearby) {
      const existing = peersRef.current.get(peer.userId);
      if (existing) {
        const attenuation = peer.distance <= 1 ? 1.0 : 0.65;
        existing.gainNode.gain.value = voiceVolume * attenuation;
        if (existing.audioEl && !existing.audioEl.muted) {
          existing.audioEl.volume = voiceVolume * attenuation;
        }
      } else if (self.userId < peer.userId) {
        // Deterministic initiator creates offer
        const entry = createPeerConnection(peer.userId, peer.distance);
        entry.pc
          .createOffer()
          .then(async (offer) => {
            await entry.pc.setLocalDescription(offer);
            socket.emit('webrtc:offer', { targetUserId: peer.userId, sdp: offer });
          })
          .catch(() => {});
      }
    }
  }, [avatars, closePeer, createPeerConnection, isVoiceJoined, selfUserId, socket, voiceVolume]);

  // Socket.io WebRTC signaling handlers
  useEffect(() => {
    if (!socket) return;

    const onOffer = async (payload: { fromUserId: string; sdp: RTCSessionDescriptionInit }) => {
      if (!isJoinedRef.current) return;
      const self = avatarsRef.current.find((a) => a.userId === selfIdRef.current);
      const fromAv = avatarsRef.current.find((a) => a.userId === payload.fromUserId);
      if (!self || !fromAv) return;
      const dist = gridChebyshevDistance(self.x, self.y, fromAv.x, fromAv.y);
      if (dist > 2) return;

      const entry = createPeerConnection(payload.fromUserId, dist);
      try {
        await entry.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        entry.remoteDescSet = true;
        for (const c of entry.pendingCandidates) {
          await entry.pc.addIceCandidate(new RTCIceCandidate(c));
        }
        entry.pendingCandidates = [];

        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', { targetUserId: payload.fromUserId, sdp: answer });
      } catch {
        // ignore negotiation race
      }
    };

    const onAnswer = async (payload: { fromUserId: string; sdp: RTCSessionDescriptionInit }) => {
      const entry = peersRef.current.get(payload.fromUserId);
      if (!entry) return;
      try {
        await entry.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        entry.remoteDescSet = true;
        for (const c of entry.pendingCandidates) {
          await entry.pc.addIceCandidate(new RTCIceCandidate(c));
        }
        entry.pendingCandidates = [];
      } catch {
        // ignore
      }
    };

    const onIce = async (payload: { fromUserId: string; candidate: RTCIceCandidateInit }) => {
      const entry = peersRef.current.get(payload.fromUserId);
      if (!entry) return;
      if (!entry.remoteDescSet) {
        entry.pendingCandidates.push(payload.candidate);
        return;
      }
      try {
        await entry.pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
      } catch {
        // ignore
      }
    };

    socket.on('webrtc:offer', onOffer);
    socket.on('webrtc:answer', onAnswer);
    socket.on('webrtc:ice-candidate', onIce);

    return () => {
      socket.off('webrtc:offer', onOffer);
      socket.off('webrtc:answer', onAnswer);
      socket.off('webrtc:ice-candidate', onIce);
    };
  }, [createPeerConnection, socket]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      for (const peerId of Array.from(peersRef.current.keys())) {
        closePeer(peerId);
      }
      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          track.stop();
        }
      }
    };
  }, [closePeer]);

  return {
    isVoiceJoined,
    isMicEnabled,
    voiceVolume,
    setVoiceVolume,
    micError,
    nearbyPeers,
    enableVoice,
    toggleMic,
    leaveVoice,
  };
}
