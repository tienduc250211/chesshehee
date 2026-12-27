import { lazy, Suspense, useEffect, useState } from 'react';
import {
  ArrowUpRight, BookOpen, ChartNoAxesCombined, Clock3, Menu, Puzzle, Settings2, Swords,
} from 'lucide-react';
import { AccountDialog, CommunityFriends, CommunityRanking, community, type Account } from './components/Community';
import { OnlineGameView } from './components/OnlineGameView';
import { Modal, Settings } from './components/Settings';
import { sanitizeProfile } from './utils/profileManager';
import { readMoves } from './utils/replay';
import type { ChessOpening, MatchHistoryItem } from './types';

const AiGameView = lazy(() => import('./components/AiGameView').then(m => ({ default: m.AiGameView })));
const PuzzlesView = lazy(() => import('./components/PuzzlesView').then(m => ({ default: m.PuzzlesView })));
const NewsView = lazy(() => import('./components/NewsView').then(m => ({ default: m.NewsView })));
const MatchHistoryView = lazy(() => import('./components/MatchHistoryView').then(m => ({ default: m.MatchHistoryView })));
const GameAnalysisView = lazy(() => import('./components/GameAnalysisView').then(m => ({ default: m.GameAnalysisView })));
const OpeningExplorerView = lazy(() => import('./components/OpeningExplorerView').then(m => ({ default: m.OpeningExplorerView })));

const pages = {
  online: 'Chơi cờ', ai: 'Chơi với máy', friends: 'Bạn bè', leaderboard: 'Xếp hạng',
  puzzles: 'Bài tập', openings: 'Khai cuộc', analysis: 'Phân tích', history: 'Lịch sử',
  news: 'Bài viết', about: 'Về chesshehee',
};
type Page = keyof typeof pages;
const primary: Page[] = ['online', 'ai', 'friends', 'leaderboard'];
const secondary: Page[] = ['puzzles', 'openings', 'analysis', 'history', 'news', 'about'];
const practiceLinks = [
  { page: 'puzzles', icon: Puzzle, description: 'Luyện cách tìm nước đi quyết định.' },
  { page: 'openings', icon: BookOpen, description: 'Khám phá các thế khai cuộc phổ biến.' },
  { page: 'analysis', icon: ChartNoAxesCombined, description: 'Xem lại từng nước đi để tìm cơ hội tốt hơn.' },
] as const;
const learningIcons = { puzzles: Puzzle, openings: BookOpen, analysis: ChartNoAxesCombined, history: Clock3 };

function loadProfile() {
  try {
    return sanitizeProfile(JSON.parse(localStorage.getItem('chesshehe_profile') || localStorage.getItem('openchess_profile') || 'null'));
  } catch {
    return sanitizeProfile(null);
  }
}

export default function App() {
  const [account, setAccount] = useState<Account | null>(null);
  const [checkingAccount, setCheckingAccount] = useState(true);
  const [dialog, setDialog] = useState<'account' | 'register' | 'settings' | 'menu'>();
  const [page, setPage] = useState<Page>('online');
  const [roomTarget, setRoomTarget] = useState<string>();
  const [activeRoom, setActiveRoom] = useState<string>();
  const [practice, setPractice] = useState<ChessOpening>();
  const [analysis, setAnalysis] = useState<{ moves: string[]; white: string; black: string }>();
  const [profile, setProfile] = useState(loadProfile);
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem('chesshehee.dark') === 'yes'; }
    catch { return false; }
  });

  useEffect(() => {
    let active = true;
    community<{ account: Account | null }>('account')
      .then(result => { if (active) setAccount(result.account); })
      .catch(() => {})
      .finally(() => { if (active) setCheckingAccount(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    setActiveRoom(undefined);
    if (!account) return;
    let active = true;
    const poll = () => community<{ roomId?: string }>('friends').then(result => {
      if (active) setActiveRoom(result.roomId);
    }).catch(() => {});
    poll();
    const timer = setInterval(poll, 4000);
    return () => { active = false; clearInterval(timer); };
  }, [account?.id]);

  useEffect(() => {
    try { localStorage.setItem('chesshehe_profile', JSON.stringify(profile)); } catch { /* Optional storage. */ }
  }, [profile]);
  useEffect(() => {
    try { localStorage.setItem('chesshehee.dark', dark ? 'yes' : 'no'); } catch { /* Optional storage. */ }
  }, [dark]);

  function navigate(next: Page) {
    if (next !== 'online' && page === 'online' && sessionStorage.getItem('openchess.room') &&
        !confirm('Ván cờ vẫn tiếp tục nếu bạn rời trang. Bạn muốn chuyển trang?')) return;
    if (next !== 'ai') setPractice(undefined);
    setDialog(undefined);
    setPage(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function analyze(match: MatchHistoryItem) {
    const moves = readMoves(match.pgn);
    if (!moves.length) return alert('Ván này chưa có biên bản hợp lệ.');
    const name = account?.name || profile.username;
    setAnalysis({
      moves,
      white: match.gameMode === 'otb' ? 'Trắng' : match.myColor === 'w' ? name : match.opponentName,
      black: match.gameMode === 'otb' ? 'Đen' : match.myColor === 'b' ? name : match.opponentName,
    });
    navigate('analysis');
  }

  function openRoom(code: string) {
    setRoomTarget(code);
    navigate('online');
  }

  function navButton(tab: Page, Icon?: typeof Puzzle) {
    return <button key={tab} aria-current={page === tab ? 'page' : undefined}
      onClick={() => navigate(tab)}>{Icon && <Icon size={16} aria-hidden="true" />}{pages[tab]}</button>;
  }

  return <div className={'club' + (dark ? ' night' : '')}>
    <header className="clubbar">
      <button className="wordmark" onClick={() => navigate('online')}><span><img alt="" src="/rook.svg" /></span>chesshehee</button>
      <nav className="direct" aria-label="Chính">{primary.map(tab => navButton(tab))}</nav>
      <div className="preferences">
        <button className="settings-button" aria-label="Cài đặt" onClick={() => setDialog('settings')}><Settings2 size={19} /></button>
        {!account && <button className="register-link" disabled={checkingAccount} onClick={() => setDialog('register')}>Tạo tài khoản</button>}
        <button className="clubuser" disabled={checkingAccount} onClick={() => setDialog('account')}>
          {account?.name || 'Đăng nhập'}
        </button>
        <button className="extras" aria-label="Menu" aria-haspopup="dialog" onClick={() => setDialog('menu')}><Menu size={19} /></button>
      </div>
    </header>
    <div className="subbar">
      <nav aria-label="Luyện tập và khám phá">{Object.entries(learningIcons).map(([tab, Icon]) =>
        navButton(tab as keyof typeof learningIcons, Icon))}</nav>
      {activeRoom && page !== 'online' && <button className="community-action" onClick={() => openRoom(activeRoom)}>Vào lại bàn</button>}
    </div>

    <main key={page} data-page={page} className="page">
      <Suspense fallback={<p role="status">Đang tải…</p>}>
        {page === 'online' && (checkingAccount ? <p role="status">Đang tải sảnh…</p> :
          <OnlineGameView key={account?.id || 'guest'} roomTarget={roomTarget} onTargetRead={() => setRoomTarget(undefined)}
            onPlayBot={() => navigate('ai')} username={account?.name || profile.username} ratings={profile.ratings}
            lobbyFooter={<section className="lobby-discover" aria-labelledby="discover-title">
              <h2 id="discover-title">Luyện tập và khám phá</h2>
              <div className="discover-grid">
                {practiceLinks.map(({ page: tab, icon: Icon, description }) =>
                  <button className="discover-card" key={tab} onClick={() => navigate(tab)}>
                    <span className="card-icon"><Icon size={20} aria-hidden="true" /></span>
                    <span className="discover-copy"><strong>{pages[tab]}</strong><span>{description}</span></span>
                    <ArrowUpRight size={17} className="discover-arrow" aria-hidden="true" />
                  </button>)}
              </div>
            </section>} />)}
        {page === 'ai' && <AiGameView opening={practice} userElo={profile.ratings.blitz} />}
        {page === 'analysis' && <GameAnalysisView initialMoves={analysis?.moves} initialWhite={analysis?.white ?? 'Trắng'}
          initialBlack={analysis?.black ?? 'Đen'} onNavigateToAi={() => navigate('ai')} />}
        {page === 'openings' && <OpeningExplorerView onPracticeWithAi={opening => { setPractice(opening); navigate('ai'); }} />}
        {page === 'leaderboard' && <CommunityRanking />}
        {page === 'history' && <MatchHistoryView onAnalyzeMatch={analyze} />}
        {page === 'friends' && <CommunityFriends key={account?.id || 'guest'} account={account}
          onAccount={() => setDialog('account')} openRoom={openRoom} />}
        {page === 'puzzles' && <PuzzlesView userPuzzleElo={profile.ratings.puzzle} onPuzzleSolved={delta =>
          setProfile(previous => ({ ...previous, ratings: { ...previous.ratings, puzzle: previous.ratings.puzzle + delta } }))} />}
        {page === 'news' && <NewsView />}
        {page === 'about' && <section className="community journal">
          <h1>Về chesshehee</h1>
          <p>Tiến Đức làm chesshehee để có chỗ chơi cờ với bạn bè.</p>
          <p>Chơi chung máy không cần tài khoản. Muốn kết bạn và lưu Elo, hãy đăng nhập trước khi vào bàn online.</p>
          <a href="https://github.com/tienduc250211/chesshehee">Mã nguồn trên GitHub</a>
        </section>}
      </Suspense>
    </main>

    <footer className="clubfooter"><span><Swords size={15} aria-hidden="true" /> chesshehee · Tiến Đức làm cho vui</span>
      <nav aria-label="Thông tin">{(['news', 'about'] as const).map(tab => navButton(tab))}</nav>
    </footer>

    {(dialog === 'account' || dialog === 'register') && <AccountDialog account={account} initialRegister={dialog === 'register'}
      close={() => setDialog(undefined)} onChange={next => {
        sessionStorage.removeItem('openchess.room');
        setRoomTarget(undefined);
        setAccount(next);
      }} />}
    {dialog === 'settings' && <Settings name={profile.username} dark={dark} setDark={setDark}
      saveName={username => setProfile(previous => ({ ...previous, username }))} close={() => setDialog(undefined)} />}
    {dialog === 'menu' && <Modal title="Menu" close={() => setDialog(undefined)}>
      <nav className="menu-list" aria-label="Tất cả trang">{[...primary, ...secondary].map(tab => navButton(tab))}
        {!account && <button disabled={checkingAccount} onClick={() => setDialog('register')}>Tạo tài khoản</button>}
      </nav>
    </Modal>}
  </div>;
}
