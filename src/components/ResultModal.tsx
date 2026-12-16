import React, { useState } from 'react';
import { ArrowRight, Home, Play, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import type { AppScreen, GameMode, MultiplayerRoomState } from '../game/types.ts';
import { MAX_LEVEL } from '../game/levelGenerator.ts';

interface ResultModalProps {
  screen: Exclude<AppScreen, 'TITLE_MENU' | 'PLAYING'>;
  mode: GameMode;
  gauntletRound?: number;
  levelNumber: number;
  proMode: boolean;
  stats: {
    timeMs: number;
    moves: number;
    score: number;
    progressPct?: number;
    gemsCollected?: number;
  } | null;
  mpRoom: MultiplayerRoomState | null;
  mpPlayerId: string | null;
  isCrazyGames: boolean;
  onResume: () => void;
  onReplay: () => void;
  onNextLevel: () => void;
  onRewardedReviveOrBonus: () => Promise<void>;
  onRematch: () => void;
  onExitToMenu: () => void;
}

export const ResultModal: React.FC<ResultModalProps> = ({
  screen,
  mode,
  gauntletRound = 1,
  levelNumber,
  proMode,
  stats,
  mpRoom,
  mpPlayerId,
  isCrazyGames,
  onResume,
  onReplay,
  onNextLevel,
  onRewardedReviveOrBonus,
  onRematch,
  onExitToMenu,
}) => {
  const [rewardClaimed, setRewardClaimed] = useState(false);
  const [loadingAd, setLoadingAd] = useState(false);

  const handleRewardClick = async () => {
    if (rewardClaimed || loadingAd) return;
    setLoadingAd(true);
    try {
      await onRewardedReviveOrBonus();
      setRewardClaimed(true);
    } finally {
      setLoadingAd(false);
    }
  };

  const mpWon =
    mode === 'MULTIPLAYER' &&
    mpRoom &&
    (mpRoom.winnerId === mpPlayerId || !mpRoom.winnerId);

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[#111927] border border-slate-700 rounded-2xl p-5 sm:p-6 space-y-4 sm:space-y-5 shadow-2xl">
        {screen === 'PAUSED' && (
          <>
            <div className="text-center space-y-1">
              <h2 className="font-display font-bold text-2xl text-slate-50">Game Paused</h2>
              <p className="text-xs text-slate-400 font-mono-tabular">
                Level {levelNumber.toLocaleString()} / 10,000 {proMode ? '· Pro Mode' : ''}
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={onReplay}
                className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart Level</span>
              </button>
              <button
                type="button"
                onClick={onExitToMenu}
                className="w-full py-3 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Title Screen</span>
              </button>
            </div>
          </>
        )}

        {screen === 'VICTORY' && (
          <>
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-400/50 text-emerald-300 flex items-center justify-center mx-auto">
                <Trophy className="w-6 h-6" />
              </div>
              <h2 className="font-display font-bold text-2xl text-slate-50">
                {mode === 'MULTIPLAYER'
                  ? mpWon
                    ? 'Race Victory'
                    : 'Race Complete'
                  : mode === 'GAUNTLET'
                    ? gauntletRound >= 10
                      ? '10-Round Hard Gauntlet Cleared'
                      : `Hard Round ${gauntletRound} / 10 Cleared`
                    : mode === 'DAILY'
                      ? 'Daily Challenge Cleared'
                      : `Level ${levelNumber.toLocaleString()} Cleared`}
              </h2>
              <p className="text-xs text-slate-400">
                {proMode ? 'Pro Mode 1.5x Multiplier Applied' : 'Circuit Synchronized'}
              </p>
            </div>

            {stats && (
              <div className="grid grid-cols-3 gap-2.5 bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 text-center">
                <div>
                  <div className="text-[11px] text-slate-400">TIME</div>
                  <div className="font-mono-tabular font-bold text-sm text-sky-300">
                    {(stats.timeMs / 1000).toFixed(2)}s
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">MOVES</div>
                  <div className="font-mono-tabular font-bold text-sm text-slate-100">
                    {stats.moves}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">SCORE</div>
                  <div className="font-mono-tabular font-bold text-sm text-amber-300">
                    {stats.score.toLocaleString()}
                  </div>
                </div>
              </div>
            )}

            {mode === 'MULTIPLAYER' && mpRoom && (
              <div className="space-y-1.5">
                {mpRoom.players.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs"
                  >
                    <span className="font-semibold text-slate-100">
                      {p.name} {p.id === mpRoom.winnerId ? '· Winner' : ''}
                    </span>
                    <span className="font-mono-tabular text-sky-300">
                      {p.finishTimeMs ? `${(p.finishTimeMs / 1000).toFixed(2)}s` : `${p.progressPct.toFixed(0)}%`}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {!rewardClaimed && mode !== 'MULTIPLAYER' && (
              <button
                type="button"
                onClick={handleRewardClick}
                disabled={loadingAd}
                className="w-full py-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/50 text-sky-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {loadingAd
                    ? 'Claiming Bonus...'
                    : isCrazyGames
                      ? 'Watch Ad for +250 Rating Bonus'
                      : 'Claim +250 Apex Rating Bonus'}
                </span>
              </button>
            )}

            <div className="flex flex-col gap-2.5">
              {mode === 'GAUNTLET' && gauntletRound < 10 && (
                <button
                  type="button"
                  onClick={onNextLevel}
                  className="w-full py-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Next Hard Round ({gauntletRound + 1} / 10)</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
              {mode === 'CAMPAIGN' && levelNumber < MAX_LEVEL && (
                <button
                  type="button"
                  onClick={onNextLevel}
                  className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Next Level ({(levelNumber + 1).toLocaleString()})</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
              {mode === 'MULTIPLAYER' && (
                <button
                  type="button"
                  onClick={onRematch}
                  className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Rematch</span>
                </button>
              )}
              <button
                type="button"
                onClick={onReplay}
                className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={onExitToMenu}
                className="w-full py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white text-xs font-semibold cursor-pointer"
              >
                Back to Title Screen
              </button>
            </div>
          </>
        )}

        {screen === 'GAME_OVER' && (
          <>
            <div className="text-center space-y-1.5">
              <h2 className="font-display font-bold text-2xl text-rose-400">
                Shields Depleted
              </h2>
              <p className="text-xs text-slate-400">
                Reached {(stats?.progressPct ?? 0).toFixed(1)}% of Level {levelNumber.toLocaleString()}
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onReplay}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retry Level</span>
              </button>
              <button
                type="button"
                onClick={onExitToMenu}
                className="w-full py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white text-xs font-semibold cursor-pointer"
              >
                Back to Title Screen
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
