import { LocalBoard } from './LocalBoard';
import React, { useState, useEffect, useMemo } from 'react';
import type { Square } from 'chess.js';
import type { PieceType, TimeControlKey, PlayerProfile } from '../types';
import { replay } from '../utils/replay';
import { useOnline } from '../hooks/useOnline';
import { TIME_CONTROLS } from '../data/chessData';
import { ChessBoard } from './ChessBoard';
import { ChessClock } from './ChessClock';
import { MoveHistory } from './MoveHistory';
import { recordMatch } from '../utils/historyStorage';
import {
  ArrowRight, Bot, Copy, Shuffle,
  Users,
  Flag,
  Handshake,
  Send,
  MessageSquare,
  RotateCw,
  Trophy,
} from 'lucide-react';

interface OnlineGameViewProps {
  onPlayBot: () => void;
  username: string;
  ratings: PlayerProfile['ratings'];
  onEloUpdate?: (category: string, newRating: number, stat: 'wins' | 'losses' | 'draws') => void;
}

export const OnlineGameView: React.FC<OnlineGameViewProps> = ({
  onPlayBot, username,
  ratings,
  onEloUpdate,
}) => {
  const {
    room, clear, command, error, isSearchingPool, pingMs,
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
  const messages = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = messages.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [room?.chatMessages]);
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
    game.setHeader('Event', 'chesshehee ' + room.timeControl);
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
    if (chatInput.trim() && await roomAction('chat', { text: chatInput })) setChatInput(current => current === chatInput ? '' : current);
  };

  const [random, setRandom] = useState(false);
  const [copied, setCopied] = useState('');
  const [local, setLocal] = useState(false);
  const handleCopyInviteLink = async () => {
    if (!createdRoomCode) return;
    try {
      await navigator.clipboard.writeText(location.origin + '/?room=' + createdRoomCode);
      setCopied('Đã sao chép link mời.');
    } catch {
      setCopied('Không sao chép được. Bạn có thể gửi mã phòng ở trên.');
    }
  };
  useEffect(() => setCopied(''), [createdRoomCode]);
  useEffect(() => {
    if (!room?.yourColor || room.status !== 'in_progress') return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [room?.status, room?.yourColor]);

  if (!activeSession) {
    return <div className={'lobby' + (local ? ' showboard' : '')}>
      <button className="mobile-switch" onClick={() => setLocal(!local)}>
        {local ? '← Về sảnh chơi' : 'Hai người chơi chung máy'} <ArrowRight size={16}/>
      </button>
      <LocalBoard/>
      <section className="games">
        <div className="greeting">
          <h1>Làm ván<br/><em>cờ nhé?</em></h1>
          <img src="/buddies.svg" alt=""/>
        </div>
        {error && <p role="alert" className="problem">{error}</p>}
        {isSearchingPool ? <div className="waiting" role="status">
          <h2>Đang tìm người chơi {selectedTimeControl}…</h2>
          <p>Chưa có ai? Thử rủ một người bạn hoặc chơi với máy.</p>
          <button className="play" onClick={handleCancelPool}>Hủy tìm trận</button>
        </div> : createdRoomCode ? <div className="waiting">
          <h2>Gửi mã này cho bạn nhé</h2>
          <strong>{createdRoomCode}</strong>
          <p>Phòng {room.timeControl} · Đang chờ người thứ hai</p>
          <button className="play" onClick={handleCopyInviteLink}><Copy size={18}/> Sao chép link mời</button>
          <small role="status">{copied}</small>
          <button onClick={() => roomAction('cancel')}>Hủy phòng</button>
        </div> : <>
          <div className="modes">
            <button aria-pressed={!random} onClick={() => setRandom(false)}><Users/>Rủ bạn</button>
            <button aria-pressed={random} onClick={() => setRandom(true)}><Shuffle/>Ghép trận</button>
          </div>
          <h2>Thời gian mỗi bên</h2>
          <div className="quick">
            {TIME_CONTROLS.map(({key}) => {
              const [min,sec] = key.split('+');
              return <button key={key} aria-pressed={key===selectedTimeControl}
                onClick={() => setSelectedTimeControl(key)}>
                {min} phút{sec !== '0' && <span> + {sec}s</span>}
              </button>;
            })}
          </div>
          <button className="play" disabled={!isConnected} onClick={() => random ? handleJoinPool(selectedTimeControl) : handleCreateRoom(selectedTimeControl)}>
            {random ? 'Tìm đối thủ' : 'Tạo phòng mời bạn'} <ArrowRight size={20}/>
          </button>
          {!random && <form className="join" onSubmit={e => {e.preventDefault();handleJoinByCode();}}>
            <input aria-label="Mã phòng" placeholder="Nhập mã phòng" value={inputRoomCode}
              onChange={e => setInputRoomCode(e.target.value.trim().toUpperCase())} maxLength={6} required/>
            <button disabled={!isConnected || inputRoomCode.length !== 6}>Vào phòng</button>
          </form>}
          <button className="solo" onClick={onPlayBot}><Bot/>Chơi với máy</button>
        </>}
        {!isConnected && <button className="retry" onClick={checkConnection} disabled={isChecking}>
          <RotateCw size={15}/> {isChecking ? 'Đang kết nối…' : 'Mất kết nối. Thử lại'}
        </button>}
      </section>
    </div>;
  }

  // Active Online Game Interface
  const opponent = myColor === 'w' ? activeSession.blackPlayer : activeSession.whitePlayer;
  const me = myColor === 'w' ? activeSession.whitePlayer : activeSession.blackPlayer;

  return (
    <div className="flex flex-col max-w-7xl mx-auto w-full gap-4">
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {!isConnected && <p role="status" className="problem">Mất kết nối. Đồng hồ vẫn chạy. Giữ tab này mở để tự kết nối lại.</p>}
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
            {isConnected ? 'Đã kết nối' : 'Đang kết nối lại'}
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
          disabled={!isConnected || spectator || game.turn() !== myColor || Boolean(gameOverResult)}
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
            Trò chuyện
          </div>

          <div ref={messages} aria-live="polite" className="flex-1 overflow-y-auto p-2 space-y-1.5 text-xs">
            {chatMessages.length === 0 ? (
              <div className="text-stone-500 text-center py-4 italic text-[11px]">
                Chào đối thủ một tiếng nhé!
              </div>
            ) : (
              chatMessages.map((msg, i) => (
                <div key={i} className="flex flex-col">
                  <span className="text-[10px] text-stone-500 font-mono">
                    {msg.sender}:
                  </span>
                  <span className="break-words text-stone-200 bg-stone-800/60 px-2 py-1 rounded inline-block">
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
              className="min-w-0 flex-1 bg-stone-900 border border-stone-700 text-stone-100 text-xs px-2.5 py-1.5 rounded outline-hidden focus:border-amber-500"
            />
            <button
              type="submit" disabled={spectator || !chatInput.trim()} aria-label="Gửi tin"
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
