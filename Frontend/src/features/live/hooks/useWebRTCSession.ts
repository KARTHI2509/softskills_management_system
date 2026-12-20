import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { apiGet } from '../../../shared/api/client';

export type ConnectionQuality = 'connecting' | 'good' | 'fair' | 'poor' | 'disconnected';

interface SignalPayload {
  from: string;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

const SOCKET_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(
  /\/api\/?$/,
  ''
);

export function useWebRTCSession(sessionId: string | undefined) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [peerConnected, setPeerConnected] = useState(false);
  const [quality, setQuality] = useState<ConnectionQuality>('connecting');
  const [error, setError] = useState<string | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const politeRef = useRef(false);
  const makingOfferRef = useRef(false);
  const ignoreOfferRef = useRef(false);

  const cleanup = useCallback(() => {
    if (socketRef.current) {
      if (sessionId) socketRef.current.emit('leave-session', { sessionId });
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
    setPeerConnected(false);
    setQuality('disconnected');
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    let statsTimer: number | undefined;

    async function start() {
      setError(null);
      setQuality('connecting');
      try {
        const [{ iceServers }, media] = await Promise.all([
          apiGet<{ success: boolean; iceServers: RTCIceServer[] }>('/live-interview/ice-servers'),
          navigator.mediaDevices.getUserMedia({ video: true, audio: true })
        ]);
        if (cancelled) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }

        localStreamRef.current = media;
        setLocalStream(media);

        const pc = new RTCPeerConnection({ iceServers });
        pcRef.current = pc;

        media.getTracks().forEach((track) => pc.addTrack(track, media));

        const inbound = new MediaStream();
        setRemoteStream(inbound);

        pc.ontrack = (event) => {
          event.streams[0]?.getTracks().forEach((t) => inbound.addTrack(t));
          if (!event.streams[0]) inbound.addTrack(event.track);
          setPeerConnected(true);
        };

        const socket = io(SOCKET_URL, {
          withCredentials: true,
          auth: { token: localStorage.getItem('token') || '' },
          reconnectionAttempts: 5
        });
        socketRef.current = socket;

        if (cancelled) {
          socket.disconnect();
          pc.close();
          media.getTracks().forEach((t) => t.stop());
          return;
        }

        pc.onicecandidate = ({ candidate }) => {
          if (candidate) socket.emit('signal', { sessionId, candidate });
        };

        pc.onnegotiationneeded = async () => {
          try {
            makingOfferRef.current = true;
            await pc.setLocalDescription();
            socket.emit('signal', { sessionId, description: pc.localDescription });
          } catch (e) {
            console.warn('Negotiation error:', e);
          } finally {
            makingOfferRef.current = false;
          }
        };

        pc.oniceconnectionstatechange = () => {
          const state = pc.iceConnectionState;
          if (state === 'connected' || state === 'completed') {
            setQuality('good');
            setPeerConnected(true);
          } else if (state === 'failed') {
            setQuality('poor');
            pc.restartIce();
          } else if (state === 'disconnected') {
            setQuality('fair');
          } else if (state === 'closed') {
            setQuality('disconnected');
          }
        };

        socket.on('connect', () => {
          socket.emit('join-session', { sessionId });
        });

        socket.on('joined-session', async ({ polite, peerCount }: { polite: boolean; peerCount?: number }) => {
          politeRef.current = polite;
          if ((peerCount ?? 0) > 1) {
            setPeerConnected(true);
            if (!polite && pc.signalingState === 'stable') {
              try {
                makingOfferRef.current = true;
                await pc.setLocalDescription();
                socket.emit('signal', { sessionId, description: pc.localDescription });
              } finally {
                makingOfferRef.current = false;
              }
            }
          }
        });

        socket.on('peer-joined', async () => {
          setPeerConnected(true);
          if (!politeRef.current && pc.signalingState === 'stable') {
            try {
              makingOfferRef.current = true;
              await pc.setLocalDescription();
              socket.emit('signal', { sessionId, description: pc.localDescription });
            } finally {
              makingOfferRef.current = false;
            }
          }
        });

        socket.on('peer-left', () => {
          setPeerConnected(false);
          setQuality('connecting');
        });

        socket.on('session-error', ({ message }: { message: string }) => {
          setError(message);
        });

        socket.on('signal', async ({ description, candidate }: SignalPayload) => {
          try {
            if (description) {
              const offerCollision =
                description.type === 'offer' &&
                (makingOfferRef.current || pc.signalingState !== 'stable');
              ignoreOfferRef.current = !politeRef.current && offerCollision;
              if (ignoreOfferRef.current) return;

              await pc.setRemoteDescription(description);
              if (description.type === 'offer') {
                await pc.setLocalDescription();
                socket.emit('signal', { sessionId, description: pc.localDescription });
              }
            } else if (candidate) {
              try {
                await pc.addIceCandidate(candidate);
              } catch (err) {
                if (!ignoreOfferRef.current) throw err;
              }
            }
          } catch (err) {
            console.warn('Signal handling error:', err);
          }
        });

        statsTimer = window.setInterval(async () => {
          if (!pcRef.current || pcRef.current.connectionState !== 'connected') return;
          const stats = await pcRef.current.getStats();
          stats.forEach((report) => {
            if (report.type === 'candidate-pair' && report.state === 'succeeded') {
              const rtt = report.currentRoundTripTime ?? 0;
              setQuality(rtt < 0.15 ? 'good' : rtt < 0.4 ? 'fair' : 'poor');
            }
          });
        }, 3000);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to access camera/microphone');
        setQuality('disconnected');
      }
    }

    start();
    return () => {
      cancelled = true;
      if (statsTimer) clearInterval(statsTimer);
      cleanup();
    };
  }, [sessionId, cleanup]);

  const toggleMute = () => {
    const tracks = localStreamRef.current?.getAudioTracks() || [];
    const next = !muted;
    tracks.forEach((t) => {
      t.enabled = !next;
    });
    setMuted(next);
  };

  const toggleCamera = () => {
    const tracks = localStreamRef.current?.getVideoTracks() || [];
    const next = !cameraOff;
    tracks.forEach((t) => {
      t.enabled = !next;
    });
    setCameraOff(next);
  };

  const toggleScreenShare = async () => {
    const pc = pcRef.current;
    const stream = localStreamRef.current;
    if (!pc || !stream) return;

    const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
    if (!sender) return;

    if (!screenSharing) {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = display.getVideoTracks()[0];
      await sender.replaceTrack(screenTrack);
      setScreenSharing(true);
      screenTrack.onended = async () => {
        const camTrack = stream.getVideoTracks()[0];
        if (camTrack) await sender.replaceTrack(camTrack);
        setScreenSharing(false);
      };
    } else {
      const camTrack = stream.getVideoTracks()[0];
      if (camTrack) await sender.replaceTrack(camTrack);
      setScreenSharing(false);
    }
  };

  const reconnect = () => {
    pcRef.current?.restartIce();
    setQuality('connecting');
  };

  return {
    localStream,
    remoteStream,
    muted,
    cameraOff,
    screenSharing,
    peerConnected,
    quality,
    error,
    toggleMute,
    toggleCamera,
    toggleScreenShare,
    reconnect,
    hangUp: cleanup
  };
}
