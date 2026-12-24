import { Chess } from 'chess.js';
import { GameAnalysisReport, AnalyzedMove, MoveQuality } from '../types';
import { evaluateBoard } from './chessEngine';
import { CHESS_OPENINGS } from '../data/openingsData';

// Piecewise interpolation through the product's reference points (centipawns, %).
export function calculateAccuracy(lossList: number[]) {
  if (!lossList.length) return 0;
  const avg = lossList.reduce((sum, loss) => sum + loss, 0) / lossList.length;
  const score = avg <= 100 ? 98 - 0.26 * avg :
    avg <= 200 ? 72 - 0.22 * (avg - 100) : 50 * Math.exp(-(avg - 200) / 200);
  return Math.round(score * 10) / 10;
}

/**
 * Detects opening from initial moves
 */
export function identifyOpening(movesSan: string[]): { name: string; eco: string; length: number } | null {
  let bestMatch: { name: string; eco: string; length: number } | null = null;

  for (const opening of CHESS_OPENINGS) {
    if (opening.moves.length <= movesSan.length) {
      let matches = true;
      for (let i = 0; i < opening.moves.length; i++) {
        if (opening.moves[i] !== movesSan[i]) {
          matches = false;
          break;
        }
      }
      if (matches && (!bestMatch || opening.moves.length > bestMatch.length)) {
        bestMatch = {
          name: opening.vietnameseName || opening.name,
          eco: opening.eco,
          length: opening.moves.length,
        };
      }
    }
  }

  return bestMatch;
}

/**
 * Performs full game analysis on a sequence of moves
 */
export async function analyzeGameMoves(
  movesSan: string[],
  whitePlayerName = 'Trắng',
  blackPlayerName = 'Đen'
): Promise<GameAnalysisReport> {
  const game = new Chess();
  const analyzedMoves: AnalyzedMove[] = [];
  const evalGraph: number[] = [0]; // Initial position is 0.0

  const whiteLosses: number[] = [];
  const blackLosses: number[] = [];

  const whiteSummary: Record<MoveQuality, number> = {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  };

  const blackSummary: Record<MoveQuality, number> = {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  };

  const detectedOpening = identifyOpening(movesSan);
  const bookMovesCount = detectedOpening?.length ?? 0;

  for (let i = 0; i < movesSan.length; i++) {
    const san = movesSan[i];
    const turnColor = game.turn();
    const isWhite = turnColor === 'w';

    // Eval before move from White's perspective
    const evalBefore = evaluateBoard(game) / 100;

    // Compare every candidate from the same position and the same player's perspective.
    const sign = isWhite ? 1 : -1;
    let bestScore = -Infinity;
    let bestSan = '';
    for (const candidate of game.moves({ verbose: true })) {
      game.move(candidate);
      const score = sign * evaluateBoard(game);
      game.undo();
      if (score > bestScore) {
        bestScore = score;
        bestSan = candidate.san;
      }
    }
    const moveObj = game.move(san);
    const playedScore = evaluateBoard(game);
    const evalAfter = playedScore / 100;
    evalGraph.push(evalAfter);
    const cpLoss = Math.min(1000, Math.max(0, bestScore - sign * playedScore));

    if (isWhite) whiteLosses.push(cpLoss);
    else blackLosses.push(cpLoss);

    let quality: MoveQuality = 'good';
    let commentary: string | undefined;
    const bestAlternative = cpLoss > 15 && i >= bookMovesCount ? bestSan : undefined;

    // Check for book moves in opening
    if (i < bookMovesCount) {
      quality = 'book';
      commentary = 'Nước đi lý thuyết chuẩn trong sách khai cuộc.';
    } else if (cpLoss <= 15) {
      quality = 'best';
      commentary = 'Điểm đánh giá gần với nước tốt nhất ở độ sâu một lượt.';
    } else if (cpLoss <= 40) {
      quality = 'excellent';
      commentary = 'Nước đi rất chính xác, duy trì thế trận mạnh mẽ.';
    } else if (cpLoss <= 80) {
      quality = 'good';
      commentary = 'Nước đi ổn định, duy trì nhịp độ trận đấu.';
    } else if (cpLoss <= 160) {
      quality = 'inaccuracy';
      commentary = 'Nước đi thiếu chính xác, để mất một phần quyền chủ động.';
    } else if (cpLoss <= 320) {
      quality = 'mistake';
      commentary = 'Nước đi sai lầm làm suy yếu cấu trúc hoặc mất ưu thế.';
    } else {
      quality = 'blunder';
      commentary = 'Sai sót cẩu thả nghiêm trọng! Làm thay đổi cục diện ván cờ.';
    }

    // Tally summary
    if (isWhite) whiteSummary[quality]++;
    else blackSummary[quality]++;

    analyzedMoves.push({
      moveNumber: Math.floor(i / 2) + 1,
      san,
      from: moveObj.from,
      to: moveObj.to,
      color: turnColor,
      evalBefore,
      evalAfter,
      quality,
      bestAlternative,
      commentary,
      fen: game.fen(),
    });
  }

  const whiteAccuracy = calculateAccuracy(whiteLosses);
  const blackAccuracy = calculateAccuracy(blackLosses);

  return {
    id: `analysis_${Date.now()}`,
    whiteAccuracy,
    blackAccuracy,
    whitePlayer: whitePlayerName,
    blackPlayer: blackPlayerName,
    moves: analyzedMoves,
    evalGraph,
    openingName: detectedOpening?.name,
    openingEco: detectedOpening?.eco,
    summary: {
      white: whiteSummary,
      black: blackSummary,
    },
  };
}
