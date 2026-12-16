import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PhoneCall,
  PhoneOff,
  Video,
  VideoOff,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import {
  createWebRtcCallController,
  type WebRtcCallController,
} from '../../services/webrtcService';
import type { UserProfile } from '../../types/user';
import type {
  CallStatus,
  MediaStateSnapshot,
  RemotePeerState,
} from '../../types/workspace';
import { Avatar } from '../common/Avatar';
import { Button } from '../ui/button';

interface VideoCallPanelProps {
  sessionId: string;
  mentor: UserProfile | null;
  student: UserProfile | null;
  readOnly?: boolean;
}

const INITIAL_MEDIA_STATE: MediaStateSnapshot = {
  audioEnabled: true,
  videoEnabled: true,
  screenSharing: false,
  hasAudioDevice: false,
  hasVideoDevice: false,
};

function getStatusDisplay(status: CallStatus): {
  label: string;
  className: string;
  kind: 'idle' | 'pending' | 'connected' | 'error';
} {
  switch (status) {
    case 'requesting_media':
      return {
        label: 'Checking devices',
        className: 'border-amber-200 bg-amber-50 text-amber-800',
        kind: 'pending',
      };
    case 'waiting_for_peer':
      return {
        label: 'Waiting for peer',
        className: 'border-amber-200 bg-amber-50 text-amber-800',
        kind: 'pending',
      };
    case 'connecting':
      return {
        label: 'Connecting',
        className: 'border-blue-200 bg-blue-50 text-[#1E3A8A]',
        kind: 'pending',
      };
    case 'connected':
      return {
        label: 'Connected',
        className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        kind: 'connected',
      };
    case 'reconnecting':
      return {
        label: 'Reconnecting',
        className: 'border-amber-200 bg-amber-50 text-amber-800',
        kind: 'pending',
      };
    case 'disconnected':
      return {
        label: 'Disconnected',
        className: 'border-slate-200 bg-slate-100 text-slate-700',
        kind: 'idle',
      };
    case 'error':
      return {
        label: 'Call issue',
        className: 'border-rose-200 bg-rose-50 text-rose-800',
        kind: 'error',
      };
    default:
      return {
        label: 'Ready',
        className: 'border-slate-200 bg-slate-100 text-slate-700',
        kind: 'idle',
      };
  }
}

export function VideoCallPanel({
  sessionId,
  mentor,
  student,
  readOnly = false,
}: VideoCallPanelProps) {
  const { user, profile, session: authSession } = useAuth();

  const [callStatus, setCallStatus] = useState<CallStatus>('idle');
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [mediaState, setMediaState] = useState<MediaStateSnapshot>(INITIAL_MEDIA_STATE);
  const [remotePeer, setRemotePeer] = useState<RemotePeerState | null>(null);
  const [iceInfo, setIceInfo] = useState<{
    stunConfigured: boolean;
    turnConfigured: boolean;
  } | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const controllerRef = useRef<WebRtcCallController | null>(null);

  const accessToken = authSession?.access_token ?? '';
  const userId = user?.id ?? '';
  const userRole = profile?.role ?? (mentor?.id === userId ? 'mentor' : 'student');

  const expectedRemoteProfile = userRole === 'mentor' ? student : mentor;
  const expectedLocalProfile = userRole === 'mentor' ? mentor : student;
  const localName =
    profile?.displayName ??
    expectedLocalProfile?.displayName ??
    (userRole === 'mentor' ? 'Mentor' : 'Student');
  const remoteName =
    remotePeer?.displayName ??
    expectedRemoteProfile?.displayName ??
    (userRole === 'mentor' ? 'Assigned Student' : 'Assigned Mentor');
  const remoteRoleLabel = userRole === 'mentor' ? 'Student' : 'Mentor';
  const localRoleLabel = userRole === 'mentor' ? 'Mentor' : 'Student';

  useEffect(() => {
    if (!userId || !accessToken) return;

    const controller = createWebRtcCallController({
      sessionId,
      userId,
      role: userRole,
      accessToken,
      callbacks: {
        onStatusChange: setCallStatus,
        onLocalStreamChange: setLocalStream,
        onRemoteStreamChange: setRemoteStream,
        onMediaStateChange: setMediaState,
        onRemotePeerChange: setRemotePeer,
        onRtcConfigLoaded: setIceInfo,
        onNotice: setNoticeMessage,
        onError: setErrorMessage,
      },
    });

    controllerRef.current = controller;

    return () => {
      controller.destroy();
      controllerRef.current = null;
      setLocalStream(null);
      setRemoteStream(null);
      setRemotePeer(null);
      setCallStatus('idle');
    };
  }, [sessionId, userId, userRole, accessToken]);

  useEffect(() => {
    if (readOnly && controllerRef.current) {
      controllerRef.current.endCall();
    }
  }, [readOnly]);

  const showLocalVideo = useMemo(() => {
    if (!localStream) return false;
    if (mediaState.screenSharing) {
      return localStream.getVideoTracks().length > 0;
    }
    return mediaState.hasVideoDevice && mediaState.videoEnabled;
  }, [localStream, mediaState.screenSharing, mediaState.hasVideoDevice, mediaState.videoEnabled]);

  const showRemoteVideo = useMemo(() => {
    if (!remoteStream) return false;
    const hasVideoTrack = remoteStream.getVideoTracks().length > 0;
    if (!hasVideoTrack) return false;
    if (remotePeer && !remotePeer.videoEnabled && !remotePeer.screenSharing) {
      return false;
    }
    return true;
  }, [remoteStream, remotePeer]);

  useEffect(() => {
    const videoEl = localVideoRef.current;
    if (!videoEl) return;
    if (videoEl.srcObject !== localStream) {
      videoEl.srcObject = localStream;
    }
  }, [localStream, showLocalVideo]);

  useEffect(() => {
    const videoEl = remoteVideoRef.current;
    if (!videoEl) return;
    if (videoEl.srcObject !== remoteStream) {
      videoEl.srcObject = remoteStream;
    }
  }, [remoteStream, showRemoteVideo]);

  const isCallActive =
    callStatus === 'requesting_media' ||
    callStatus === 'waiting_for_peer' ||
    callStatus === 'connecting' ||
    callStatus === 'connected' ||
    callStatus === 'reconnecting';

  const statusMeta = getStatusDisplay(callStatus);

  return (
    <section
      aria-label="1-on-1 video and audio call"
      className="rounded-xl border border-slate-200 bg-white p-4"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-[#0F1B38]">
            Video & Audio Call
          </h2>
          <p className="text-xs text-slate-500">
            {readOnly ? 'Calls disabled for closed sessions' : '1-on-1 WebRTC session'}
          </p>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${statusMeta.className}`}
        >
          {statusMeta.kind === 'pending' ? (
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          ) : statusMeta.kind === 'connected' ? (
            <Wifi className="h-3 w-3" aria-hidden="true" />
          ) : statusMeta.kind === 'error' ? (
            <AlertCircle className="h-3 w-3" aria-hidden="true" />
          ) : (
            <WifiOff className="h-3 w-3" aria-hidden="true" />
          )}
          <span>{statusMeta.label}</span>
        </span>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {noticeMessage ? (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {noticeMessage}
        </div>
      ) : null}

      {isCallActive && iceInfo && !iceInfo.turnConfigured ? (
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
          {iceInfo.stunConfigured
            ? 'STUN configured (no TURN relay). Restrictive firewalls may block direct peer connections.'
            : 'No STUN/TURN servers configured. Calls work on local networks; configure TURN for production NAT traversal.'}
        </div>
      ) : null}

      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
        {/* Remote Participant Video Frame */}
        <div className="relative aspect-video overflow-hidden rounded-lg border border-slate-200 bg-[#0F1B38] text-white">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            aria-label={`Remote video from ${remoteName}`}
            className={showRemoteVideo ? 'h-full w-full object-cover' : 'hidden'}
          />

          {!showRemoteVideo ? (
            <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center">
              <Avatar src={expectedRemoteProfile?.avatarUrl} name={remoteName} size="md" />
              <p className="mt-2 truncate max-w-full text-xs font-medium">{remoteName}</p>
              <p className="text-[11px] text-slate-300">
                {!isCallActive
                  ? `${remoteRoleLabel} — Start call to connect`
                  : !remotePeer
                    ? `Waiting for ${remoteRoleLabel.toLowerCase()} to join`
                    : callStatus === 'connecting' || callStatus === 'reconnecting'
                      ? 'Establishing media stream...'
                      : 'Camera is off'}
              </p>
            </div>
          ) : null}

          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-[#091229]/80 px-2.5 py-1.5 text-[11px]">
            <span className="truncate font-medium">
              {remoteName} · {remoteRoleLabel}
            </span>
            <div className="flex shrink-0 items-center gap-1.5 text-slate-200">
              {remotePeer?.screenSharing ? (
                <MonitorUp className="h-3.5 w-3.5 text-sky-300" aria-label="Sharing screen" />
              ) : null}
              {remotePeer ? (
                remotePeer.audioEnabled ? (
                  <Mic className="h-3.5 w-3.5 text-emerald-300" aria-label="Remote mic on" />
                ) : (
                  <MicOff className="h-3.5 w-3.5 text-rose-300" aria-label="Remote mic muted" />
                )
              ) : null}
            </div>
          </div>
        </div>

        {/* Local Participant Video Frame */}
        <div className="relative aspect-video overflow-hidden rounded-lg border border-slate-200 bg-slate-900 text-white">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            aria-label="Your local camera preview"
            className={
              showLocalVideo
                ? `h-full w-full ${mediaState.screenSharing ? 'object-contain bg-black' : 'object-cover'}`
                : 'hidden'
            }
          />

          {!showLocalVideo ? (
            <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center">
              <Avatar src={expectedLocalProfile?.avatarUrl} name={localName} size="md" />
              <p className="mt-2 truncate max-w-full text-xs font-medium">{localName}</p>
              <p className="text-[11px] text-slate-300">
                {!isCallActive
                  ? `You (${localRoleLabel})`
                  : !mediaState.hasVideoDevice
                    ? 'Audio only (no camera)'
                    : 'Camera off'}
              </p>
            </div>
          ) : null}

          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-slate-950/80 px-2.5 py-1.5 text-[11px]">
            <span className="truncate font-medium">
              {mediaState.screenSharing
                ? 'Sharing your screen'
                : `You · ${localRoleLabel}`}
            </span>
            {isCallActive ? (
              <div className="flex shrink-0 items-center gap-1.5 text-slate-200">
                {mediaState.audioEnabled ? (
                  <Mic className="h-3.5 w-3.5 text-emerald-300" aria-label="Microphone on" />
                ) : (
                  <MicOff className="h-3.5 w-3.5 text-rose-300" aria-label="Microphone muted" />
                )}
                {mediaState.videoEnabled && mediaState.hasVideoDevice ? (
                  <Video className="h-3.5 w-3.5 text-emerald-300" aria-label="Camera on" />
                ) : (
                  <VideoOff className="h-3.5 w-3.5 text-slate-400" aria-label="Camera off" />
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Call Controls */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-100">
        {!isCallActive ? (
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={readOnly || !userId || !accessToken}
            onClick={() => void controllerRef.current?.startCall()}
            className="w-full whitespace-nowrap"
          >
            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{readOnly ? 'Call Unavailable (Read-Only)' : 'Start Video Call'}</span>
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!mediaState.hasAudioDevice}
              aria-pressed={mediaState.audioEnabled}
              aria-label={mediaState.audioEnabled ? 'Mute microphone' : 'Unmute microphone'}
              onClick={() => controllerRef.current?.toggleAudio()}
              className={`whitespace-nowrap ${
                !mediaState.audioEnabled
                  ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                  : ''
              }`}
            >
              {mediaState.audioEnabled ? (
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{mediaState.audioEnabled ? 'Mute' : 'Unmute'}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!mediaState.hasVideoDevice}
              aria-pressed={mediaState.videoEnabled}
              aria-label={mediaState.videoEnabled ? 'Turn camera off' : 'Turn camera on'}
              onClick={() => controllerRef.current?.toggleVideo()}
              className={`whitespace-nowrap ${
                !mediaState.videoEnabled && mediaState.hasVideoDevice
                  ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : ''
              }`}
            >
              {mediaState.videoEnabled && mediaState.hasVideoDevice ? (
                <Video className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <VideoOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{mediaState.videoEnabled && mediaState.hasVideoDevice ? 'Cam On' : 'Cam Off'}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={mediaState.screenSharing}
              aria-label={
                mediaState.screenSharing ? 'Stop screen sharing' : 'Start screen sharing'
              }
              onClick={() => {
                if (mediaState.screenSharing) {
                  void controllerRef.current?.stopScreenShare();
                } else {
                  void controllerRef.current?.startScreenShare();
                }
              }}
              className={`whitespace-nowrap ${
                mediaState.screenSharing
                  ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A] hover:bg-blue-100'
                  : ''
              }`}
            >
              {mediaState.screenSharing ? (
                <MonitorOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <MonitorUp className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{mediaState.screenSharing ? 'Stop Share' : 'Share Screen'}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="End video call"
              onClick={() => controllerRef.current?.endCall()}
              className="whitespace-nowrap border-rose-200 bg-rose-600 text-white hover:bg-rose-700 hover:text-white"
            >
              <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>End Call</span>
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
