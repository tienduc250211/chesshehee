import { Chess } from 'chess.js';
import type { OnlineGameSession, PieceColor, TimeControlKey } from '../src/types';

export const controls = new Set<TimeControlKey>(['1+0', '3+0', '3+2', '5+0', '10+0', '15+10']);

export interface Room extends OnlineGameSession {
  gameId?: string;
  seats: { w: string; b?: string };
  updatedAt: number;
}

export class GameError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export function seat(room: Room, id: string): PieceColor | null {
  return room.seats.w === id ? 'w' : room.seats.b === id ? 'b' : null;
}

export function view(room: Room, id: string) {
  const { seats, updatedAt, gameId, ...state } = room;
  const yourColor = seat(room, id);
  return { ...state, yourColor, chatMessages: yourColor ? state.chatMessages : [] };
}

export function finish(room: Room, winner: PieceColor | 'draw', reason: string) {
  if (room.status !== 'in_progress') return;
  room.gameOverResult = { winner, reason };
  room.status = 'completed';
  delete room.drawOfferedBy;
}

// The same deadline applies on every transport, even between timer callbacks.
export function settle(room: Room, chess: Chess, now: number) {
  if (room.status !== 'in_progress') return;
  const key = room.turn === 'w' ? 'whiteTimeMs' : 'blackTimeMs';
  const elapsed = Math.max(0, now - room.lastMoveTime);
  room[key] = Math.max(0, room[key] - elapsed);
  room.lastMoveTime += elapsed;
  if (room[key] === 0) {
    const winner = room.turn === 'w' ? 'b' : 'w';
    const canHaveMatingMaterial = chess.board().some(rank =>
      rank.some(piece => piece?.color === winner && piece.type !== 'k'));
    finish(room, canHaveMatingMaterial ? winner : 'draw', canHaveMatingMaterial ?
      'Hết thời gian thi đấu.' : 'Hòa do hết giờ và đối thủ chỉ còn vua.');
  }
}

export function act(room: Room, chess: Chess, id: string, action: string,
                    data: Record<string, unknown>, now: number) {
  const color = seat(room, id);
  if (!color) throw new GameError('Bạn chỉ có quyền xem ván đấu.', 403);
  if (room.status !== 'in_progress') throw new GameError('Ván đấu chưa bắt đầu hoặc đã kết thúc.', 409);
  settle(room, chess, now);
  if (room.gameOverResult) return;
  const other = color === 'w' ? 'b' : 'w';
  switch (action) {
    case 'resign':
      return finish(room, other, color === 'w' ? 'Trắng đầu hàng.' : 'Đen đầu hàng.');
    case 'offer_draw':
      if (room.drawOfferedBy) throw new GameError('Đã có đề nghị hòa đang chờ trả lời.');
      room.drawOfferedBy = color;
      return;
    case 'accept_draw':
    case 'decline_draw':
      if (room.drawOfferedBy !== other) throw new GameError('Không có đề nghị hòa từ đối thủ.');
      delete room.drawOfferedBy;
      if (action === 'accept_draw') finish(room, 'draw', 'Hai bên đồng ý hòa.');
      return;
    case 'chat_message': {
      const text = typeof data.text === 'string' ? data.text.trim() : '';
      if (!text || text.length > 500) throw new GameError('Tin nhắn cần từ 1 đến 500 ký tự.');
      const player = color === 'w' ? room.whitePlayer : room.blackPlayer!;
      room.chatMessages.push({ sender: player.username, text, time: now });
      room.chatMessages = room.chatMessages.slice(-100);
      return;
    }
    case 'make_move': {
      if (room.turn !== color) throw new GameError('Chưa tới lượt của bạn.', 409);
      const { from, to, promotion = 'q' } = data;
      if (typeof from !== 'string' || typeof to !== 'string' ||
          typeof promotion !== 'string' || !/^[qrbn]$/.test(promotion)) {
        throw new GameError('Nước đi không hợp lệ.');
      }
      try {
        const move = chess.move({ from, to, promotion });
        room.moves.push(move.san);
      } catch {
        throw new GameError('Nước đi không hợp lệ.');
      }
      if (room.drawOfferedBy === other) delete room.drawOfferedBy;
      const increment = Number(room.timeControl.split('+')[1]) * 1000;
      room[color === 'w' ? 'whiteTimeMs' : 'blackTimeMs'] += increment;
      room.turn = chess.turn();
      if (chess.isCheckmate()) finish(room, color, 'Chiếu hết!');
      else if (chess.isDraw()) {
        finish(room, 'draw', chess.isStalemate() ? 'Hết nước đi hợp lệ.' :
          chess.isThreefoldRepetition() ? 'Lặp thế cờ ba lần.' :
          chess.isDrawByFiftyMoves() ? 'Luật 50 nước.' : 'Không đủ quân chiếu hết.');
      }
      return;
    }
    default: throw new GameError('Thao tác không hợp lệ.');
  }
}
