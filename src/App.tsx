import { AccountDialog, CommunityFriends, CommunityRanking, community, type Account } from './components/Community';
import { Menu, X, Newspaper, Code2, ChevronRight } from 'lucide-react';
import { Moon, Sun, ChevronDown } from 'lucide-react';
import { readMoves } from './utils/replay';
import React, { useState, useEffect } from 'react';
import { PlayerProfile, ChessOpening, MatchHistoryItem } from './types';
import { OnlineGameView } from './components/OnlineGameView';
import { ProfileModal } from './components/ProfileModal';
import { ThemesModal } from './components/ThemesModal';
import { SplashScreen } from './components/SplashScreen';
import { AmbientBackground, BackgroundTheme } from './components/AmbientBackground';
import { sanitizeProfile } from './utils/profileManager';
import {
  Users,
  Bot,
  Puzzle,
  BookOpen,
  Compass,
  User,
  Zap,
  Crown,
  Sparkles,
  History,
  UserCheck,
  Swords,
  BrainCircuit,
  Palette,
  Trophy,
  Maximize2,
  Tv,
  LogIn,
} from 'lucide-react';

const AiGameView = React.lazy(() => import('./components/AiGameView').then(m => ({ default: m.AiGameView })));
const PuzzlesView = React.lazy(() => import('./components/PuzzlesView').then(m => ({ default: m.PuzzlesView })));
const NewsView = React.lazy(() => import('./components/NewsView').then(m => ({ default: m.NewsView })));
const ArchitectureView = React.lazy(() => import('./components/ArchitectureView').then(m => ({ default: m.ArchitectureView })));
const AdminProfileView = React.lazy(() => import('./components/AdminProfileView').then(m => ({ default: m.AdminProfileView })));
const MatchHistoryView = React.lazy(() => import('./components/MatchHistoryView').then(m => ({ default: m.MatchHistoryView })));
const GameAnalysisView = React.lazy(() => import('./components/GameAnalysisView').then(m => ({ default: m.GameAnalysisView })));
const OpeningExplorerView = React.lazy(() => import('./components/OpeningExplorerView').then(m => ({ default: m.OpeningExplorerView })));

export default function App() {
  const [account,setAccount] = useState<Account | null>(null);
  const [checkingAccount,setCheckingAccount] = useState(true);
  const [showAccount,setShowAccount] = useState(false);
  const [roomTarget,setRoomTarget] = useState<string>();
  const [activeRoom,setActiveRoom] = useState<string>();
  useEffect(() => {
    community<{account: Account | null}>('account').then(result => setAccount(result.account))
      .catch(() => {}).finally(() => setCheckingAccount(false));
  }, []);
  useEffect(() => {
    if (!account) { setActiveRoom(undefined); return; }
    let live = true;
    const check = () => community<{roomId?: string}>('friends').then(result => {
      if (live) setActiveRoom(result.roomId);
    }).catch(() => {});
    check();
    const timer = setInterval(check, 4000);
    return () => { live = false; clearInterval(timer); };
  }, [account?.id]);
  const [showSplash, setShowSplash] = useState(false);
  const [currentTab, setCurrentTab] = useState<
    'online' | 'ai' | 'analysis' | 'openings' | 'leaderboard' | 'history' | 'friends' | 'puzzles' | 'admin' | 'news' | 'architecture'
  >('online');
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isThemesModalOpen, setIsThemesModalOpen] = useState(false);
  const [bgTheme, setBgTheme] = useState<BackgroundTheme>('subtle-grid');
  const [practice, setPractice] = useState<ChessOpening>();
  useEffect(() => {
    if (currentTab !== 'ai') setPractice(undefined);
  }, [currentTab]);
  const [challengeAdminTrigger, setChallengeAdminTrigger] = useState(false);

  // Moves to analyze when navigating from match history or opening
  const [analysisMoves, setAnalysisMoves] = useState<string[] | undefined>(undefined);
  const [analysisWhite, setAnalysisWhite] = useState<string>('Trắng');
  const [analysisBlack, setAnalysisBlack] = useState<string>('Đen');

  // User profile state stored with localStorage persistence
  const [profile, setProfile] = useState<PlayerProfile>(() => {
    try {
      const saved = localStorage.getItem('chesshehe_profile') || localStorage.getItem('openchess_profile');
      if (saved) {
        return sanitizeProfile(JSON.parse(saved));
      }
    } catch {
      // fallback
    }
    return sanitizeProfile(null);
  });

  useEffect(() => {
    try {
      localStorage.setItem('chesshehe_profile', JSON.stringify(profile));
    } catch {
      // ignore
    }
  }, [profile]);

  const handleUpdateProfile = (updated: Partial<PlayerProfile>) => {
    setProfile((prev) => sanitizeProfile({ ...prev, ...updated }));
  };

  const handlePuzzleSolved = (delta: number) => {
    setProfile((prev) => ({
      ...prev,
      ratings: {
        ...prev.ratings,
        puzzle: prev.ratings.puzzle + delta,
      },
    }));
  };

  const handleChallengeAdmin = () => {
    setChallengeAdminTrigger(true);
    setCurrentTab('ai');
  };

  const handleAnalyzeFromHistory = (match: MatchHistoryItem) => {
    const moves = readMoves(match.pgn);
    if (!moves.length) return alert('Ván này chưa có biên bản hợp lệ.');
    setAnalysisMoves(moves);
    setAnalysisWhite(match.gameMode === 'otb' ? 'Trắng' : match.myColor === 'w' ? profile.username : match.opponentName);
    setAnalysisBlack(match.gameMode === 'otb' ? 'Đen' : match.myColor === 'b' ? profile.username : match.opponentName);
    setCurrentTab('analysis');
  };

  const handlePracticeOpeningWithAi = (opening: ChessOpening) => {
    setPractice(opening);
    setChallengeAdminTrigger(false);
    setCurrentTab('ai');
  };

  const [dark, setDark] = useState(() => localStorage.getItem('chesshehee.dark') === 'yes');
  const [menu, setMenu] = useState(false);
  const sections = [
    ['Thi đấu', [['online','Chơi cờ',Swords],['ai','Chơi với máy',Bot],['friends','Bạn bè',Users]]],
    ['Luyện tập', [['puzzles','Bài tập',Puzzle],['openings','Khai cuộc',BookOpen],['analysis','Phân tích',BrainCircuit]]],
    ['Khám phá', [['history','Lịch sử',History],['leaderboard','Xếp hạng',Trophy],['news','Tin tức',Newspaper],['admin','Tác giả',Crown],['architecture','Kiến trúc',Code2]]],
  ] as const;
  useEffect(() => {
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, []);
  const navigate = (tab: typeof currentTab) => {
    if (tab !== currentTab && currentTab === 'online' && sessionStorage.getItem('openchess.room') &&
        !confirm('Phòng vẫn mở và đồng hồ vẫn chạy nếu trận đã bắt đầu. Bạn muốn chuyển trang?')) return;
    setMenu(false);
    setChallengeAdminTrigger(false);
    setCurrentTab(tab);
    window.scrollTo(0, 0);
  };

  return (
    <div className={'club min-h-screen text-stone-100 flex flex-col' + (dark ? ' night' : '')}>
      {bgTheme !== 'subtle-grid' && <AmbientBackground theme={bgTheme} />}
      {/* Màn hình chờ & Đăng nhập (Splash Login Screen with Motion Background) */}
      {showSplash && (
        <SplashScreen
          currentProfile={profile}
          onLogin={(newProfile) => {
            setProfile(newProfile);
            setShowSplash(false);
          }}
          onEnterAsGuest={() => {
            setShowSplash(false);
          }}
        />
      )}

      <header className="clubbar">
        <button className="wordmark" onClick={() => navigate('online')}><img alt="" src="/rook.svg"/>chesshehee</button>
        <nav className="direct" aria-label="Chính">
          {(['online','ai','friends','leaderboard'] as const).map(tab =>
            <button key={tab} aria-current={tab===currentTab ? 'page' : undefined} onClick={() => navigate(tab)}>
              {{online:'Chơi cờ', ai:'Chơi với máy', friends:'Bạn bè', leaderboard:'Xếp hạng'}[tab]}
            </button>)}
        </nav>
        <button className="extras" aria-expanded={menu} aria-label="Menu" onClick={() => setMenu(!menu)}>
          <span>Thêm <ChevronDown size={15}/></span><Menu size={23}/>
        </button>
        <div className="preferences">
          <button title="Màu bàn cờ" onClick={() => setIsThemesModalOpen(true)}><Palette size={20}/></button>
          <button title={dark ? 'Bật nền sáng' : 'Bật nền tối'} onClick={() => {
            setDark(!dark);
            localStorage.setItem('chesshehee.dark', dark ? 'no' : 'yes');
          }}>{dark ? <Sun size={20}/> : <Moon size={20}/>}</button>
          <button className="clubuser" title="Tài khoản" disabled={checkingAccount} onClick={() => setShowAccount(true)}>
            <span>{(account?.name || profile.username).slice(0,1)}</span><b>{account?.name || 'Đăng nhập'}</b>
          </button>
        </div>
      </header>
      {menu && <>
        <button aria-label="Đóng menu" className="fixed inset-0 bg-black/35 z-40" onClick={() => setMenu(false)}/>
        <aside className="rail">
          <div><b>chesshehee</b><button aria-label="Đóng" onClick={() => setMenu(false)}><X size={20}/></button></div>
          {sections.map(([heading,items]) => <nav key={heading} aria-label={heading}>
            <h2>{heading}</h2>
            {items.map(([tab,label,Icon]) => <button key={tab} aria-current={tab===currentTab ? 'page' : undefined} onClick={() => navigate(tab)}>
              <Icon size={17}/>{label}
            </button>)}
          </nav>)}
          <button className="login" onClick={() => {setMenu(false);setIsProfileOpen(true)}}><User size={17}/>Hồ sơ trên máy này</button>
          <button className="login"  onClick={() => {setMenu(false);setShowSplash(true)}}><User size={17}/>Đổi biệt danh</button>
        </aside>
      </>}
      {/* Main View Area */}
      {showAccount && <AccountDialog account={account} close={() => setShowAccount(false)} onChange={next => {
        sessionStorage.removeItem('openchess.room');
        setRoomTarget(undefined);
        setAccount(next);
      }}/>}
      {activeRoom && currentTab !== 'online' && <button className="community-resume" onClick={() => {
        setRoomTarget(activeRoom);
        navigate('online');
      }}>Vào bàn đang mở</button>}
      <main data-page={currentTab} className="flex-1 p-3 sm:p-6 flex flex-col items-center justify-center relative z-10">
        <React.Suspense fallback={<p role="status">Đang tải…</p>}>
        {currentTab === 'online' && !checkingAccount && (
          <OnlineGameView
            key={account?.id || 'guest'}
            roomTarget={roomTarget}
            onTargetRead={() => setRoomTarget(undefined)}
            onPlayBot={() => navigate('ai')}
            username={account?.name || profile.username}
            ratings={profile.ratings}

          />
        )}

        {currentTab === 'ai' && (
          <AiGameView
            opening={practice}
            userElo={profile.ratings?.blitz ?? 1520}
            initialOpponentIsAdmin={challengeAdminTrigger}
          />
        )}

        {/* Feature 1: Game Analysis View */}
        {currentTab === 'analysis' && (
          <GameAnalysisView
            initialMoves={analysisMoves}
            initialWhite={analysisWhite}
            initialBlack={analysisBlack}
            onNavigateToAi={() => setCurrentTab('ai')}
          />
        )}

        {/* Feature 2: Opening Explorer View */}
        {currentTab === 'openings' && (
          <OpeningExplorerView
            onPracticeWithAi={handlePracticeOpeningWithAi}
          />
        )}

        {/* Feature 4: Leaderboard View */}
        {currentTab === 'leaderboard' && <CommunityRanking/>}

        {currentTab === 'history' && (
          <MatchHistoryView
            onChallengeOpponent={(name) => {
              if (name.includes('Tiến Đức')) {
                handleChallengeAdmin();
              } else {
                setCurrentTab('online');
              }
            }}
            onAnalyzeMatch={handleAnalyzeFromHistory}
          />
        )}

        {currentTab === 'friends' && <CommunityFriends key={account?.id || 'guest'} account={account}
          onAccount={() => setShowAccount(true)} openRoom={code => {
            setRoomTarget(code);
            navigate('online');
          }}/>}

        {currentTab === 'admin' && (
          <AdminProfileView
            onChallengeAdmin={handleChallengeAdmin}
            currentUserProfile={profile}
            onOpenEditProfile={() => setIsProfileOpen(true)}
          />
        )}



        {currentTab === 'puzzles' && (
          <PuzzlesView
            userPuzzleElo={profile.ratings?.puzzle ?? 1480}
            onPuzzleSolved={handlePuzzleSolved}
          />
        )}

        {currentTab === 'news' && (
          <NewsView />
        )}

        {currentTab === 'architecture' && (
          <ArchitectureView />
        )}
        </React.Suspense>
      </main>

      {/* Footer with Theme Selector & Credits */}
      <footer className="py-3 px-4 border-t border-stone-800/80 bg-[#161512]/90 backdrop-blur-xs flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-stone-500 font-mono relative z-10">
        <div className="flex items-center gap-2">
          <span>chesshehee · Tiến Đức làm cho vui</span>
        </div>

        {/* Ambient Theme Selector & Quick Theme Modal Trigger */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsThemesModalOpen(true)}
            className="flex items-center gap-1 text-amber-400 hover:text-amber-300 transition cursor-pointer"
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Màu bàn cờ</span>
          </button>

          <span className="text-stone-700">|</span>

          <div className="flex items-center gap-1.5">
            <span className="flex items-center gap-1 text-stone-400">
              <Sparkles className="w-3 h-3 text-amber-400" />
              Nền:
            </span>
            <button
              onClick={() => setBgTheme('royal-amber')}
              className={`px-1.5 py-0.5 rounded cursor-pointer transition ${
                bgTheme === 'royal-amber' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'text-stone-500 hover:text-stone-300'
              }`}
            >
              Hoàng Gia
            </button>
            <button
              onClick={() => setBgTheme('cosmic-slate')}
              className={`px-1.5 py-0.5 rounded cursor-pointer transition ${
                bgTheme === 'cosmic-slate' ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40' : 'text-stone-500 hover:text-stone-300'
              }`}
            >
              Vũ Trụ
            </button>
            <button
              onClick={() => setBgTheme('subtle-grid')}
              className={`px-1.5 py-0.5 rounded cursor-pointer transition ${
                bgTheme === 'subtle-grid' ? 'bg-stone-800 text-stone-300 border border-stone-700' : 'text-stone-500 hover:text-stone-300'
              }`}
            >
              Lưới Cờ
            </button>
          </div>
        </div>
      </footer>

      {/* Feature 3: Board Theme Customization Modal */}
      <ThemesModal
        isOpen={isThemesModalOpen}
        onClose={() => setIsThemesModalOpen(false)}
      />

      {/* Profile Modal */}
      {isProfileOpen && (
        <ProfileModal
          profile={profile}
          onUpdateProfile={handleUpdateProfile}
          onClose={() => setIsProfileOpen(false)}
          onNavigate={(tab) => setCurrentTab(tab as any)}
          onOpenLogin={() => setShowSplash(true)}
        />
      )}
    </div>
  );
}
