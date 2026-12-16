import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  resolveRedirectSignIn,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './firebase.ts';
import {
  generateLevel,
  getDailyLevelNumber,
  getTodayDateId,
  HARD_GAUNTLET_LEVELS,
  MAX_LEVEL,
} from './game/levelGenerator.ts';
import type {
  AppScreen,
  GameMode,
  MultiplayerRoomState,
  PlayerCareerLocal,
} from './game/types.ts';
import { crazyGames } from './services/crazyGames.ts';
import {
  fetchGlobalLeaderboard,
  loadLocalCareer,
  saveLocalCareer,
  submitDailyChallengeEntry,
  syncCloudCareer,
} from './services/leaderboardService.ts';
import { multiplayerClient } from './services/multiplayerClient.ts';
import { soundEngine } from './utils/audio.ts';
import { GameCanvas, type GameCanvasHandle, type HudSnapshot } from './components/GameCanvas.tsx';
import { GameHUD } from './components/GameHUD.tsx';
import { LeaderboardModal } from './components/LeaderboardModal.tsx';
import { LevelBrowserModal } from './components/LevelBrowserModal.tsx';
import { MultiplayerModal } from './components/MultiplayerModal.tsx';
import { ResultModal } from './components/ResultModal.tsx';
import { TitleScreen } from './components/TitleScreen.tsx';

const INITIAL_HUD: HudSnapshot = {
  progressPct: 0,
  elapsedMs: 0,
  score: 0,
  moves: 0,
  shields: 3,
  maxShields: 3,
  boostCharge: 0,
  isBoosting: false,
  gemsCollected: 0,
  combo: 0,
  currentLane: 0,
  hintActive: false,
  bannerText: null,
};

export default function App() {
  const canvasRef = useRef<GameCanvasHandle | null>(null);

  const [screen, setScreen] = useState<AppScreen>('TITLE_MENU');
  const [mode, setMode] = useState<GameMode>('CAMPAIGN');
  const [gauntletRound, setGauntletRound] = useState<number>(1);
  const [currentLevelNum, setCurrentLevelNum] = useState<number>(1);
  const [customSeed, setCustomSeed] = useState<string | undefined>(undefined);
  const [proMode, setProMode] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [runKey, setRunKey] = useState<number>(0);

  const [career, setCareer] = useState<PlayerCareerLocal>(() => loadLocalCareer());
  const [user, setUser] = useState<User | null>(null);
  const [cgUsername, setCgUsername] = useState<string | null>(null);
  const [localPilotName, setLocalPilotName] = useState<string | null>(() => {
    try {
      const saved = crazyGames.loadItem('zigzag_apex_pilot_name');
      return saved && saved.trim() ? saved.trim() : null;
    } catch {
      return null;
    }
  });
  const [showPilotModal, setShowPilotModal] = useState(false);
  const [pilotDraft, setPilotDraft] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [worldRank, setWorldRank] = useState<number | null>(null);
  const [onlineCount, setOnlineCount] = useState<number>(0);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [resultStats, setResultStats] = useState<{
    timeMs: number;
    moves: number;
    score: number;
    progressPct?: number;
    gemsCollected?: number;
  } | null>(null);

  // Modals
  const [showLevels, setShowLevels] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showMultiplayer, setShowMultiplayer] = useState(false);

  // Multiplayer room state
  const [mpRoom, setMpRoom] = useState<MultiplayerRoomState | null>(null);
  const [mpPlayerId, setMpPlayerId] = useState<string | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);
  const prevMpStatusRef = useRef<string | null>(null);

  // Boot Firebase check, CrazyGames SDK, Redirect Auth, and Auth listener
  useEffect(() => {
    crazyGames.init().then(async () => {
      if (crazyGames.isCrazyGames()) {
        const cgUser = await crazyGames.getUser();
        if (cgUser?.username) setCgUsername(cgUser.username);
      }
    });
    resolveRedirectSignIn().then((res) => {
      if (res.error && !res.unauthorizedDomain) setAuthError(res.error);
    });
    testConnection();

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) setAuthError(null);
      if (nextUser && nextUser.emailVerified) {
        try {
          const synced = await syncCloudCareer(loadLocalCareer());
          setCareer(synced);
          const lb = await fetchGlobalLeaderboard();
          const rankIdx = lb.findIndex((p) => p.uid === nextUser.uid);
          if (rankIdx >= 0) setWorldRank(rankIdx + 1);
        } catch {
          // Handled cleanly by ErrorBoundary or local fallback
        }
      } else {
        setWorldRank(null);
      }
    });

    return () => unsubAuth();
  }, []);

  // Poll real online player count from backend (skip on static hosts where no WS server runs)
  useEffect(() => {
    if (screen !== 'TITLE_MENU') return;
    const host = window.location.hostname.toLowerCase();
    if (host.endsWith('.github.io') || host.includes('crazygames') || window.location.protocol === 'file:') {
      setOnlineCount(0);
      return;
    }
    let active = true;
    const loadStats = async () => {
      try {
        const res = await fetch('/api/multiplayer/rooms');
        if (!res.ok) return;
        const data = (await res.json()) as { totalOnline?: number };
        if (active && typeof data.totalOnline === 'number') {
          setOnlineCount(data.totalOnline);
        }
      } catch {
        // Ignore transient offline error
      }
    };
    loadStats();
    const timer = setInterval(loadStats, 12000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [screen]);

  // Subscribe to WebSocket Multiplayer client
  useEffect(() => {
    const unsub = multiplayerClient.subscribe((room, playerId, error) => {
      setMpRoom(room);
      setMpPlayerId(playerId);
      setMpError(error);

      const prevStatus = prevMpStatusRef.current;
      const nextStatus = room?.status ?? null;
      prevMpStatusRef.current = nextStatus;

      if (room && nextStatus === 'RACING' && prevStatus !== 'RACING') {
        setShowMultiplayer(false);
        setShowLevels(false);
        setShowLeaderboard(false);
        setMode('MULTIPLAYER');
        setCurrentLevelNum(room.levelNumber);
        setCustomSeed(room.seed);
        setResultStats(null);
        setRunKey((k) => k + 1);
        setScreen('PLAYING');
        crazyGames.gameplayStart();
      }
    });
    return unsub;
  }, []);

  const activeLevel = useMemo(
    () => generateLevel(currentLevelNum, `${customSeed ?? `zigzag-apex-lv-${currentLevelNum}`}-${runKey === 0 ? '' : ''}`),
    [currentLevelNum, customSeed, runKey],
  );

  // Cleanly re-seed only by level/seed, while runKey resets simulation
  const levelObject = useMemo(
    () => generateLevel(currentLevelNum, customSeed),
    [currentLevelNum, customSeed],
  );
  void activeLevel;

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const startCampaignLevel = useCallback((lv: number) => {
    const clamped = Math.max(1, Math.min(MAX_LEVEL, lv));
    setMode('CAMPAIGN');
    setCurrentLevelNum(clamped);
    setCustomSeed(undefined);
    setResultStats(null);
    setShowLevels(false);
    setShowMultiplayer(false);
    setShowLeaderboard(false);
    setRunKey((k) => k + 1);
    setScreen('PLAYING');
    crazyGames.gameplayStart();
  }, []);

  const startDailyChallenge = useCallback(() => {
    const dateId = getTodayDateId();
    const lvNum = getDailyLevelNumber(dateId);
    setMode('DAILY');
    setCurrentLevelNum(lvNum);
    setCustomSeed(`daily-${dateId}`);
    setResultStats(null);
    setShowLevels(false);
    setShowMultiplayer(false);
    setShowLeaderboard(false);
    setRunKey((k) => k + 1);
    setScreen('PLAYING');
    crazyGames.gameplayStart();
  }, []);

  const startGauntlet = useCallback(() => {
    setMode('GAUNTLET');
    setGauntletRound(1);
    setCurrentLevelNum(HARD_GAUNTLET_LEVELS[0]);
    setCustomSeed(`gauntlet-r1-${HARD_GAUNTLET_LEVELS[0]}`);
    setResultStats(null);
    setShowLevels(false);
    setShowMultiplayer(false);
    setShowLeaderboard(false);
    setRunKey((k) => k + 1);
    setScreen('PLAYING');
    crazyGames.gameplayStart();
  }, []);

  const handleLevelComplete = useCallback(
    async (stats: { timeMs: number; moves: number; score: number; gemsCollected: number; mistakes: number }) => {
      crazyGames.gameplayStop();
      setResultStats(stats);
      setScreen('VICTORY');

      const todayId = getTodayDateId();
      const updated: PlayerCareerLocal = {
        ...career,
        totalSolved: career.totalSolved + 1,
        totalStars: career.totalStars + (stats.mistakes === 0 ? 3 : stats.mistakes === 1 ? 2 : 1),
        totalMoves: career.totalMoves + stats.moves,
        bestScore: Math.max(career.bestScore, stats.score),
        rating: Math.min(10000, career.rating + (proMode ? 24 : 15) + (mode === 'MULTIPLAYER' ? 35 : 0)),
        highestLevel:
          mode === 'CAMPAIGN' && currentLevelNum >= career.highestLevel
            ? Math.min(MAX_LEVEL, currentLevelNum + 1)
            : career.highestLevel,
        dailyCompletedDates:
          mode === 'DAILY' && !career.dailyCompletedDates.includes(todayId)
            ? [...career.dailyCompletedDates, todayId].slice(-366)
            : career.dailyCompletedDates,
        dailyStreak:
          mode === 'DAILY' && !career.dailyCompletedDates.includes(todayId)
            ? career.dailyStreak + 1
            : career.dailyStreak,
        recentClears: [`Lv ${currentLevelNum} (${(stats.timeMs / 1000).toFixed(1)}s)`, ...career.recentClears].slice(0, 25),
      };

      setCareer(updated);
      saveLocalCareer(updated);

      if (currentLevelNum % 10 === 0 || mode === 'DAILY' || mode === 'MULTIPLAYER') {
        crazyGames.happytime();
      }
      if (mode === 'CAMPAIGN' && updated.totalSolved % 5 === 0) {
        await crazyGames.requestMidgameAd();
      }

      if (user && user.emailVerified) {
        try {
          await syncCloudCareer(updated);
          if (mode === 'DAILY') {
            await submitDailyChallengeEntry(todayId, stats.timeMs, stats.moves, stats.score);
          }
          const lb = await fetchGlobalLeaderboard();
          const rankIdx = lb.findIndex((p) => p.uid === user.uid);
          if (rankIdx >= 0) setWorldRank(rankIdx + 1);
        } catch {
          // Non-blocking sync error
        }
      }
    },
    [career, currentLevelNum, mode, proMode, user],
  );

  const handleGameOver = useCallback(
    (stats: { progressPct: number; timeMs: number; moves: number; score: number }) => {
      crazyGames.gameplayStop();
      setResultStats(stats);
      setScreen('GAME_OVER');
    },
    [],
  );

  const handleReplay = useCallback(() => {
    setResultStats(null);
    setScreen('PLAYING');
    canvasRef.current?.resetRun();
    crazyGames.gameplayStart();
  }, []);

  const handleNextLevel = useCallback(() => {
    if (mode === 'GAUNTLET') {
      const nextRound = Math.min(10, gauntletRound + 1);
      const nextLv = HARD_GAUNTLET_LEVELS[nextRound - 1] ?? MAX_LEVEL;
      setGauntletRound(nextRound);
      setCurrentLevelNum(nextLv);
      setCustomSeed(`gauntlet-r${nextRound}-${nextLv}`);
      setResultStats(null);
      setRunKey((k) => k + 1);
      setScreen('PLAYING');
      crazyGames.gameplayStart();
      return;
    }
    const next = Math.min(MAX_LEVEL, currentLevelNum + 1);
    startCampaignLevel(next);
  }, [mode, gauntletRound, currentLevelNum, startCampaignLevel]);

  const handleRewardedBonus = useCallback(async () => {
    const ok = await crazyGames.requestRewardedAd();
    if (!ok) return;
    const boosted: PlayerCareerLocal = {
      ...career,
      rating: Math.min(10000, career.rating + 250),
    };
    setCareer(boosted);
    saveLocalCareer(boosted);
    if (user && user.emailVerified) {
      try {
        await syncCloudCareer(boosted);
      } catch {
        // Ignore
      }
    }
  }, [career, user]);

  // Global keyboard shortcuts (Esc Pause, R Reset)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showLevels) setShowLevels(false);
        else if (showLeaderboard) setShowLeaderboard(false);
        else if (showMultiplayer) setShowMultiplayer(false);
        else if (screen === 'PLAYING') {
          setScreen('PAUSED');
          crazyGames.gameplayStop();
        } else if (screen === 'PAUSED') {
          setScreen('PLAYING');
          crazyGames.gameplayStart();
        }
      } else if (e.key.toLowerCase() === 'r' && screen === 'PLAYING') {
        canvasRef.current?.resetRun();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, showLevels, showLeaderboard, showMultiplayer]);

  const rivals = useMemo(() => {
    if (mode !== 'MULTIPLAYER' || !mpRoom) return [];
    return mpRoom.players.filter((p) => p.id !== mpPlayerId);
  }, [mode, mpRoom, mpPlayerId]);

  const handleSignIn = async () => {
    setAuthError(null);
    if (crazyGames.isCrazyGames()) {
      const cgUser = await crazyGames.promptAuth();
      if (cgUser?.username) setCgUsername(cgUser.username);
      return;
    }
    const res = await signInWithGoogle();
    if (res.unauthorizedDomain) {
      setPilotDraft(localPilotName || 'Apex Pilot');
      setShowPilotModal(true);
      return;
    }
    if (res.error) {
      setAuthError(res.error);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    if (localPilotName) {
      setLocalPilotName(null);
      crazyGames.saveItem('zigzag_apex_pilot_name', '');
    }
    await signOutUser();
  };

  const handleSavePilotName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pilotDraft.trim().slice(0, 28);
    if (!cleaned) return;
    setLocalPilotName(cleaned);
    crazyGames.saveItem('zigzag_apex_pilot_name', cleaned);
    setShowPilotModal(false);
  };

  const effectiveDisplayName = user?.displayName ?? cgUsername ?? localPilotName ?? null;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#090E17] text-[#F4F1EA]">
      {screen === 'TITLE_MENU' ? (
        <TitleScreen
          career={career}
          proMode={proMode}
          muted={muted}
          userDisplayName={effectiveDisplayName}
          isCrazyGames={crazyGames.isCrazyGames()}
          authError={authError}
          onDismissAuthError={() => setAuthError(null)}
          onlineCount={onlineCount}
          onToggleProMode={() => setProMode((p) => !p)}
          onToggleMute={toggleMute}
          onStartCampaign={startCampaignLevel}
          onStartGauntlet={startGauntlet}
          onStartDaily={startDailyChallenge}
          onOpenLevels={() => setShowLevels(true)}
          onOpenMultiplayer={() => setShowMultiplayer(true)}
          onOpenLeaderboard={() => setShowLeaderboard(true)}
          onSignIn={handleSignIn}
        />
      ) : (
        <div className="relative h-full w-full">
          <GameCanvas
            key={`${levelObject.seed}-${runKey}`}
            ref={canvasRef}
            level={levelObject}
            paused={screen !== 'PLAYING'}
            proMode={proMode}
            isMultiplayer={mode === 'MULTIPLAYER'}
            rivals={rivals}
            onHudUpdate={setHud}
            onProgressSync={(pct, fin, timeMs, mistakes) => {
              if (mode === 'MULTIPLAYER') {
                multiplayerClient.sendProgress(pct, fin, timeMs, mistakes);
              }
            }}
            onLevelComplete={handleLevelComplete}
            onGameOver={handleGameOver}
          />

          <GameHUD
            level={levelObject}
            mode={mode}
            gauntletRound={gauntletRound}
            proMode={proMode}
            hud={hud}
            muted={muted}
            worldRank={worldRank}
            streak={career.dailyStreak}
            rivals={rivals}
            lobbyCount={mpRoom?.players.length ?? 1}
            onTurn={() => canvasRef.current?.triggerTurn()}
            onLaneSwitch={() => canvasRef.current?.triggerLaneSwitch()}
            onBoost={() => canvasRef.current?.triggerBoost()}
            onHint={() => canvasRef.current?.activateHint()}
            onReset={() => canvasRef.current?.resetRun()}
            onToggleMute={toggleMute}
            onPause={() => {
              setScreen('PAUSED');
              crazyGames.gameplayStop();
            }}
            onOpenMultiplayer={() => setShowMultiplayer(true)}
          />

          {(screen === 'PAUSED' || screen === 'VICTORY' || screen === 'GAME_OVER') && (
            <ResultModal
              screen={screen}
              mode={mode}
              gauntletRound={gauntletRound}
              levelNumber={levelObject.levelNumber}
              proMode={proMode}
              stats={resultStats}
              mpRoom={mpRoom}
              mpPlayerId={mpPlayerId}
              isCrazyGames={crazyGames.isCrazyGames()}
              onResume={() => {
                setScreen('PLAYING');
                crazyGames.gameplayStart();
              }}
              onReplay={handleReplay}
              onNextLevel={handleNextLevel}
              onRewardedReviveOrBonus={handleRewardedBonus}
              onRematch={() => {
                multiplayerClient.rematch();
                setShowMultiplayer(true);
              }}
              onExitToMenu={() => {
                crazyGames.gameplayStop();
                if (mode === 'MULTIPLAYER') multiplayerClient.leaveRoom();
                setScreen('TITLE_MENU');
              }}
            />
          )}
        </div>
      )}

      {showLevels && (
        <LevelBrowserModal
          highestUnlocked={career.highestLevel}
          practiceUnlockedAll={career.practiceUnlockedAll}
          onTogglePracticeAll={() => {
            const next: PlayerCareerLocal = {
              ...career,
              practiceUnlockedAll: !career.practiceUnlockedAll,
            };
            setCareer(next);
            saveLocalCareer(next);
          }}
          onSelectLevel={startCampaignLevel}
          onClose={() => setShowLevels(false)}
        />
      )}

      {showMultiplayer && (
        <MultiplayerModal
          room={mpRoom}
          playerId={mpPlayerId}
          error={mpError}
          defaultName={effectiveDisplayName || 'Apex Pilot'}
          onQuickMatch={(name, lv) => multiplayerClient.quickMatch(name, lv)}
          onCreateRoom={(name, lv) => multiplayerClient.createRoom(name, lv)}
          onJoinRoom={(name, code) => multiplayerClient.joinRoom(name, code)}
          onSetLevel={(lv) => multiplayerClient.setLevel(lv)}
          onSetReady={(r) => multiplayerClient.setReady(r)}
          onLeave={() => multiplayerClient.leaveRoom()}
          onClose={() => setShowMultiplayer(false)}
        />
      )}

      {showLeaderboard && (
        <LeaderboardModal
          currentUserId={user?.uid ?? null}
          currentUserName={effectiveDisplayName}
          authError={authError}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      {showPilotModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePilotName}
            className="w-full max-w-md bg-[#111927] border border-sky-400/50 rounded-2xl p-5 shadow-2xl flex flex-col gap-4"
          >
            <div>
              <h2 className="font-display font-bold text-lg text-white">Pilot Profile</h2>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                Google Sign-In is restricted on <span className="text-sky-300 font-mono-tabular">{window.location.hostname}</span> until this domain is authorized in your own Firebase project. Set your Pilot Callsign below to save progress locally and race in Multiplayer.
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="pilot-callsign-input" className="text-xs font-bold text-slate-300">
                Pilot Callsign
              </label>
              <input
                id="pilot-callsign-input"
                type="text"
                maxLength={28}
                value={pilotDraft}
                onChange={(e) => setPilotDraft(e.target.value)}
                placeholder="Apex Pilot"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090E17] border border-slate-700 focus:border-sky-400 focus:outline-none text-sm text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowPilotModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                Save Pilot Profile
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
