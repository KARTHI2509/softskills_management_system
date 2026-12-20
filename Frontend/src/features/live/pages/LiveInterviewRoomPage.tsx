import React, { useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
  Wifi
} from 'lucide-react';
import { apiGet } from '../../../shared/api/client';
import { Card } from '../../../shared/components/Card';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { useAuth } from '../../auth/context/AuthContext';
import { useWebRTCSession } from '../hooks/useWebRTCSession';
import { EvaluationPanel } from '../components/EvaluationPanel';

export default function LiveInterviewRoomPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  const { data: sessionData } = useQuery({
    queryKey: ['live-interview', 'session', sessionId],
    queryFn: () =>
      apiGet<{ success: boolean; session: { title: string; status: string } }>(
        `/live-interview/session/${sessionId}`
      ),
    enabled: Boolean(sessionId)
  });

  const {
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
    hangUp
  } = useWebRTCSession(sessionId);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  const handleHangUp = () => {
    hangUp();
    navigate('/live-interview/schedule');
  };

  const canEvaluate = user?.role === 'FACULTY' || user?.role === 'ADMIN';
  const qualityBadge =
    quality === 'good'
      ? 'success'
      : quality === 'fair' || quality === 'connecting'
        ? 'warning'
        : 'danger';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {sessionData?.session?.title || 'Live Interview Room'}
          </h1>
          <p className="text-xs text-slate-500">Session {sessionId}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={qualityBadge}>
            <Wifi className="mr-1 h-3 w-3" />
            {quality.toUpperCase()}
          </Badge>
          <Badge variant={peerConnected ? 'success' : 'default'}>
            {peerConnected ? 'Peer Connected' : 'Waiting for Peer'}
          </Badge>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-600 dark:text-red-400"
        >
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="overflow-hidden p-0">
          <div className="relative aspect-video bg-slate-950">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              aria-label="Remote participant video"
              className="h-full w-full object-cover"
            />
            {!peerConnected && (
              <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-400">
                Waiting for the other participant to join...
              </div>
            )}
          </div>
        </Card>

        <Card className="overflow-hidden p-0">
          <div className="relative aspect-video bg-slate-900">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              aria-label="Your local video"
              className="h-full w-full object-cover"
            />
          </div>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button variant={muted ? 'danger' : 'secondary'} onClick={toggleMute} aria-label="Toggle microphone">
          {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          {muted ? 'Unmute' : 'Mute'}
        </Button>
        <Button
          variant={cameraOff ? 'danger' : 'secondary'}
          onClick={toggleCamera}
          aria-label="Toggle camera"
        >
          {cameraOff ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />}
          {cameraOff ? 'Start Camera' : 'Stop Camera'}
        </Button>
        <Button
          variant={screenSharing ? 'primary' : 'outline'}
          onClick={toggleScreenShare}
          aria-label="Toggle screen share"
        >
          <MonitorUp className="h-4 w-4" />
          {screenSharing ? 'Stop Share' : 'Share Screen'}
        </Button>
        <Button variant="outline" onClick={reconnect} aria-label="Restart ICE connection">
          <RefreshCw className="h-4 w-4" />
          Reconnect
        </Button>
        <Button variant="danger" onClick={handleHangUp} aria-label="Leave interview">
          <PhoneOff className="h-4 w-4" />
          Leave
        </Button>
      </div>

      {canEvaluate && sessionId && (
        <EvaluationPanel sessionId={sessionId} onSubmitted={() => navigate('/live-interview/schedule')} />
      )}
    </div>
  );
}
