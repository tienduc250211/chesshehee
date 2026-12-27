import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Chess } from 'chess.js';
import { settle, type Room } from '../server/game';
import { Rooms } from '../server/rooms';
import type { RoomView } from '../src/types';

function setup(file = ':memory:') {
  const service = new Rooms(file, () => {});
  const t = Date.now();
  const { roomId } = service.execute('white', 'create_room', { timeControl: '3+2' }, t) as RoomView;
  function run(id: string, action: string, data = {}, dt = 0) {
    return service.execute(id, action, { roomId, ...data }, t + dt) as RoomView;
  }
  run('black', 'join_room');
  return { run, roomId, service, t };
}

test('charges partial ticks before increment and switches sides', () => {
  const { run } = setup();
  const first = run('white', 'make_move', { from: 'e2', to: 'e4' }, 193);
  assert.equal(first.whiteTimeMs, 181807);
  assert.equal(first.blackTimeMs, 180000);
  const next = run('black', 'make_move', { from: 'c7', to: 'c5' }, 252);
  assert.equal(next.blackTimeMs, 181941);
  assert.deepEqual(next.moves, ['e4', 'c5']);
});

test('flag falls before increment, even exactly on the deadline', () => {
  const { run } = setup();
  const end = run('white', 'make_move', { from: 'e2', to: 'e4' }, 180000);
  assert.equal(end.gameOverResult?.winner, 'b');
  assert.equal(end.whiteTimeMs, 0);
  assert.deepEqual(end.moves, []);
  assert.throws(() => run('black', 'resign'));
});

test('read-only spectators cannot act, read chat or see seat keys', () => {
  const { run } = setup();
  run('white', 'chat_message', { text: 'Xin chào', sender: 'fake' });
  const obs = run('guest', 'join_room');
  assert.equal(obs.yourColor, null);
  assert.equal('seats' in obs, false);
  assert.deepEqual(obs.chatMessages, []);
  assert.equal(run('black', 'sync').chatMessages[0].sender, 'Kỳ thủ');
  for (const action of ['resign', 'accept_draw', 'offer_draw', 'decline_draw', 'make_move', 'chat_message']) {
    assert.throws(() => run('guest', action, { userId: 'white' }), { status: 403 });
  }
});

test('an offer requires the opponent, can be rejected and expires on reply', () => {
  const { run } = setup();
  assert.throws(() => run('white', 'accept_draw'));
  run('white', 'offer_draw');
  assert.throws(() => run('white', 'accept_draw'));
  run('black', 'decline_draw');
  assert.throws(() => run('black', 'accept_draw'));
  run('black', 'offer_draw');
  run('white', 'make_move', { from: 'g1', to: 'f3' });
  assert.throws(() => run('white', 'accept_draw'));
  run('white', 'offer_draw');
  assert.equal(run('black', 'accept_draw').gameOverResult?.winner, 'draw');
});

test('illegal moves and moves out of turn do not affect the board', () => {
  const { run } = setup();
  assert.throws(() => run('black', 'make_move', { from: 'e7', to: 'e5' }));
  assert.throws(() => run('white', 'make_move', { from: 'e2', to: 'e6' }));
  assert.deepEqual(run('white', 'sync').moves, []);
});

test('SQLite replay keeps turn, clock and history after restart', t => {
  const dir = mkdtempSync(join(tmpdir(), 'openchess-'));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const path = join(dir, 'test.sqlite');
  const { run, roomId } = setup(path);
  run('white', 'make_move', { from: 'f2', to: 'f3' }, 200);
  const fresh = new Rooms(path, () => {});
  const restored = fresh.execute('black', 'poll', {}) as RoomView;
  assert.equal(restored.turn, 'b');
  assert.equal(restored.whiteTimeMs, 181800);
  for (const [id, from, to] of [['black', 'e7', 'e5'], ['white', 'g2', 'g4'], ['black', 'd8', 'h4']]) {
    fresh.execute(id, 'make_move', { roomId, from, to });
  }
  const end = fresh.execute('white', 'sync', { roomId }) as RoomView;
  assert.deepEqual(end.moves, ['f3', 'e5', 'g4', 'Qh4#']);
  assert.equal(end.gameOverResult?.winner, 'b');
});

test('matching respects time control and expired entries are removed', () => {
  const service = new Rooms(':memory:', () => {});
  const now = Date.now();
  service.execute('a', 'join_pool', { timeControl: '1+0' }, now);
  service.execute('b', 'join_pool', { timeControl: '3+0' }, now);
  assert.equal(service.stats.queuedPlayers, 2);
  service.execute('c', 'join_pool', { timeControl: '1+0' }, now);
  assert.equal(service.stats.activeRooms, 1);
  service.tick(now + 120000);
  assert.equal(service.stats.queuedPlayers, 0);
  service.execute('d', 'create_room', {}, now + 120000);
  service.tick(now + 4000000);
  assert.equal(service.stats.activeRooms, 0);
});

test('private room uses the correct rating category for both seats', () => {
  const service = new Rooms(':memory:', () => {});
  const first = service.execute('a', 'create_room', {
    timeControl: '15+10', ratings: { rapid: 1550, blitz: 1400 },
  }) as RoomView;
  const second = service.execute('b', 'join_room', {
    roomId: first.roomId, ratings: { rapid: 1580, blitz: 1200 },
  }) as RoomView;
  assert.equal(second.whitePlayer.rating, 1550);
  assert.equal(second.blackPlayer?.rating, 1580);
});


test('SQLite write failure keeps moves, clock and revision at their last saved values', t => {
  const dir = mkdtempSync(join(tmpdir(), 'chesshehee-failed-write-'));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const file = join(dir, 'rooms.sqlite');
  const { run } = setup(file);
  const before = run('white', 'sync');
  const db = new DatabaseSync(file);
  t.after(() => db.close());
  db.exec("CREATE TRIGGER fail_room BEFORE INSERT ON rooms BEGIN SELECT RAISE(ABORT,'disk write failed'); END");
  assert.throws(() => run('white', 'make_move', { from: 'e2', to: 'e4' }, 300), /disk write failed/);
  assert.deepEqual(run('white', 'sync'), before);
  db.exec('DROP TRIGGER fail_room');
  const next = run('white', 'make_move', { from: 'e2', to: 'e4' }, 450);
  assert.deepEqual(next.moves, ['e4']);
  assert.equal(next.whiteTimeMs, 181550);
  assert.equal(next.revision, before.revision + 1);
});

test('a player with only a king cannot win on time', () => {
  const { run, t } = setup();
  const game = new Chess('7k/8/8/8/8/8/4Q3/K7 w - - 0 1');
  const room = { ...run('white', 'sync'), seats: { w: 'white', b: 'black' }, updatedAt: t } as Room;
  settle(room, game, t + 180000);
  assert.equal(room.gameOverResult?.winner, 'draw');
});

test('the server replays en passant, castling and underpromotion as legal moves', () => {
  const { run } = setup();
  const moves = [
    ['e2', 'e4'], ['a7', 'a5'], ['b2', 'b4'], ['a5', 'b4'], ['e4', 'e5'],
    ['d7', 'd5'], ['e5', 'd6'], ['b4', 'b3'], ['g1', 'f3'], ['b3', 'b2'],
    ['f1', 'e2'], ['h7', 'h6'], ['e1', 'g1'], ['b2', 'a1', 'n'],
  ];
  let result: RoomView | undefined;
  moves.forEach(([from, to, promotion], i) => {
    result = run(i % 2 ? 'black' : 'white', 'make_move', { from, to, ...(promotion ? { promotion } : {}) }, i * 10);
  });
  assert.equal(result?.moves[6], 'exd6');
  assert.equal(result?.moves[12], 'O-O');
  assert.match(result?.moves.at(-1) ?? '', /^bxa1=N/);
});
