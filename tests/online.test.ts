import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';

test('HTTP creates a persistent room and WebSocket reports the other player joining', { timeout: 15000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'chesshehee-'));
  const server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    env: { ...process.env, PORT: '0', NODE_ENV: 'production', CHESS_DB: join(dir, 'rooms.sqlite') },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  let socket: WebSocket | undefined;
  t.after(async () => {
    socket?.terminate();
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
  const host = '127.0.0.1:' + port;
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
  socket = new WebSocket('ws://' + host + '/ws');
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
