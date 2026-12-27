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

const servesBuild = process.env.NODE_ENV === 'production' || process.argv[1]?.endsWith('.cjs');
const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT phải là số từ 0 đến 65535.');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 });
const sockets = new Map<string, Map<WebSocket, string | undefined>>();
const legacy = path.join(homedir(), '.openchess.sqlite');
const database = process.env.CHESS_DB || (existsSync(legacy) ? legacy : path.join(homedir(), '.chesshehee.sqlite'));
const rooms = new Rooms(database, (id, state) => {
  for (const [socket, session] of sockets.get(id) ?? []) {
    if (session && !rooms.social.session(session)) { socket.close(1008); continue; }
    if (socket.readyState !== WebSocket.OPEN) continue;
    if (socket.bufferedAmount > 512 * 1024) socket.terminate();
    else socket.send(JSON.stringify({ ...state, now: Date.now() }));
  }
});
let lastTickError = 0;
setInterval(() => {
  try {
    rooms.tick(Date.now());
  } catch (error) {
    const now = Date.now();
    if (now - lastTickError >= 10000) {
      lastTickError = now;
      console.error('Không lưu được cập nhật phòng.', error);
    }
  }
}, 250).unref();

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

app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
}, express.json({ limit: '8kb' }));
app.get('/api/health', (_req, res) => res.json({ status: 'ok', ...rooms.stats, timestamp: Date.now() }));

const social = rooms.social;
function token(req: http.IncomingMessage) {
  return /(?:^|;\s*)chesshehee_session=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
}

function actor(req: http.IncomingMessage, guestKey?: unknown) {
  const session = token(req);
  const account = social.session(session);
  if (account) return account;
  if (session) throw new GameError('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.', 401);
  return identity(guestKey);
}

function sameSitePost(req: express.Request) {
  if (req.method === 'POST' && !req.is('application/json')) {
    throw new GameError('Yêu cầu cần dữ liệu JSON.', 415);
  }
}

function api(handler: (req: express.Request, res: express.Response) => unknown): express.RequestHandler {
  return async (req,res) => {
    try {
      limit(req.socket.remoteAddress || '');
      sameSitePost(req);
      await handler(req,res);
    } catch (err) {
      const error = failure(err);
      res.status(error.status).json({ error: error.message });
    }
  };
}

function requireAccount(req: express.Request) {
  const id = social.session(token(req));
  if (!id) throw new GameError('Bạn cần đăng nhập.', 401);
  return id;
}

function disconnectSession(session?: string) {
  if (!session) return;
  for (const clients of sockets.values()) {
    for (const [socket, activeSession] of clients) {
      if (activeSession === session) socket.close(1008, 'Session ended');
    }
  }
}

const cookieOptions = (req: express.Request) => ({
  httpOnly: true, sameSite: 'strict' as const, path: '/',
  secure: req.secure || req.get('X-Forwarded-Proto') === 'https',
});

const authAttempts = new Map<string, { count: number; until: number }>();
setInterval(() => {
  for (const [key, value] of authAttempts) if (value.until <= Date.now()) authAttempts.delete(key);
}, 60000).unref();
for (const register of [true,false]) app.post('/api/account/' + (register ? 'register' : 'login'), api(async (req,res) => {
  const key = req.socket.remoteAddress || '';
  const now = Date.now();
  let entry = authAttempts.get(key);
  if (!entry || entry.until <= now) {
    entry = { count: 0, until: now + 60000 };
    authAttempts.set(key,entry);
  }
  if (++entry.count > 15) throw new GameError('Thử lại sau một phút nhé.', 429);
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    throw new GameError('Thiếu thông tin tài khoản.');
  }
  const previous = token(req);
  const result = await social.authenticate(req.body, register, previous);
  disconnectSession(previous);
  res.cookie('chesshehee_session', result.token, { ...cookieOptions(req), maxAge: 30 * 86400000 });
  res.json({ account: result.account });
}));
app.get('/api/account', api((req,res) => {
  const session = token(req);
  const account = social.account(social.session(session) ?? '') ?? null;
  if (session && !account) res.clearCookie('chesshehee_session', cookieOptions(req));
  res.json({ account });
}));
app.post('/api/account/logout', api((req,res) => {
  const session = token(req);
  social.logout(session);
  disconnectSession(session);
  res.clearCookie('chesshehee_session',cookieOptions(req)).json({});
}));
app.get('/api/friends', api((req,res) => {
  const id = requireAccount(req);
  const state = rooms.execute(id,'poll',{});
  res.json({ ...social.dashboard(id), roomId: 'roomId' in state ? state.roomId : undefined });
}));
app.post('/api/friends/invite', api((req,res) => {
  social.invite(requireAccount(req),req.body);
  res.json({});
}));
app.post('/api/friends/invite/:id/respond', api((req,res) => {
  if (typeof req.body.accept !== 'boolean') throw new GameError('Thiếu phản hồi.');
  const roomId = social.respond(requireAccount(req),req.params.id,req.body.accept, invite => rooms.acceptGame(invite));
  res.json({ roomId });
}));
app.get('/api/rankings/:mode', api((req,res) => res.json({ players: social.ranking(req.params.mode) })));

function endpoint(action: string): express.RequestHandler {
  return (req, res) => {
    try {
      limit(req.socket.remoteAddress || '');
      sameSitePost(req);
      const id = actor(req,req.get('X-Guest-Key'));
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
const apiBodyError: express.ErrorRequestHandler = (err, _req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Thông tin gửi lên không đúng định dạng.' });
  } else if (err.type === 'entity.too.large') {
    res.status(413).json({ error: 'Thông tin gửi lên quá dài.' });
  } else {
    next(err);
  }
};
app.use('/api', apiBodyError);

server.on('upgrade', (req, socket, head) => {
  if (req.url !== '/ws') {
    if (servesBuild) socket.destroy();
    return;
  }
  const origin = req.headers.origin;
  try {
    if (origin && new URL(origin).host !== (req.headers['x-forwarded-host'] || req.headers.host)) return socket.destroy();
  } catch { return socket.destroy(); }
  wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req));
});
const awaitingPong = new WeakSet<WebSocket>();
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.readyState !== WebSocket.OPEN) continue;
    if (awaitingPong.has(ws)) ws.terminate();
    else {
      awaitingPong.add(ws);
      ws.ping();
    }
  }
}, 30000).unref();

wss.on('connection', (ws, req) => {
  let id = '';
  const timeout = setTimeout(() => ws.terminate(), 5000);
  ws.on('pong', () => awaitingPong.delete(ws));
  ws.on('error', () => ws.terminate());
  ws.on('close', () => {
    clearTimeout(timeout);
    const clients = sockets.get(id);
    clients?.delete(ws);
    if (!clients?.size) sockets.delete(id);
  });
  ws.on('message', raw => {
    try {
      limit(req.socket.remoteAddress || '');
      const data = JSON.parse(raw.toString());
      if (!id) {
        id = actor(req,data?.key);
        clearTimeout(timeout);
        const clients = sockets.get(id) ?? new Map<WebSocket, string | undefined>();
        clients.set(ws, token(req));
        sockets.set(id,clients);
        ws.send(JSON.stringify({ ready: true }));
        return;
      }
      ws.close(1008);
    } catch (err) {
      const error = err instanceof SyntaxError ? new GameError('Dữ liệu không hợp lệ.') : failure(err);
      ws.send(JSON.stringify({ error: error.message }));
    }
  });
});

async function start() {
  if (!servesBuild) {
    const { createServer } = await import('vite');
    const vite = await createServer({ server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const dist = path.resolve('dist');
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use('/assets', (_req, res) => res.sendStatus(404));
    app.use(express.static(dist, { index: false }));
    app.get('*', (_req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(dist, 'index.html')));
  }
  server.listen({ port, host: process.env.CHESS_HOST || undefined }, () => {
    console.log('chesshehee listening on port', (server.address() as import('node:net').AddressInfo).port);
  });
}

start();
