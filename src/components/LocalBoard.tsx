import { useState } from 'react';
import { Chess } from 'chess.js';
import { RefreshCcw, Undo2, FlipVertical2, Users } from 'lucide-react';
import { ChessBoard } from './ChessBoard';
import { replay } from '../utils/replay';
import { recordMatch } from '../utils/historyStorage';

const key = 'chesshehee.local';
function restore() {
  try {
    return replay(JSON.parse(localStorage.getItem(key) || '[]'));
  } catch { return new Chess(); }
}

export function LocalBoard() {
  const [game, setGame] = useState(restore);
  const [flipped, flip] = useState(false);
  const [reset, confirmReset] = useState(false);
  const [warning, warn] = useState(false);
  const moves = game.history({ verbose: true });
  const last = moves.at(-1);
  const white = game.turn() === 'w';
  const done = game.isGameOver();
  const label = game.isCheckmate() ? (white ? 'Đen thắng!' : 'Trắng thắng!') :
    done ? 'Hòa cờ' : (white ? 'Lượt trắng' : 'Lượt đen') + (game.inCheck() ? ' · Đang bị chiếu' : '');

  function update(next: Chess) {
    confirmReset(false);
    setGame(next);
    try { localStorage.setItem(key, JSON.stringify(next.history())); }
    catch { warn(true); }
    if (!next.isGameOver()) return;
    const draw = next.isDraw();
    const won = next.turn() === 'b';
    next.setHeader('White', 'Trắng');
    next.setHeader('Black', 'Đen');
    next.setHeader('Result', draw ? '1/2-1/2' : won ? '1-0' : '0-1');
    recordMatch({
      gameMode: 'otb', timeControl: 'Không tính giờ', myColor: 'w', opponentName: 'Đen',
      result: draw ? 'draw' : won ? 'win' : 'loss',
      reason: draw ? 'Hòa cờ' : 'Chiếu hết', movesCount: Math.ceil(next.history().length / 2),
      pgn: next.pgn(), finalFen: next.fen(),
    });
  }

  return <section id="local-board" className="tabletop" aria-labelledby="local-title" tabIndex={-1}>
    <div className="tabletitle">
      <div className="table-heading">
        <span className="card-icon"><Users size={21} aria-hidden="true" /></span>
        <div>
          <h2 id="local-title">Chơi chung máy</h2>
          <p>Hai người trên cùng thiết bị.</p>
        </div>
      </div>
      <span className="turn-indicator" aria-live="polite"><i className={white ? 'white' : ''}/>{label}</span>
    </div>
    <div className="frame">
      <ChessBoard game={game} orientation={flipped ? 'b' : 'w'} disabled={done} lastMove={last}
        onMove={(from,to,promotion) => {
          const next = replay(game.history());
          next.move({from,to,promotion});
          update(next);
          return true;
        }}/>
    </div>
    <div className="tools">
      {reset ? <>
        <span>Chơi lại từ đầu?</span>
        <button onClick={() => confirmReset(false)}>Thôi</button>
        <button onClick={() => update(new Chess())}>Chơi lại</button>
      </> : <>
        <button disabled={!last || done} onClick={() => update(replay(game.history().slice(0,-1)))}><Undo2/>Đi lại</button>
        <button onClick={() => flip(!flipped)}><FlipVertical2/>Xoay bàn</button>
        <button disabled={!last} onClick={() => done ? update(new Chess()) : confirmReset(true)}><RefreshCcw/>Ván mới</button>
      </>}
    </div>
    {warning && <small>Trình duyệt không thể lưu thế cờ này.</small>}
  </section>;
}
