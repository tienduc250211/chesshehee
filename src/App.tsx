import { Menu, X, Newspaper, Code2, ChevronRight } from 'lucide-react';
import { ChessPieceIcon } from './components/ChessPieces';
import { readMoves } from './utils/replay';
import React, { useState, useEffect } from 'react';
import { PlayerProfile, FriendItem, TimeControlKey, ChessOpening, MatchHistoryItem } from './types';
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
const FriendsView = React.lazy(() => import('./components/FriendsView').then(m => ({ default: m.FriendsView })));
const GameAnalysisView = React.lazy(() => import('./components/GameAnalysisView').then(m => ({ default: m.GameAnalysisView })));
const OpeningExplorerView = React.lazy(() => import('./components/OpeningExplorerView').then(m => ({ default: m.OpeningExplorerView })));
const LeaderboardView = React.lazy(() => import('./components/LeaderboardView').then(m => ({ default: m.LeaderboardView })));

export default function App() {
  const [showSplash, setShowSplash] = useState(false);
  const [currentTab, setCurrentTab] = useState<
    'online' | 'ai' | 'analysis' | 'openings' | 'leaderboard' | 'history' | 'friends' | 'puzzles' | 'admin' | 'news' | 'architecture'
  >('online');
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isThemesModalOpen, setIsThemesModalOpen] = useState(false);
  const [bgTheme, setBgTheme] = useState<BackgroundTheme>('subtle-grid');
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

  const handleEloUpdate = (category: string, newRating: number, stat: 'wins' | 'losses' | 'draws') => {
    setProfile((prev) => {
      const currentRatings = prev.ratings || { bullet: 1500, blitz: 1520, rapid: 1550, puzzle: 1480 };
      const currentStats = prev.stats || { wins: 0, losses: 0, draws: 0, totalGames: 0 };
      return sanitizeProfile({
        ...prev,
        ratings: {
          ...currentRatings,
          [category]: newRating,
        },
        stats: {
          ...currentStats,
          [stat]: (currentStats[stat] || 0) + 1,
          totalGames: (currentStats.totalGames || 0) + 1,
        },
      });
    });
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

  const handleChallengeFriend = (friend: FriendItem, timeControl: TimeControlKey) => {
    if (friend.id === 'admin_tienduc') {
      setChallengeAdminTrigger(true);
      setCurrentTab('ai');
    } else {
      setCurrentTab('online');
    }
  };

  const handleChallengeFromLeaderboard = (playerName: string, playerElo: number, isAdmin?: boolean) => {
    if (isAdmin || playerName.includes('Tiến Đức')) {
      handleChallengeAdmin();
    } else {
      setCurrentTab('ai');
    }
  };

  const handleAnalyzeFromHistory = (match: MatchHistoryItem) => {
    const moves = readMoves(match.pgn);
    if (!moves.length) return alert('Ván này chưa có biên bản hợp lệ.');
    setAnalysisMoves(moves);
    setAnalysisWhite(match.myColor === 'w' ? profile.username : match.opponentName);
    setAnalysisBlack(match.myColor === 'b' ? profile.username : match.opponentName);
    setCurrentTab('analysis');
  };

  const handlePracticeOpeningWithAi = (opening: ChessOpening) => {
    setChallengeAdminTrigger(false);
    setCurrentTab('ai');
  };

  const [menu, setMenu] = useState(false);
  const sections = [
    ['Thi đấu', [['online','Chơi online',Swords],['ai','Đấu máy AI',Bot],['friends','Bạn bè',Users]]],
    ['Luyện tập', [['puzzles','Bài tập',Puzzle],['openings','Khai cuộc',BookOpen],['analysis','Phân tích',BrainCircuit]]],
    ['Khám phá', [['history','Lịch sử',History],['leaderboard','Xếp hạng',Trophy],['news','Tin tức',Newspaper],['admin','Tác giả',Crown],['architecture','Kiến trúc',Code2]]],
  ] as const;
  useEffect(() => {
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, []);
  const navigate = (tab: typeof currentTab) => {
    setMenu(false);
    setChallengeAdminTrigger(false);
    setCurrentTab(tab);
    window.scrollTo(0, 0);
  };

  return (
    <div className="club min-h-screen text-stone-100 flex flex-col">
      <AmbientBackground theme={bgTheme} />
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

      {menu && <button aria-label="Đóng menu" className="fixed inset-0 bg-black/60 z-40" onClick={() => setMenu(false)}/>}
      <aside className={'rail ' + (menu ? 'opened' : '')}>
        <button className="wordmark" onClick={() => navigate('online')}><ChessPieceIcon type="n" color="w" className="size-10"/>Open<span>Chess</span></button>
        {sections.map(([heading,items]) => <nav key={heading} aria-label={heading}>
          <h2>{heading}</h2>
          {items.map(([tab,label,Icon]) => <button key={tab} aria-current={tab===currentTab ? 'page' : undefined} onClick={() => navigate(tab)}>
            <Icon size={18}/>{label}{tab===currentTab && <ChevronRight size={15} className="ml-auto"/>}
          </button>)}
        </nav>)}
        <button className="login" onClick={() => {setMenu(false);setShowSplash(true)}}><LogIn size={17}/>Đổi hồ sơ</button>
      </aside>
      <header className="clubbar">
        <button className="hamburger" aria-label="Menu" onClick={() => setMenu(true)}><Menu/></button>
        <strong>{sections.flatMap(([,items]) => [...items]).find(item => item[0]===currentTab)?.[1]}</strong>
        <button className="ml-auto" title="Giao diện bàn cờ" onClick={() => setIsThemesModalOpen(true)}><Palette size={19}/></button>
        <button className="clubuser" onClick={() => setIsProfileOpen(true)}>
          <span>{profile.username.slice(0,1)}</span>
          <div>{profile.username}<small>{profile.ratings.blitz} Elo · Blitz</small></div>
        </button>
      </header>
      {/* Main View Area */}
      <main className="flex-1 p-3 sm:p-6 flex flex-col items-center justify-center relative z-10">
        <React.Suspense fallback={<p role="status">Đang tải…</p>}>
        {currentTab === 'online' && (
          <OnlineGameView
            username={profile.username}
            ratings={profile.ratings}
            onEloUpdate={handleEloUpdate}
          />
        )}

        {currentTab === 'ai' && (
          <AiGameView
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
        {currentTab === 'leaderboard' && (
          <LeaderboardView
            currentUserProfile={profile}
            onChallengePlayer={handleChallengeFromLeaderboard}
            onOpenAdminProfile={() => setCurrentTab('admin')}
          />
        )}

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

        {currentTab === 'friends' && (
          <FriendsView
            onChallengeFriend={handleChallengeFriend}
            onOpenAdminProfile={() => setCurrentTab('admin')}
            currentUserProfile={profile}
          />
        )}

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
          <span>OpenChess · Tiến Đức</span>
        </div>

        {/* Ambient Theme Selector & Quick Theme Modal Trigger */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsThemesModalOpen(true)}
            className="flex items-center gap-1 text-amber-400 hover:text-amber-300 transition cursor-pointer"
          >
            <Palette className="w-3.5 h-3.5" />
            <span>5 Theme Bàn Cờ FIDE</span>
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
