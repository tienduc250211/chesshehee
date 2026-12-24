import React, { useState, useEffect, useMemo } from 'react';
import { Chess, type Square } from 'chess.js';
import type { PieceType, TimeControlKey, PlayerProfile } from '../types';
import { replay } from '../utils/replay';
import { useOnline } from '../hooks/useOnline';
import { TIME_CONTROLS } from '../data/chessData';
import { ChessBoard } from './ChessBoard';
import { ChessClock } from './ChessClock';
import { MoveHistory } from './MoveHistory';
import { recordMatch } from '../utils/historyStorage';
import {
  Zap,
  Flame,
  Clock,
  Link,
  Users,
  Flag,
  Handshake,
  Send,
  MessageSquare,
  AlertTriangle,
  RotateCw,
  Trophy,
} from 'lucide-react';

interface OnlineGameViewProps {
  username: string;
  ratings: PlayerProfile['ratings'];
  onEloUpdate?: (category: string, newRating: number, stat: 'wins' | 'losses' | 'draws') => void;
}

function Warmup() {
  const [board, setBoard] = useState(() => replay(['e4','e5','Bc4','Nc6','Qh5','Nf6']));
  const [note, setNote] = useState('Trắng đi trước');
  const won = board.isCheckmate();
  return <section className="warm">
    <div className="warmtitle"><span><Zap size={17}/> Khởi động</span><small>Chiếu hết trong 1 nước</small></div>
    <ChessBoard game={board} disabled={won} onMove={(from,to) => {
      const next = new Chess(board.fen());
      next.move({from,to});
      if (!next.isCheckmate()) { setNote('Chưa chiếu hết. Thử lại nhé!'); return false; }
      setBoard(next);
      setNote('Chính xác! Qxf7#');
      return true;
    }}/>
    <div className="warmfoot"><span aria-live="polite">{note}</span>
      <button onClick={() => {
        if (won) { setBoard(replay(['e4','e5','Bc4','Nc6','Qh5','Nf6'])); setNote('Trắng đi trước'); }
        else setNote('Hậu và tượng cùng nhắm vào f7.');
      }}>{won ? 'Chơi lại' : 'Gợi ý'}</button>
    </div>
  </section>;
}

export const OnlineGameView: React.FC<OnlineGameViewProps> = ({
  username,
  ratings,
  onEloUpdate,
}) => {
  const {
    room, clear, command, error, isSearchingPool, connectionType, pingMs,
    isConnected, isChecking, checkConnection, whiteTimeMs, blackTimeMs,
  } = useOnline();
  const [selectedTimeControl, setSelectedTimeControl] = useState<TimeControlKey>('3+0');
  const [inputRoomCode, setInputRoomCode] = useState(() =>
    new URLSearchParams(location.search).get('room')?.toUpperCase().slice(0, 6) || '');
  const [chatInput, setChatInput] = useState('');
  const createdRoomCode = room?.status === 'waiting' ? room.roomId : null;
  const activeSession = createdRoomCode ? null : room;
  const myColor = room?.yourColor || 'w';
  const spectator = room?.yourColor === null;
  const game = useMemo(() => replay(room?.moves || []), [room?.roomId, room?.moves.length]);
  const lastMove = useMemo(() => game.history({ verbose: true }).at(-1) || null, [game]);
  const chatMessages = room?.chatMessages || [];
  const result = room?.gameOverResult;
  const gameOverResult = result && {
    ...result,
    title: result.winner === 'draw' ? 'Hòa cờ' : result.winner === 'w' ? 'Trắng thắng!' : 'Đen thắng!',
  };
  const drawOfferedByOpponent = !spectator && room?.drawOfferedBy && room.drawOfferedBy !== myColor;

  useEffect(() => {
    if (!result || spectator || !room) return;
    const marker = room.roomId + ':' + room.lastMoveTime;
    if (sessionStorage.getItem('openchess.recorded') === marker) return;
    sessionStorage.setItem('openchess.recorded', marker);
    const me = myColor === 'w' ? room.whitePlayer : room.blackPlayer!;
    const opponent = myColor === 'w' ? room.blackPlayer! : room.whitePlayer;
    const change = myColor === 'w' ? result.eloChanges.white : result.eloChanges.black;
    game.setHeader('White', room.whitePlayer.username);
    game.setHeader('Black', room.blackPlayer!.username);
    game.setHeader('Event', 'OpenChess ' + room.timeControl);
    game.setHeader('Result', result.winner === 'draw' ? '1/2-1/2' : result.winner === 'w' ? '1-0' : '0-1');
    recordMatch({
      gameMode: 'online', timeControl: room.timeControl + ' Online',
      opponentName: opponent.username, opponentElo: opponent.rating, myColor,
      result: result.winner === 'draw' ? 'draw' : result.winner === myColor ? 'win' : 'loss',
      reason: result.reason, eloChange: change, movesCount: Math.ceil(room.moves.length / 2),
      finalFen: game.fen(), pgn: game.pgn(),
    });
    const category = TIME_CONTROLS.find(tc => tc.key === room.timeControl)!.category.toLowerCase();
    onEloUpdate?.(category, me.rating + change, result.winner === 'draw' ? 'draws' : result.winner === myColor ? 'wins' : 'losses');
  }, [result, room, spectator, myColor, game, onEloUpdate]);

  const user = { username };
  const roomAction = (name: string, data = {}) => command('rooms/' + room?.roomId + '/' + name, data);
  const handleJoinPool = (timeControl: TimeControlKey) => {
    setSelectedTimeControl(timeControl);
    command('matchmaking/join', { user, ratings, timeControl });
  };
  const handleCancelPool = () => command('matchmaking/leave');
  const handleCreateRoom = (timeControl: TimeControlKey) => command('rooms/create', { user, ratings, timeControl });
  const handleJoinByCode = () => command('rooms/join', { user, ratings, roomId: inputRoomCode.trim() });
  const handlePlayerMove = (from: Square, to: Square, promotion?: PieceType) => {
    if (spectator || result || game.turn() !== myColor ||
        !game.moves({ square: from, verbose: true }).some(m => m.to === to)) return false;
    roomAction('move', { from, to, promotion });
    return true;
  };
  const handleResign = () => {
    if (confirm('Bạn có chắc chắn muốn đầu hàng?')) roomAction('resign');
  };
  const handleOfferDraw = () => roomAction('offer-draw');
  const handleAcceptDraw = () => roomAction('accept-draw');
  const handleSendChat = async (event: React.FormEvent) => {
    event.preventDefault();
    if (chatInput.trim() && await roomAction('chat', { text: chatInput })) setChatInput('');
  };

  const handleCopyInviteLink = () => {
    if (!createdRoomCode) return;
    const url = `${window.location.origin}/?room=${createdRoomCode}`;
    navigator.clipboard.writeText(url);
    alert(`Đã sao chép link mời: ${url}\nMã phòng: ${createdRoomCode}`);
  };

  // If no active session, show the Lobby (Matchmaking + Room creation)
  if (!activeSession) {
    return (
      <div className="lobby">
        <Warmup/>
        <section className="games">
          <div className="live"><i style={{background:isConnected?'#67e4bd':'#ef9960'}}/>{isConnected ? 'Trực tuyến' : 'Đang kết nối'} · {pingMs} ms <button aria-label="Kiểm tra kết nối" disabled={isChecking} onClick={checkConnection}><RotateCw size={13}/></button></div>
          <h1>Tìm đối thủ</h1>
          <p>Chọn thời gian để ghép trận ngay.</p>
          {error && <p role="alert" className="text-red-300">{error}</p>}
        {/* Searching Pool Overlay */}
        {isSearchingPool && (
          <div className="bg-stone-900 border border-amber-500/50 p-6 rounded-xl flex flex-col items-center text-center gap-3 shadow-xl animate-fade-in">
            <div className="w-12 h-12 rounded-full border-4 border-amber-500 border-t-transparent animate-spin flex items-center justify-center text-amber-500" />
            <h3 className="text-base font-bold text-stone-100">
              Đang tìm kiếm đối thủ xứng tầm...
            </h3>
            <p className="text-xs text-stone-400 max-w-sm">
              Hệ thống đang ghép cặp người chơi cùng thể thức {selectedTimeControl}.
            </p>
            <button
              onClick={handleCancelPool}
              className="mt-2 px-5 py-2 bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold rounded-lg transition cursor-pointer"
            >
              Hủy tìm trận
            </button>
          </div>
        )}

        {/* Room Created Modal / Box */}
        {createdRoomCode && (
          <div className="bg-stone-900 border border-emerald-500/60 p-6 rounded-xl flex flex-col items-center text-center gap-3.5 shadow-xl animate-fade-in">
            <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-100">
                Phòng thi đấu riêng đã sẵn sàng!
              </h3>
              <p className="text-xs text-stone-400 mt-1">
                Chia sẻ mã phòng hoặc link này cho đối thủ để họ tham gia bàn cờ:
              </p>
            </div>
            <div className="flex items-center gap-3 bg-stone-950 border border-emerald-500/40 px-5 py-2.5 rounded-xl font-mono text-2xl font-black text-amber-400 tracking-widest shadow-inner">
              {createdRoomCode}
            </div>

            <div className="flex items-center gap-2 text-xs text-emerald-400/90 font-mono py-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span>Đang lắng nghe đối thủ tham gia vào phòng...</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-1">
              <button
                onClick={handleCopyInviteLink}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold rounded-lg text-xs flex items-center gap-1.5 transition cursor-pointer shadow-md"
              >
                <Link className="w-3.5 h-3.5" />
                Sao chép link mời
              </button>
              <button
                onClick={() => roomAction('cancel')}
                className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-lg text-xs transition cursor-pointer"
              >
                Hủy / Đóng
              </button>
            </div>
          </div>
        )}

          <div className="quick">
            {TIME_CONTROLS.map(tc => {
              const Icon = tc.category === 'Bullet' ? Zap : tc.category === 'Blitz' ? Flame : Clock;
              return <button key={tc.key} disabled={isSearchingPool || !!createdRoomCode} onClick={() => handleJoinPool(tc.key)}>
                <Icon size={18} className={tc.category}/><b>{tc.key}</b><span>{tc.category}</span>
              </button>;
            })}
          </div>
          <div className="private">
          {/* Create Room */}
          <div className="bg-stone-900 border border-stone-800 rounded-xl p-5 flex flex-col gap-3">
            <h3 className="text-sm font-bold text-stone-200 flex items-center gap-2">
              <Users className="w-4 h-4 text-amber-400" />
              Mời bạn bè
            </h3>
            <div className="flex gap-2 mt-auto">
              <select
                aria-label="Thời gian phòng riêng" value={selectedTimeControl}
                onChange={(e) => setSelectedTimeControl(e.target.value as TimeControlKey)}
                className="bg-stone-950 border border-stone-700 text-stone-200 text-xs rounded-lg px-3 py-2 outline-hidden"
              >
                {TIME_CONTROLS.map((tc) => (
                  <option key={tc.key} value={tc.key}>
                    {tc.label}
                  </option>
                ))}
              </select>
              <button
                disabled={!!createdRoomCode || isSearchingPool}
                onClick={() => handleCreateRoom(selectedTimeControl)}
                className="flex-1 py-2 px-4 bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold rounded-lg text-xs transition cursor-pointer"
              >
                Tạo phòng ngay
              </button>
            </div>
          </div>

          {/* Join Room by Code */}
          <div className="bg-stone-900 border border-stone-800 rounded-xl p-5 flex flex-col gap-3">
            <h3 className="text-sm font-bold text-stone-200 flex items-center gap-2">
              <Link className="w-4 h-4 text-amber-400" />
              Nhập mã phòng
            </h3>
            <div className="flex gap-2 mt-auto">
              <input
                type="text"
                placeholder="Ví dụ: AB12CD"
                value={inputRoomCode}
                onChange={(e) => setInputRoomCode(e.target.value.toUpperCase())}
                maxLength={6} aria-label="Mã phòng" onKeyDown={e => { if (e.key === "Enter" && !createdRoomCode && !isSearchingPool) handleJoinByCode(); }}
                className="flex-1 bg-stone-950 border border-stone-700 text-stone-100 placeholder-stone-600 text-xs rounded-lg px-3 py-2 font-mono uppercase outline-hidden focus:border-amber-500"
              />
              <button
                disabled={!!createdRoomCode || isSearchingPool}
                onClick={handleJoinByCode}
                className="py-2 px-4 bg-stone-800 hover:bg-stone-700 text-stone-200 font-bold rounded-lg text-xs transition cursor-pointer"
              >
                Vào phòng
              </button>
            </div>
          </div>
        </div>
        </section>
      </div>
    );
  }

  // Active Online Game Interface
  const opponent = myColor === 'w' ? activeSession.blackPlayer : activeSession.whitePlayer;
  const me = myColor === 'w' ? activeSession.whitePlayer : activeSession.blackPlayer;

  return (
    <div className="flex flex-col max-w-7xl mx-auto w-full gap-4">
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {spectator && <p className="text-amber-300">Đang xem ván đấu</p>}
      {/* Active Game Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-stone-900 border border-stone-800 rounded-xl text-xs">
        <div className="flex items-center gap-2.5">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'
            }`}
          />
          <span className="text-stone-300 font-mono">
            Phòng đấu:{' '}
            <strong className="text-amber-400 font-bold tracking-wider">
              {activeSession.roomId}
            </strong>{' '}
            • Chế độ:{' '}
            <span className="text-stone-200">{activeSession.timeControl}</span>
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-stone-400 font-mono text-[11px] hidden sm:inline">
            {connectionType === 'ws' ? '⚡ WebSocket Live' : '🔄 HTTP Sync'}
            {pingMs > 0 && ` (${pingMs}ms)`}
          </span>
          <button
            onClick={() => {
              if (spectator || gameOverResult) clear();
              else handleResign();
            }}
            className="px-3 py-1 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-lg text-xs transition cursor-pointer font-medium"
          >
            {spectator || result ? 'Rời phòng' : 'Đầu hàng và rời phòng'}
          </button>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 w-full items-start justify-center">
        {/* Chessboard & Clocks Column */}
        <div className="flex flex-col items-center gap-3 w-full lg:w-auto">
        {/* Opponent Clock Bar */}
        <div className="w-[min(90vw,560px)]">
          <ChessClock
            timeMs={myColor === 'w' ? blackTimeMs : whiteTimeMs}
            isActive={game.turn() !== myColor && !gameOverResult}
            color={myColor === 'w' ? 'b' : 'w'}
            playerName={opponent?.username || 'Đối thủ'}
            rating={opponent?.rating}
          />
        </div>

        {/* The Board */}
        <ChessBoard
          game={game}
          orientation={myColor}
          onMove={handlePlayerMove}
          disabled={spectator || game.turn() !== myColor || Boolean(gameOverResult)}
          lastMove={lastMove}
        />

        {/* Player Clock Bar */}
        <div className="w-[min(90vw,560px)]">
          <ChessClock
            timeMs={myColor === 'w' ? whiteTimeMs : blackTimeMs}
            isActive={game.turn() === myColor && !gameOverResult}
            color={myColor}
            playerName={me?.username || username}
            rating={me?.rating ?? ratings.blitz}
          />
        </div>

        {/* Draw offer notification banner */}
        {drawOfferedByOpponent && (
          <div className="w-[min(90vw,560px)] p-3 bg-amber-950/80 border border-amber-500/80 rounded-lg flex items-center justify-between text-xs">
            <span className="text-amber-200 font-medium">
              Đối thủ vừa gửi đề nghị hòa ván cờ!
            </span>
            <div className="flex gap-2">
              <button
                onClick={handleAcceptDraw}
                className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold rounded cursor-pointer"
              >
                Đồng ý hòa
              </button>
              <button
                onClick={() => roomAction('decline-draw')}
                className="px-3 py-1 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded cursor-pointer"
              >
                Từ chối
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Side Panel: Action Controls, Moves, Chat */}
      <div className="w-full lg:w-80 flex flex-col gap-4">
        {/* Match Action Buttons */}
        <div className="bg-stone-900 border border-stone-800 rounded-lg p-3 grid grid-cols-2 gap-2">
          <button
            onClick={handleOfferDraw}
            disabled={spectator || !!room.drawOfferedBy || !!result}
            className="py-2 px-3 bg-stone-800 hover:bg-stone-700 disabled:opacity-40 text-stone-300 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Handshake className="w-3.5 h-3.5" />
            {room.drawOfferedBy === myColor ? 'Đã xin hòa' : 'Xin hòa'}
          </button>
          <button
            onClick={handleResign}
            disabled={spectator || Boolean(gameOverResult)}
            className="py-2 px-3 bg-red-950 hover:bg-red-900 text-red-300 disabled:opacity-40 border border-red-800/60 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5" />
            Đầu hàng
          </button>
        </div>

        {/* Move History */}
        <div className="h-56">
          <MoveHistory game={game} />
        </div>

        {/* Real-time In-game Chat */}
        <div className="bg-stone-900 border border-stone-800 rounded-lg flex flex-col h-56 overflow-hidden">
          <div className="px-3 py-2 bg-stone-950/80 border-b border-stone-800 flex items-center gap-1.5 text-xs text-stone-400 font-semibold">
            <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
            Trò chuyện trực tiếp (Chat phòng)
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5 text-xs">
            {chatMessages.length === 0 ? (
              <div className="text-stone-500 text-center py-4 italic text-[11px]">
                Gửi lời chào hoặc tin nhắn văn minh đến đối thủ...
              </div>
            ) : (
              chatMessages.map((msg, i) => (
                <div key={i} className="flex flex-col">
                  <span className="text-[10px] text-stone-500 font-mono">
                    {msg.sender}:
                  </span>
                  <span className="text-stone-200 bg-stone-800/60 px-2 py-1 rounded inline-block">
                    {msg.text}
                  </span>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSendChat} className="p-2 border-t border-stone-800 bg-stone-950/60 flex gap-1.5">
            <input
              type="text"
              disabled={spectator} maxLength={500}
              placeholder={spectator ? "Chỉ kỳ thủ được trò chuyện" : "Nhập tin nhắn..."}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              className="flex-1 bg-stone-900 border border-stone-700 text-stone-100 text-xs px-2.5 py-1.5 rounded outline-hidden focus:border-amber-500"
            />
            <button
              type="submit"
              className="p-1.5 bg-amber-500 hover:bg-amber-600 text-stone-950 rounded transition cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>

      {/* Game Over Modal */}
      {gameOverResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4">
          <div className="bg-stone-900 border border-stone-700 rounded-xl p-6 max-w-sm w-full text-center shadow-2xl">
            <div className="w-14 h-14 mx-auto rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center mb-4">
              <Trophy className="w-7 h-7" />
            </div>

            <h3 className="text-lg font-bold text-stone-100 mb-1">
              {gameOverResult.title}
            </h3>
            <p className="text-xs text-stone-400 mb-4 leading-relaxed">
              {gameOverResult.reason}
            </p>

            {gameOverResult.eloChanges && (
              <div className="bg-stone-950 border border-stone-800 rounded-lg p-3 mb-6 text-xs flex items-center justify-around font-mono">
                <div>
                  <span className="text-stone-400 block">Trắng:</span>
                  <span className={`font-bold ${gameOverResult.eloChanges.white >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {gameOverResult.eloChanges.white >= 0 ? `+${gameOverResult.eloChanges.white}` : gameOverResult.eloChanges.white} Elo
                  </span>
                </div>
                <div className="w-px h-6 bg-stone-800" />
                <div>
                  <span className="text-stone-400 block">Đen:</span>
                  <span className={`font-bold ${gameOverResult.eloChanges.black >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {gameOverResult.eloChanges.black >= 0 ? `+${gameOverResult.eloChanges.black}` : gameOverResult.eloChanges.black} Elo
                  </span>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={() => {
                  clear();
                }}
                className="flex-1 py-2.5 px-4 bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold rounded-lg text-xs transition cursor-pointer"
              >
                Rời phòng / Tìm trận mới
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
