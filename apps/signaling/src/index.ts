import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server } from 'socket.io';

const PORT = process.env.SIGNALING_PORT ? Number(process.env.SIGNALING_PORT) : 4000;
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || 'http://localhost:3000';

const app = express();
app.use(cors({ origin: ALLOWED_ORIGIN, credentials: true }));
app.get('/', (_req, res) => res.status(200).send('SolMate signaling online'));
app.get('/favicon.ico', (_req, res) => res.status(204).end());
app.get('/healthz', (_req, res) => res.status(200).send('ok'));

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: ALLOWED_ORIGIN,
    methods: ['GET', 'POST']
  }
});

type WaitingClient = { id: string, name?: string };
const waitingQueue: WaitingClient[] = [];

function tryMatch() {
  while (waitingQueue.length >= 2) {
    const a = waitingQueue.shift()!;
    const b = waitingQueue.shift()!;
    io.to(a.id).emit('match_found', { peerId: b.id });
    io.to(b.id).emit('match_found', { peerId: a.id });
  }
}

io.on('connection', (socket) => {
  console.log(`[signaling] connected ${socket.id}`);
  socket.emit('hello', { id: socket.id, ts: Date.now() });

  socket.on('join_queue', (payload: { name?: string }) => {
    if (!waitingQueue.find(c => c.id === socket.id)) {
      waitingQueue.push({ id: socket.id, name: payload?.name });
      tryMatch();
    }
  });

  socket.on('leave_queue', () => {
    const idx = waitingQueue.findIndex(c => c.id === socket.id);
    if (idx >= 0) waitingQueue.splice(idx, 1);
  });

  socket.on('skip', () => {
    // requeue to the end
    const idx = waitingQueue.findIndex(c => c.id === socket.id);
    if (idx >= 0) waitingQueue.splice(idx, 1);
    waitingQueue.push({ id: socket.id });
    tryMatch();
  });

  // SDP/ICE relay
  socket.on('webrtc_offer', ({ to, sdp }) => {
    io.to(to).emit('webrtc_offer', { from: socket.id, sdp });
  });
  socket.on('webrtc_answer', ({ to, sdp }) => {
    io.to(to).emit('webrtc_answer', { from: socket.id, sdp });
  });
  socket.on('webrtc_ice', ({ to, candidate }) => {
    io.to(to).emit('webrtc_ice', { from: socket.id, candidate });
  });

  socket.on('disconnect', (reason) => {
    const idx = waitingQueue.findIndex(c => c.id === socket.id);
    if (idx >= 0) waitingQueue.splice(idx, 1);
    console.log(`[signaling] disconnected ${socket.id} reason=${reason}`);
  });
});

server.listen(PORT, () => {
  console.log(`[signaling] listening on http://localhost:${PORT} (origin: ${ALLOWED_ORIGIN})`);
});

server.on('error', (err: any) => {
  if (err && (err.code === 'EADDRINUSE' || err.code === 'EACCES')) {
    console.error(`[signaling] Port ${PORT} unavailable (${err.code}). Set SIGNALING_PORT to override.`);
    process.exit(1);
  }
  throw err;
});
