import { Chess } from 'chess.js';

export function replay(moves: string[]) {
  const game = new Chess();
  for (const move of moves) game.move(move);
  return game;
}

export function readMoves(pgn?: string) {
  if (!pgn) return [];
  try {
    const game = new Chess();
    game.loadPgn(pgn);
    return game.history();
  } catch {
    return [];
  }
}
