import { analyzeGameMoves } from '../utils/gameAnalysis';

self.onmessage = async ({ data }) => {
  try {
    self.postMessage(await analyzeGameMoves(data.moves, data.white, data.black));
  } catch {
    self.postMessage(null);
  }
};
