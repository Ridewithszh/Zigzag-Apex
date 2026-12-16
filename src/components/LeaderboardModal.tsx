import React, { useEffect, useState } from 'react';
import { Calendar, LogOut, Trophy, X } from 'lucide-react';
import type { DailyLeaderboardEntry, LeaderboardPlayer } from '../game/types.ts';
import { getTodayDateId } from '../game/levelGenerator.ts';
import {
  fetchDailyLeaderboard,
  fetchGlobalLeaderboard,
} from '../services/leaderboardService.ts';

interface LeaderboardModalProps {
  currentUserId: string | null;
  currentUserName: string | null;
  authError?: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  currentUserId,
  currentUserName,
  authError = null,
  onSignIn,
  onSignOut,
  onClose,
}) => {
  const [tab, setTab] = useState<'GLOBAL' | 'DAILY'>('GLOBAL');
  const [globalRows, setGlobalRows] = useState<LeaderboardPlayer[]>([]);
  const [dailyRows, setDailyRows] = useState<DailyLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const todayId = getTodayDateId();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);

    const load = async () => {
      try {
        if (tab === 'GLOBAL') {
          const rows = await fetchGlobalLeaderboard();
          if (active) setGlobalRows(rows);
        } else {
          const rows = await fetchDailyLeaderboard(todayId);
          if (active) setDailyRows(rows);
        }
      } catch {
        if (active) setErrorMsg('Unable to load leaderboard rankings right now.');
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [tab, todayId]);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-2xl max-h-[90dvh] bg-[#111927] border border-slate-700 rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base sm:text-lg text-slate-50 truncate">
                Global Leaderboards
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Live Firestore rankings · {todayId} UTC
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentUserId ? (
              <button
                type="button"
                onClick={onSignOut}
                className="px-3 min-h-[40px] rounded-lg bg-slate-800 border border-slate-700 text-xs text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer max-w-[140px] truncate"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{currentUserName || 'Sign Out'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="px-3.5 min-h-[40px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Sign In to Rank
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close leaderboards"
              className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Segmented Tabs */}
        <div className="px-4 sm:px-5 pt-3.5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('GLOBAL')}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              tab === 'GLOBAL'
                ? 'bg-sky-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 border border-slate-800'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Global Rating</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('DAILY')}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              tab === 'DAILY'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 border border-slate-800'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Daily Challenge ({todayId})</span>
          </button>
        </div>

        {authError && (
          <div className="mx-4 sm:mx-5 mt-3 px-3.5 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
            {authError}
          </div>
        )}

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1">
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Loading leaderboard...
            </div>
          ) : errorMsg ? (
            <div className="py-12 text-center text-sm text-rose-300">{errorMsg}</div>
          ) : tab === 'GLOBAL' ? (
            globalRows.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                No ranked players yet. Sign in with Google and clear a level to claim #1.
              </div>
            ) : (
              <div className="space-y-2">
                {globalRows.map((row, idx) => {
                  const isMe = row.uid === currentUserId;
                  return (
                    <div
                      key={row.uid}
                      className={`flex items-center justify-between px-4 py-3 rounded-xl border ${
                        isMe
                          ? 'bg-sky-500/15 border-sky-400/60'
                          : 'bg-slate-900/80 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono-tabular font-bold text-sm w-8 text-amber-300">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-100 truncate">
                            {row.displayName} {isMe ? '(You)' : ''}
                          </div>
                          <div className="text-xs text-slate-400 font-mono-tabular">
                            Lv {row.highestLevel.toLocaleString()} · {row.totalSolved} Solved · {row.dailyStreak}d Streak
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono-tabular">
                        <div className="text-sm font-bold text-sky-300">
                          {row.rating.toLocaleString()}
                        </div>
                        <div className="text-[11px] text-slate-400">RATING</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : dailyRows.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              No daily entries recorded yet for {todayId}. Complete today&apos;s Daily Challenge to set the pace.
            </div>
          ) : (
            <div className="space-y-2">
              {dailyRows.map((row, idx) => {
                const isMe = row.uid === currentUserId;
                return (
                  <div
                    key={row.uid}
                    className={`flex items-center justify-between px-4 py-3 rounded-xl border ${
                      isMe
                        ? 'bg-amber-500/15 border-amber-400/60'
                        : 'bg-slate-900/80 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-tabular font-bold text-sm w-8 text-amber-300">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-100 truncate">
                          {row.displayName} {isMe ? '(You)' : ''}
                        </div>
                        <div className="text-xs text-slate-400 font-mono-tabular">
                          {(row.timeMs / 1000).toFixed(2)}s · {row.moves} moves
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono-tabular">
                      <div className="text-sm font-bold text-emerald-300">
                        {row.score.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-slate-400">SCORE</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
