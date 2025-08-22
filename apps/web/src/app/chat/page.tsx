'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSocket } from '../socket-provider';

export default function ChatPage() {
  const router = useRouter();
  const socket = useSocket();
  const [name, setName] = useState<string>('');
  const [status, setStatus] = useState<'idle' | 'preflight' | 'queued' | 'matched' | 'connecting' | 'connected'>('preflight');
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaReady, setMediaReady] = useState<boolean>(false);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteIdRef = useRef<string | null>(null);

  useEffect(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('solmate:name') : '';
    if (!saved) {
      router.replace('/');
      return;
    }
    setName(saved);
  }, [router]);

  useEffect(() => {
    if (!socket || !name) return;

    const onConnect = () => {
      if (mediaReady) {
        socket.emit('join_queue', { name });
        setStatus('queued');
      }
    };

    const onMatchFound = async (payload: any) => {
      const peerId: string = payload?.peerId;
      if (!peerId) return;
      remoteIdRef.current = peerId;
      setStatus('matched');
      await ensureLocalStream();
      await createPeerConnection();

      if (socket.id && socket.id < peerId) {
        setStatus('connecting');
        const pc = pcRef.current!;
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('webrtc_offer', { to: peerId, sdp: offer });
      }
    };

    const onOffer = async (payload: any) => {
      const from: string = payload?.from;
      const sdp: RTCSessionDescriptionInit | undefined = payload?.sdp;
      if (!from || !sdp) return;
      remoteIdRef.current = from;
      await ensureLocalStream();
      await createPeerConnection();
      const pc = pcRef.current!;
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      setStatus('connecting');
      socket.emit('webrtc_answer', { to: from, sdp: answer });
    };

    const onAnswer = async (payload: any) => {
      const sdp: RTCSessionDescriptionInit | undefined = payload?.sdp;
      if (!sdp) return;
      const pc = pcRef.current;
      if (!pc) return;
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      setStatus('connected');
    };

    const onIce = async (payload: any) => {
      const candidate: RTCIceCandidateInit | undefined = payload?.candidate;
      if (!candidate) return;
      try {
        await pcRef.current?.addIceCandidate(candidate);
      } catch {}
    };

    socket.on('connect', onConnect);
    socket.on('match_found', onMatchFound);
    socket.on('webrtc_offer', onOffer);
    socket.on('webrtc_answer', onAnswer);
    socket.on('webrtc_ice', onIce);

    if (socket.connected && mediaReady) onConnect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('match_found', onMatchFound);
      socket.off('webrtc_offer', onOffer);
      socket.off('webrtc_answer', onAnswer);
      socket.off('webrtc_ice', onIce);
      try {
        socket.emit('leave_queue');
      } catch {}
      cleanupPeer();
    };
  }, [socket, name, mediaReady]);

  async function ensureLocalStream() {
    if (localStreamRef.current) return localStreamRef.current;
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    localStreamRef.current = stream;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }
    return stream;
  }

  async function createPeerConnection() {
    if (pcRef.current) return pcRef.current;
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
      ]
    });

    pc.onicecandidate = (e) => {
      if (e.candidate && remoteIdRef.current && socket) {
        socket.emit('webrtc_ice', { to: remoteIdRef.current, candidate: e.candidate });
      }
    };

    pc.ontrack = (e) => {
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = e.streams[0];
      }
    };

    const stream = await ensureLocalStream();
    for (const track of stream.getTracks()) {
      pc.addTrack(track, stream);
    }

    pcRef.current = pc;
    return pc;
  }

  function cleanupPeer() {
    try {
      const pc = pcRef.current;
      if (pc) {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.getSenders?.().forEach((s) => {
          try { s.track?.stop(); } catch {}
        });
        pc.close();
      }
    } catch {}
    pcRef.current = null;
    remoteIdRef.current = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
  }

  const onEnableMedia = async () => {
    setMediaError(null);
    try {
      await ensureLocalStream();
      setMediaReady(true);
      setStatus('idle');
    } catch (e: any) {
      setMediaError(e?.message || 'Permission denied. Please allow camera and mic.');
    }
  };

  useEffect(() => {
    if (socket?.connected && mediaReady) {
      try {
        socket.emit('join_queue', { name });
        setStatus('queued');
      } catch {}
    }
  }, [socket?.connected, mediaReady, name]);

  const onSkip = () => {
    try {
      socket?.emit('skip');
    } catch {}
    cleanupPeer();
    setStatus('queued');
  };

  return (
    <div className="min-h-screen bg-background text-foreground p-4 flex flex-col items-center">
      <div className="w-full max-w-4xl flex items-center justify-between mb-4">
        <div className="text-sm text-gray-700 dark:text-gray-300">Signed in as <span className="font-medium">{name}</span></div>
        <div className="text-xs text-gray-500">{status}</div>
        <div className="space-x-2">
          <button className="px-3 py-1.5 rounded bg-gray-100 dark:bg-neutral-800 text-gray-900 dark:text-gray-100 hover:bg-gray-200 dark:hover:bg-neutral-700">Mute</button>
          <button className="px-3 py-1.5 rounded bg-gray-100 dark:bg-neutral-800 text-gray-900 dark:text-gray-100 hover:bg-gray-200 dark:hover:bg-neutral-700">End</button>
          <button onClick={onSkip} className="px-3 py-1.5 rounded bg-black text-white hover:bg-black/90">Skip</button>
        </div>
      </div>

      {!mediaReady && (
        <div className="w-full max-w-4xl mb-4 p-4 border border-black/10 dark:border-white/10 rounded-lg bg-white dark:bg-neutral-900">
          <h2 className="text-lg font-semibold mb-2">Enable camera & mic</h2>
          <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">Allow access to start matching. You can change this anytime in your browser settings.</p>
          {mediaError && <div className="text-sm text-red-600 mb-2">{mediaError}</div>}
          <button onClick={onEnableMedia} className="px-4 py-2 rounded bg-black text-white hover:bg-black/90">Enable</button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-4xl">
        <video ref={localVideoRef} className="w-full rounded bg-neutral-900 aspect-video" autoPlay muted playsInline />
        <video ref={remoteVideoRef} className="w-full rounded bg-neutral-900 aspect-video" autoPlay playsInline />
      </div>
      {!socket && (
        <div className="mt-4 text-xs text-gray-600 dark:text-gray-400">Connecting to signaling...</div>
      )}
    </div>
  );
}
