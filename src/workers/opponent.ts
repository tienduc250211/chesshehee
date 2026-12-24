import { getAiBestMove } from '../utils/chessEngine';

self.onmessage = async ({ data }) => {
  self.postMessage(await getAiBestMove(data.fen, data.level));
};
