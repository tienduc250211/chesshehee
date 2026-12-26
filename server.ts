import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { GameError } from './server/game';
import { Rooms } from './server/rooms';

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 });
const sockets = new Map<string, WebSocket>();
const legacy = path.join(homedir(), '.openchess.sqlite');
const database = process.env.CHESS_DB || (existsSync(legacy) ? legacy : path.join(homedir(), '.chesshehee.sqlite'));
const rooms = new Rooms(database, (id, state) => {
  const socket = sockets.get(id);
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ ...state, now: Date.now() }));
});
setInterval(() => rooms.tick(Date.now()), 250).unref();

// A guest proves possession of a private, random tab key. Never expose seat IDs in room views.
function identity(key: unknown) {
  if (typeof key !== 'string' || !/^[0-9a-f]{64}$/.test(key)) {
    throw new GameError('Thiếu khóa phiên chơi.', 401);
  }
  return createHash('sha256').update(key).digest('hex');
}

const limits = new Map<string, { count: number; until: number }>();
function limit(ip: string) {
  const now = Date.now();
  let slot = limits.get(ip);
  if (!slot || now >= slot.until) {
    slot = { count: 0, until: now + 10000 };
    limits.set(ip, slot);
  }
  if (++slot.count > 250) throw new GameError('Quá nhiều yêu cầu. Hãy thử lại sau vài giây.', 429);
}
setInterval(() => {
  for (const [ip, slot] of limits) if (slot.until <= Date.now()) limits.delete(ip);
}, 30000).unref();

function failure(error: unknown) {
  if (error instanceof GameError) return error;
  console.error(error);
  return new GameError('Lỗi máy chủ.', 500);
}

app.use('/api', express.json({ limit: '8kb' }), (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.get('/api/health', (_req, res) => res.json({ status: 'ok', ...rooms.stats, timestamp: Date.now() }));

function endpoint(action: string): express.RequestHandler {
  return (req, res) => {
    try {
      limit(req.socket.remoteAddress || '');
      const id = identity(req.get('X-Guest-Key'));
      const result = rooms.execute(id, action, { ...req.body, ...req.params });
      res.json({ ...result, now: Date.now() });
    } catch (err) {
      const error = failure(err);
      res.status(error.status).json({ error: error.message });
    }
  };
}
app.get('/api/matchmaking/poll', endpoint('poll'));
app.get('/api/rooms/:roomId/sync', endpoint('sync'));
app.post('/api/matchmaking/join', endpoint('join_pool'));
app.post('/api/matchmaking/leave', endpoint('leave_pool'));
app.post('/api/rooms/create', endpoint('create_room'));
app.post('/api/rooms/join', endpoint('join_room'));
for (const [route, action] of Object.entries({
  move: 'make_move', resign: 'resign', 'offer-draw': 'offer_draw', 'accept-draw': 'accept_draw',
  'decline-draw': 'decline_draw', chat: 'chat_message', cancel: 'cancel_room',
})) app.post('/api/rooms/:roomId/' + route, endpoint(action));
app.use('/api', (_req, res) => res.status(404).json({ error: 'Đường dẫn không hợp lệ.' }));

server.on('upgrade', (req, socket, head) => {
  if (req.url !== '/ws') {
    if (process.env.NODE_ENV === 'production') socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req));
});
wss.on('connection', (ws, req) => {
  let id = '';
  const timeout = setTimeout(() => ws.close(), 5000);
  ws.on('error', () => ws.terminate());
  ws.on('close', () => {
    clearTimeout(timeout);
    if (sockets.get(id) === ws) sockets.delete(id);
  });
  ws.on('message', raw => {
    try {
      limit(req.socket.remoteAddress || '');
      const data = JSON.parse(raw.toString());
      if (!id) {
        id = identity(data?.key);
        clearTimeout(timeout);
        sockets.get(id)?.close();
        sockets.set(id, ws);
        ws.send(JSON.stringify({ ready: true }));
        return;
      }
      if (sockets.get(id) !== ws) return;
      const result = rooms.execute(id, data.type, data);
      ws.send(JSON.stringify({ ...result, now: Date.now() }));
    } catch (err) {
      const error = err instanceof SyntaxError ? new GameError('Dữ liệu không hợp lệ.') : failure(err);
      ws.send(JSON.stringify({ error: error.message }));
    }
  });
});

async function start() {
  if (process.env.NODE_ENV !== 'production' && !process.argv[1].endsWith('.cjs')) {
    const { createServer } = await import('vite');
    const vite = await createServer({ server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const dist = path.resolve('dist');
    app.use(express.static(dist));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
  server.listen(Number(process.env.PORT ?? 3000), () => {
    console.log('chesshehee listening on port', (server.address() as import('node:net').AddressInfo).port);
  });
}

start();
