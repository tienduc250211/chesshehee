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
