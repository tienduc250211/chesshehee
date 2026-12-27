import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';

async function startServer(t: import('node:test').TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'chesshehee-'));
  const server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    env: { ...process.env, PORT: '0', NODE_ENV: 'production', CHESS_DB: join(dir, 'rooms.sqlite') },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) {
      const done = once(server, 'exit');
      server.kill();
      await done;
    }
    rmSync(dir, { recursive: true, force: true });
  });
  const port = await new Promise<string>((resolve, reject) => {
    server.stdout.on('data', data => {
      const match = String(data).match(/listening on port (\d+)/);
      if (match) resolve(match[1]);
    });
    server.once('error', reject);
    server.once('exit', () => reject(new Error('Server stopped before listening')));
  });
  return '127.0.0.1:' + port;
}

test('HTTP creates a persistent room and WebSocket reports the other player joining', { timeout: 15000 }, async t => {
  const host = await startServer(t);
  const white = randomBytes(32).toString('hex');
  const black = randomBytes(32).toString('hex');
  function post(route: string, key: string, body: object) {
    return fetch('http://' + host + '/api/rooms/' + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Guest-Key': key },
      body: JSON.stringify(body),
    });
  }

  const created = await post('create', white, { timeControl: '3+2' });
  assert.equal(created.status, 200);
  const { roomId } = await created.json();
  assert.match(roomId, /^[A-F0-9]{6}$/);
  const socket = new WebSocket('ws://' + host + '/ws');
  t.after(() => socket.terminate());
  await once(socket, 'open');
  socket.send(JSON.stringify({key: white}));
  assert.equal(JSON.parse(String((await once(socket, 'message'))[0])).ready, true);
  const notification = once(socket, 'message');
  const joined = await post('join', black, { roomId });
  assert.equal((await joined.json()).yourColor, 'b');
  const update = JSON.parse(String((await notification)[0]));
  assert.equal(update.status, 'in_progress');
  assert.equal(update.yourColor, 'w');
  assert.equal((await post(roomId + '/move', white, {from:'e2', to:'e4'})).status, 200);
  const last = await post(roomId + '/resign', black, {});
  assert.equal((await last.json()).gameOverResult.winner, 'w');
});


test('account HTTP sessions rotate, log out live sockets and clear stale cookies', { timeout: 15000 }, async t => {
  const host = await startServer(t);
  const url = 'http://' + host + '/api/';
  const payload = { handle: '  Chess_User ', password: 'correct-horse-123' };
  const key = randomBytes(32).toString('hex');
  function post(route: string, body: object, cookie = '') {
    return fetch(url + route, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(body),
    });
  }
  const signup = await post('account/register', payload);
  assert.equal(signup.status, 200);
  assert.equal((await signup.json()).account.name, 'chess_user');
  const header = signup.headers.get('set-cookie')!;
  assert.match(header, /HttpOnly/i);
  assert.match(header, /SameSite=Strict/i);
  const first = header.split(';')[0];
  assert.equal((await post('account/register', payload)).status, 409);
  assert.equal((await post('account/login', { ...payload, password: 'incorrect-pass' }, first)).status, 401);
  assert.equal((await (await fetch(url + 'account', { headers: { Cookie: first } })).json()).account.handle, 'chess_user');

  const login = await post('account/login', payload, first);
  assert.equal(login.status, 200);
  const next = login.headers.get('set-cookie')!.split(';')[0];
  assert.notEqual(first, next);
  const stale = await fetch(url + 'account', { headers: { Cookie: first } });
  assert.deepEqual(await stale.json(), { account: null });
  assert.match(stale.headers.get('set-cookie')!, /^chesshehee_session=;/);

  const socket = new WebSocket('ws://' + host + '/ws', { headers: { Cookie: next } });
  t.after(() => socket.terminate());
  await once(socket, 'open');
  socket.send('{}');
  assert.equal(JSON.parse(String((await once(socket, 'message'))[0])).ready, true);
  const closed = once(socket, 'close');
  assert.equal((await post('account/logout', {}, next)).status, 200);
  assert.equal((await closed)[0], 1008);

  const guest = await fetch(url + 'matchmaking/poll', { headers: { 'X-Guest-Key': key } });
  assert.deepEqual((await guest.json()).queued, false);
  const malformed = await fetch(url + 'account/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"',
  });
  assert.equal(malformed.status, 400);
  assert.equal(malformed.headers.get('cache-control'), 'no-store');
  assert.equal(typeof (await malformed.json()).error, 'string');
});

test('build server gives missing assets and unknown API paths 404 responses', { timeout: 15000 }, async t => {
  const host = await startServer(t);
  const base = 'http://' + host;
  const asset = await fetch(base + '/assets/no-longer-in-build.js');
  assert.equal(asset.status, 404);
  assert.equal(await asset.text(), 'Not Found');
  const api = await fetch(base + '/api/unknown');
  assert.equal(api.status, 404);
  assert.equal(typeof (await api.json()).error, 'string');
});
