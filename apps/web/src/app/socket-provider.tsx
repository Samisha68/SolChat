'use client';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { io, Socket } from 'socket.io-client';

const SocketContext = createContext<Socket | null>(null);

export const SocketProvider = ({ children }: { children: React.ReactNode }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [status, setStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');

  const url = useMemo(() => {
    const host = process.env.NEXT_PUBLIC_SIGNALING_URL || 'http://localhost:4000';
    return host;
  }, []);

  useEffect(() => {
    setStatus('connecting');
    const s = io(url, { transports: ['websocket'], withCredentials: true });
    setSocket(s);

    s.on('connect', () => setStatus('connected'));
    s.on('disconnect', () => setStatus('disconnected'));

    return () => {
      s.close();
    };
  }, [url]);

  return (
    <SocketContext.Provider value={socket}>
      <div className="fixed top-2 right-2 text-xs text-gray-500 bg-white/70 px-2 py-1 rounded">socket: {status}</div>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => useContext(SocketContext);
