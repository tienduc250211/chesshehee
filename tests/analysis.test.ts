import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeGameMoves, calculateAccuracy } from '../src/utils/gameAnalysis';
import { readMoves, replay } from '../src/utils/replay';

test('accuracy matches reference points and decreases as loss grows', () => {
  assert.deepEqual([0, 50, 100, 200].map(loss => calculateAccuracy([loss])), [98, 85, 72, 50]);
  assert.equal(calculateAccuracy([0, 100]), 85);
  assert.ok(calculateAccuracy([500]) < 50);
});

test('PGN round-trip keeps history, undo and final position', async () => {
  const moves = ['f3', 'e5', 'g4', 'Qh4#'];
  const game = replay(moves);
  const loaded = readMoves(game.pgn());
  assert.deepEqual(loaded, moves);
  const report = await analyzeGameMoves(loaded);
  assert.equal(report.moves.at(-1)?.fen, game.fen());
  assert.equal(report.moves.at(-1)?.bestAlternative, undefined);
  game.undo();
  assert.equal(game.history().length, 3);
  assert.deepEqual(readMoves(), []);
});

test('analysis recommends a legal alternative when a mate is missed', async () => {
  const report = await analyzeGameMoves(['f3', 'e5', 'g4', 'a6']);
  assert.equal(report.moves.at(-1)?.bestAlternative, 'Qh4#');
  assert.equal(report.moves.at(-1)?.quality, 'blunder');
});

import { Chess } from 'chess.js';
import { INITIAL_PUZZLES } from '../src/data/chessData';
import { CHESS_OPENINGS } from '../src/data/openingsData';
import { sanitizeProfile } from '../src/utils/profileManager';
import { loadMatchHistory, saveMatchHistory } from '../src/utils/historyStorage';

for (const puzzle of INITIAL_PUZZLES) {
  test(puzzle.title + ' ends in mate by the player with only forced replies', () => {
    const game = new Chess(puzzle.fen);
    assert.equal(game.turn(), puzzle.turnToMove);
    for (const move of puzzle.solutionMoves) {
      if (game.turn() !== puzzle.turnToMove) assert.equal(game.moves().length, 1);
      assert.equal(game.move(move).san, move.san);
    }
    assert.ok(game.isCheckmate());
    assert.notEqual(game.turn(), puzzle.turnToMove);
  });
}

test('every opening can be replayed for practice', () => {
  for (const opening of CHESS_OPENINGS) assert.equal(replay(opening.moves).history().length, opening.moves.length);
});

test('nicknames never grant an admin profile', () => {
  assert.equal(sanitizeProfile({username: 'Tiến Đức'}).isAdmin, false);
  assert.equal(sanitizeProfile({username: 'tien duc'}).isAdmin, false);
});

test('fresh and cleared histories stay empty and old samples are filtered', t => {
  const store = new Map<string,string>();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => store.get(key),
    setItem: (key: string, value: string) => store.set(key, value),
  }});
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  assert.deepEqual(loadMatchHistory(), []);
  store.set('chesshehe_match_history', JSON.stringify([{id:'match-01'}, {id:'real'}]));
  assert.deepEqual(loadMatchHistory(), [{id:'real'}]);
  saveMatchHistory([]);
  assert.deepEqual(loadMatchHistory(), []);
});
