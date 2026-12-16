import type {
  CallJoinAck,
  CallPeerInfo,
  RelayedCallMediaStatePayload,
  RelayedIceCandidatePayload,
  RelayedRtpSessionDescriptionPayload,
} from '../../backend/src/realtime/socketContracts';
import type { UserRole } from '../types/user';
import type {
  CallStatus,
  MediaStateSnapshot,
  RemotePeerState,
  RtcConfigResponse,
} from '../types/workspace';
import {
  acquireSessionSocket,
  releaseSessionSocket,
  type AppSocket,
} from './socketService';

export interface WebRtcCallCallbacks {
  onStatusChange?: (status: CallStatus) => void;
  onLocalStreamChange?: (stream: MediaStream | null) => void;
  onRemoteStreamChange?: (stream: MediaStream | null) => void;
  onMediaStateChange?: (state: MediaStateSnapshot) => void;
  onRemotePeerChange?: (peer: RemotePeerState | null) => void;
  onRtcConfigLoaded?: (config: { stunConfigured: boolean; turnConfigured: boolean }) => void;
  onNotice?: (notice: string | null) => void;
  onError?: (message: string | null) => void;
}

export interface CreateWebRtcCallParams {
  sessionId: string;
  userId: string;
  role: UserRole;
  accessToken: string;
  callbacks?: WebRtcCallCallbacks;
}

export interface WebRtcCallController {
  startCall: () => Promise<void>;
  endCall: () => void;
  toggleAudio: () => void;
  toggleVideo: () => void;
  startScreenShare: () => Promise<void>;
  stopScreenShare: () => Promise<void>;
  destroy: () => void;
}

function mapMediaDeviceError(error: unknown): string {
  if (error instanceof DOMException || error instanceof Error) {
    const name = error.name;
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'Camera or microphone permission was denied. Allow access in your browser settings and try again.';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'No microphone or camera was found on this device.';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return 'Your camera or microphone is currently in use by another application or browser tab.';
    }
    if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
      return 'The selected camera or microphone could not satisfy the required media constraints.';
    }
    if (name === 'AbortError') {
      return 'Media device initialization was aborted. Please try starting the call again.';
    }
    return error.message;
  }
  return 'Unable to access your camera or microphone.';
}

function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL?.trim() ?? '';
  if (configured.length > 0) {
    return configured.replace(/\/$/, '');
  }
  return '';
}

async function fetchSessionRtcConfig(
  sessionId: string,
  accessToken: string
): Promise<RtcConfigResponse> {
  const baseUrl = getApiBaseUrl();
  const response = await fetch(`${baseUrl}/api/sessions/${sessionId}/rtc-config`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const payload = (await response.json().catch(() => ({}))) as Partial<RtcConfigResponse> & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(
      payload.error ?? 'Unable to load WebRTC connection configuration for this session.'
    );
  }

  return {
    iceServers: Array.isArray(payload.iceServers) ? payload.iceServers : [],
    stunConfigured: Boolean(payload.stunConfigured),
    turnConfigured: Boolean(payload.turnConfigured),
  };
}

function toRemotePeerState(peer: CallPeerInfo): RemotePeerState {
  return {
    userId: peer.userId,
    displayName: peer.displayName,
    role: peer.role,
    audioEnabled: peer.audioEnabled,
    videoEnabled: peer.videoEnabled,
    screenSharing: peer.screenSharing,
  };
}

export function createWebRtcCallController(
  params: CreateWebRtcCallParams
): WebRtcCallController {
  const { sessionId, userId, role, accessToken, callbacks } = params;

  let destroyed = false;
  let inCall = false;
  let currentStatus: CallStatus = 'idle';
  let socket: AppSocket | null = null;
  let peerConnection: RTCPeerConnection | null = null;
  let videoSender: RTCRtpSender | null = null;
  let localStream: MediaStream | null = null;
  let screenStream: MediaStream | null = null;
  let remoteStream: MediaStream | null = null;
  let remotePeer: RemotePeerState | null = null;
  let iceServers: RTCIceServer[] = [];
  let turnConfigured = false;
  let pendingIceCandidates: RTCIceCandidateInit[] = [];
  let iceRestartAttempted = false;
  let isNegotiating = false;

  let mediaState: MediaStateSnapshot = {
    audioEnabled: true,
    videoEnabled: true,
    screenSharing: false,
    hasAudioDevice: false,
    hasVideoDevice: false,
  };

  function setStatus(next: CallStatus) {
    if (destroyed) return;
    currentStatus = next;
    callbacks?.onStatusChange?.(next);
  }

  function emitMediaState() {
    if (!destroyed) {
      callbacks?.onMediaStateChange?.({ ...mediaState });
    }
    if (inCall && socket?.connected) {
      socket.emit('call:media-state', {
        sessionId,
        audioEnabled: mediaState.audioEnabled,
        videoEnabled: mediaState.videoEnabled,
        screenSharing: mediaState.screenSharing,
      });
    }
  }

  function clearRemoteStream() {
    if (remoteStream) {
      remoteStream.getTracks().forEach((track) => track.stop());
      remoteStream = null;
    }
    callbacks?.onRemoteStreamChange?.(null);
  }

  function closePeerConnection() {
    pendingIceCandidates = [];
    iceRestartAttempted = false;
    isNegotiating = false;
    videoSender = null;

    if (peerConnection) {
      peerConnection.onicecandidate = null;
      peerConnection.ontrack = null;
      peerConnection.oniceconnectionstatechange = null;
      peerConnection.onconnectionstatechange = null;
      peerConnection.close();
      peerConnection = null;
    }

    clearRemoteStream();
  }

  function stopLocalTracks() {
    if (screenStream) {
      screenStream.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
      screenStream = null;
    }
    if (localStream) {
      localStream.getTracks().forEach((track) => track.stop());
      localStream = null;
    }
    callbacks?.onLocalStreamChange?.(null);
  }

  function ensurePeerConnection(): RTCPeerConnection {
    if (peerConnection) {
      return peerConnection;
    }

    const pc = new RTCPeerConnection({ iceServers });
    peerConnection = pc;
    remoteStream = new MediaStream();

    const audioTrack = localStream?.getAudioTracks()[0] ?? null;
    const cameraTrack = localStream?.getVideoTracks()[0] ?? null;
    const activeScreenTrack = screenStream?.getVideoTracks()[0] ?? null;

    if (audioTrack && localStream) {
      pc.addTrack(audioTrack, localStream);
    }

    if (activeScreenTrack && screenStream) {
      videoSender = pc.addTrack(activeScreenTrack, screenStream);
    } else if (cameraTrack && localStream) {
      videoSender = pc.addTrack(cameraTrack, localStream);
    } else {
      // Reserve a sendrecv video transceiver so audio-only peers can still receive video or start screen sharing without SDP renegotiation
      const transceiver = pc.addTransceiver('video', { direction: 'sendrecv' });
      videoSender = transceiver.sender;
    }

    pc.onicecandidate = (event) => {
      if (!event.candidate || !socket?.connected || !inCall) return;
      socket.emit('call:ice-candidate', {
        sessionId,
        candidate: event.candidate.candidate,
        sdpMid: event.candidate.sdpMid,
        sdpMLineIndex: event.candidate.sdpMLineIndex,
        usernameFragment: event.candidate.usernameFragment,
      });
    };

    pc.ontrack = (event) => {
      if (destroyed) return;
      if (!remoteStream) {
        remoteStream = new MediaStream();
      }
      const existingIds = new Set(remoteStream.getTracks().map((t) => t.id));
      if (!existingIds.has(event.track.id)) {
        remoteStream.addTrack(event.track);
      }
      callbacks?.onRemoteStreamChange?.(new MediaStream(remoteStream.getTracks()));
    };

    pc.oniceconnectionstatechange = () => {
      if (destroyed || !inCall) return;
      const state = pc.iceConnectionState;
      if (state === 'connected' || state === 'completed') {
        iceRestartAttempted = false;
        callbacks?.onError?.(null);
        setStatus('connected');
      } else if (state === 'disconnected') {
        setStatus('reconnecting');
      } else if (state === 'failed') {
        if (role === 'mentor' && remotePeer && !iceRestartAttempted) {
          iceRestartAttempted = true;
          setStatus('reconnecting');
          pc.restartIce();
          void createAndSendOffer({ iceRestart: true });
        } else {
          setStatus('error');
          callbacks?.onError?.(
            turnConfigured
              ? 'Peer-to-peer connection failed. Please check your network and try reconnecting.'
              : 'Direct peer-to-peer connection failed across networks. Configure TURN relay servers on the backend for restrictive firewalls.'
          );
        }
      }
    };

    pc.onconnectionstatechange = () => {
      if (destroyed || !inCall) return;
      const state = pc.connectionState;
      if (state === 'connected') {
        callbacks?.onError?.(null);
        setStatus('connected');
      } else if (state === 'connecting') {
        if (currentStatus !== 'connected') {
          setStatus('connecting');
        }
      } else if (state === 'disconnected') {
        setStatus('reconnecting');
      } else if (state === 'failed') {
        if (role !== 'mentor' || iceRestartAttempted) {
          setStatus('error');
        }
      }
    };

    return pc;
  }

  async function flushPendingIceCandidates(pc: RTCPeerConnection): Promise<void> {
    if (!pc.remoteDescription || pendingIceCandidates.length === 0) return;
    const queued = pendingIceCandidates.splice(0, pendingIceCandidates.length);
    for (const candidateInit of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidateInit));
      } catch {
        // Ignore stale ICE candidates from superseded offers
      }
    }
  }

  async function createAndSendOffer(options?: { iceRestart?: boolean }): Promise<void> {
    if (destroyed || !inCall || !socket?.connected || isNegotiating) return;
    isNegotiating = true;
    try {
      const pc = ensurePeerConnection();
      setStatus(options?.iceRestart ? 'reconnecting' : 'connecting');

      const offer = await pc.createOffer(
        options?.iceRestart ? { iceRestart: true } : undefined
      );
      if (destroyed || !inCall) return;

      await pc.setLocalDescription(offer);
      if (offer.sdp && socket?.connected) {
        socket.emit('call:offer', {
          sessionId,
          type: 'offer',
          sdp: offer.sdp,
        });
      }
    } catch (err) {
      if (!destroyed) {
        setStatus('error');
        callbacks?.onError?.(
          err instanceof Error ? err.message : 'Unable to create WebRTC call offer.'
        );
      }
    } finally {
      isNegotiating = false;
    }
  }

  function joinCallRoom() {
    if (destroyed || !inCall || !socket?.connected) return;

    socket.emit(
      'call:join',
      {
        sessionId,
        audioEnabled: mediaState.audioEnabled,
        videoEnabled: mediaState.videoEnabled,
        screenSharing: mediaState.screenSharing,
      },
      (ack: CallJoinAck) => {
        if (destroyed || !inCall) return;

        if (!ack || !ack.ok) {
          setStatus('error');
          callbacks?.onError?.(ack?.error ?? 'Unable to join the video call room.');
          return;
        }

        callbacks?.onError?.(null);

        if (ack.remotePeer) {
          remotePeer = toRemotePeerState(ack.remotePeer);
          callbacks?.onRemotePeerChange?.(remotePeer);
        } else {
          remotePeer = null;
          callbacks?.onRemotePeerChange?.(null);
        }

        if (ack.remoteOnline && ack.shouldInitiate) {
          void createAndSendOffer();
        } else if (ack.remoteOnline) {
          setStatus('connecting');
        } else {
          setStatus('waiting_for_peer');
        }
      }
    );
  }

  const handleSocketConnect = () => {
    if (destroyed || !inCall) return;
    joinCallRoom();
  };

  const handleSocketDisconnect = () => {
    if (destroyed || !inCall) return;
    setStatus('reconnecting');
  };

  const handleSocketConnectError = (err: Error) => {
    if (destroyed || !inCall) return;
    setStatus('error');
    callbacks?.onError?.(
      err instanceof Error ? err.message : 'Call signaling connection failed.'
    );
  };

  const handlePeerJoined = (payload: { sessionId: string; peer: CallPeerInfo }) => {
    if (destroyed || !inCall || payload.sessionId !== sessionId) return;
    remotePeer = toRemotePeerState(payload.peer);
    callbacks?.onRemotePeerChange?.(remotePeer);
    callbacks?.onError?.(null);

    closePeerConnection();
    if (role === 'mentor') {
      void createAndSendOffer();
    } else {
      setStatus('connecting');
    }
  };

  const handlePeerLeft = (payload: { sessionId: string; userId: string }) => {
    if (destroyed || !inCall || payload.sessionId !== sessionId) return;
    if (remotePeer && remotePeer.userId === payload.userId) {
      remotePeer = null;
      callbacks?.onRemotePeerChange?.(null);
    }
    closePeerConnection();
    setStatus('waiting_for_peer');
  };

  const handleOffer = async (payload: RelayedRtpSessionDescriptionPayload) => {
    if (destroyed || !inCall || payload.sessionId !== sessionId) return;
    try {
      closePeerConnection();
      const pc = ensurePeerConnection();
      setStatus('connecting');

      await pc.setRemoteDescription(
        new RTCSessionDescription({ type: 'offer', sdp: payload.sdp })
      );
      await flushPendingIceCandidates(pc);

      const answer = await pc.createAnswer();
      if (destroyed || !inCall) return;

      await pc.setLocalDescription(answer);
      if (answer.sdp && socket?.connected) {
        socket.emit('call:answer', {
          sessionId,
          type: 'answer',
          sdp: answer.sdp,
        });
      }
    } catch (err) {
      if (!destroyed) {
        setStatus('error');
        callbacks?.onError?.(
          err instanceof Error ? err.message : 'Unable to answer incoming WebRTC offer.'
        );
      }
    }
  };

  const handleAnswer = async (payload: RelayedRtpSessionDescriptionPayload) => {
    if (destroyed || !inCall || payload.sessionId !== sessionId || !peerConnection) return;
    try {
      if (peerConnection.signalingState !== 'have-local-offer') {
        return;
      }
      await peerConnection.setRemoteDescription(
        new RTCSessionDescription({ type: 'answer', sdp: payload.sdp })
      );
      await flushPendingIceCandidates(peerConnection);
    } catch (err) {
      if (!destroyed) {
        setStatus('error');
        callbacks?.onError?.(
          err instanceof Error ? err.message : 'Unable to process remote WebRTC answer.'
        );
      }
    }
  };

  const handleIceCandidate = async (payload: RelayedIceCandidatePayload) => {
    if (destroyed || !inCall || payload.sessionId !== sessionId) return;
    const candidateInit: RTCIceCandidateInit = {
      candidate: payload.candidate,
      sdpMid: payload.sdpMid ?? undefined,
      sdpMLineIndex: payload.sdpMLineIndex ?? undefined,
      usernameFragment: payload.usernameFragment ?? undefined,
    };

    if (peerConnection && peerConnection.remoteDescription) {
      try {
        await peerConnection.addIceCandidate(new RTCIceCandidate(candidateInit));
      } catch {
        // Ignore stale candidates
      }
    } else {
      pendingIceCandidates.push(candidateInit);
    }
  };

  const handleRemoteMediaState = (payload: RelayedCallMediaStatePayload) => {
    if (destroyed || !inCall || payload.sessionId !== sessionId) return;
    if (remotePeer && remotePeer.userId === payload.fromUserId) {
      remotePeer = {
        ...remotePeer,
        audioEnabled: payload.audioEnabled,
        videoEnabled: payload.videoEnabled,
        screenSharing: payload.screenSharing,
      };
      callbacks?.onRemotePeerChange?.(remotePeer);
    }
  };

  const handleCallError = (payload: { sessionId: string; message: string }) => {
    if (destroyed || payload.sessionId !== sessionId) return;
    callbacks?.onError?.(payload.message);
  };

  function attachSocketHandlers(activeSocket: AppSocket) {
    activeSocket.on('connect', handleSocketConnect);
    activeSocket.on('disconnect', handleSocketDisconnect);
    activeSocket.on('connect_error', handleSocketConnectError);
    activeSocket.on('call:peer-joined', handlePeerJoined);
    activeSocket.on('call:peer-left', handlePeerLeft);
    activeSocket.on('call:offer', handleOffer);
    activeSocket.on('call:answer', handleAnswer);
    activeSocket.on('call:ice-candidate', handleIceCandidate);
    activeSocket.on('call:media-state', handleRemoteMediaState);
    activeSocket.on('call:error', handleCallError);
  }

  function detachSocketHandlers(activeSocket: AppSocket) {
    activeSocket.off('connect', handleSocketConnect);
    activeSocket.off('disconnect', handleSocketDisconnect);
    activeSocket.off('connect_error', handleSocketConnectError);
    activeSocket.off('call:peer-joined', handlePeerJoined);
    activeSocket.off('call:peer-left', handlePeerLeft);
    activeSocket.off('call:offer', handleOffer);
    activeSocket.off('call:answer', handleAnswer);
    activeSocket.off('call:ice-candidate', handleIceCandidate);
    activeSocket.off('call:media-state', handleRemoteMediaState);
    activeSocket.off('call:error', handleCallError);
  }

  function teardownCall(nextStatus: CallStatus) {
    inCall = false;
    if (socket) {
      if (socket.connected) {
        socket.emit('call:leave', { sessionId });
      }
      detachSocketHandlers(socket);
      releaseSessionSocket(sessionId, socket);
      socket = null;
    }

    closePeerConnection();
    stopLocalTracks();
    remotePeer = null;
    callbacks?.onRemotePeerChange?.(null);

    mediaState = {
      audioEnabled: true,
      videoEnabled: true,
      screenSharing: false,
      hasAudioDevice: false,
      hasVideoDevice: false,
    };
    callbacks?.onMediaStateChange?.({ ...mediaState });
    setStatus(nextStatus);
  }

  const handlePageHide = () => {
    if (inCall) {
      teardownCall('disconnected');
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', handlePageHide);
  }

  async function acquireLocalMedia(): Promise<MediaStream> {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      throw new Error(
        'Camera and microphone access require HTTPS or localhost in a supported browser.'
      );
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
      });
      callbacks?.onNotice?.(null);
      return stream;
    } catch (err) {
      if (
        err instanceof DOMException &&
        (err.name === 'NotFoundError' ||
          err.name === 'DevicesNotFoundError' ||
          err.name === 'OverconstrainedError')
      ) {
        // Fallback to audio-only when no camera is attached
        const audioOnlyStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });
        callbacks?.onNotice?.('No camera detected. Joined the call with audio only.');
        return audioOnlyStream;
      }
      throw err;
    }
  }

  return {
    async startCall() {
      if (destroyed || inCall) return;
      callbacks?.onError?.(null);
      callbacks?.onNotice?.(null);
      setStatus('requesting_media');

      try {
        const rtcConfig = await fetchSessionRtcConfig(sessionId, accessToken);
        if (destroyed) return;

        iceServers = rtcConfig.iceServers;
        turnConfigured = rtcConfig.turnConfigured;
        callbacks?.onRtcConfigLoaded?.({
          stunConfigured: rtcConfig.stunConfigured,
          turnConfigured: rtcConfig.turnConfigured,
        });

        const stream = await acquireLocalMedia();
        if (destroyed) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        localStream = stream;
        const hasAudio = stream.getAudioTracks().length > 0;
        const hasVideo = stream.getVideoTracks().length > 0;

        mediaState = {
          audioEnabled: hasAudio,
          videoEnabled: hasVideo,
          screenSharing: false,
          hasAudioDevice: hasAudio,
          hasVideoDevice: hasVideo,
        };

        callbacks?.onLocalStreamChange?.(stream);
        callbacks?.onMediaStateChange?.({ ...mediaState });

        inCall = true;
        socket = acquireSessionSocket(sessionId, userId, accessToken);
        attachSocketHandlers(socket);

        if (socket.connected) {
          joinCallRoom();
        } else {
          setStatus('connecting');
        }
      } catch (err) {
        stopLocalTracks();
        inCall = false;
        setStatus('error');
        callbacks?.onError?.(mapMediaDeviceError(err));
      }
    },

    endCall() {
      if (destroyed) return;
      callbacks?.onError?.(null);
      callbacks?.onNotice?.(null);
      teardownCall('idle');
    },

    toggleAudio() {
      if (destroyed || !inCall || !localStream) return;
      const audioTracks = localStream.getAudioTracks();
      if (audioTracks.length === 0) return;

      const nextEnabled = !mediaState.audioEnabled;
      audioTracks.forEach((track) => {
        track.enabled = nextEnabled;
      });
      mediaState = { ...mediaState, audioEnabled: nextEnabled };
      emitMediaState();
    },

    toggleVideo() {
      if (destroyed || !inCall || !localStream) return;
      const videoTracks = localStream.getVideoTracks();
      if (videoTracks.length === 0) return;

      const nextEnabled = !mediaState.videoEnabled;
      videoTracks.forEach((track) => {
        track.enabled = nextEnabled;
      });
      mediaState = { ...mediaState, videoEnabled: nextEnabled };
      emitMediaState();
    },

    async startScreenShare() {
      if (destroyed || !inCall || mediaState.screenSharing) return;
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getDisplayMedia !== 'function'
      ) {
        callbacks?.onError?.('Screen sharing is not supported in this browser.');
        return;
      }

      try {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });
        if (destroyed || !inCall) {
          displayStream.getTracks().forEach((track) => track.stop());
          return;
        }

        const screenTrack = displayStream.getVideoTracks()[0];
        if (!screenTrack) {
          displayStream.getTracks().forEach((track) => track.stop());
          return;
        }

        screenStream = displayStream;
        screenTrack.onended = () => {
          void this.stopScreenShare();
        };

        if (videoSender) {
          await videoSender.replaceTrack(screenTrack);
        }

        mediaState = { ...mediaState, screenSharing: true };
        callbacks?.onLocalStreamChange?.(displayStream);
        emitMediaState();
      } catch (err) {
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          // User dismissed the browser screen picker; keep the active call unchanged
          return;
        }
        callbacks?.onError?.(
          err instanceof Error ? err.message : 'Unable to start screen sharing.'
        );
      }
    },

    async stopScreenShare() {
      if (destroyed || !mediaState.screenSharing) return;

      if (screenStream) {
        screenStream.getTracks().forEach((track) => {
          track.onended = null;
          track.stop();
        });
        screenStream = null;
      }

      const cameraTrack = localStream?.getVideoTracks()[0] ?? null;
      if (cameraTrack) {
        cameraTrack.enabled = mediaState.videoEnabled;
      }

      if (videoSender) {
        try {
          await videoSender.replaceTrack(cameraTrack);
        } catch {
          // Peer connection may already be closed
        }
      }

      mediaState = { ...mediaState, screenSharing: false };
      callbacks?.onLocalStreamChange?.(localStream);
      emitMediaState();
    },

    destroy() {
      if (destroyed) return;
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', handlePageHide);
      }
      teardownCall('idle');
      destroyed = true;
    },
  };
}
