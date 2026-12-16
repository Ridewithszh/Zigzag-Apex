import React, { useState } from 'react';
import { Lock, Play, Unlock, X } from 'lucide-react';
import { COMPLEXITY_TIERS, getDifficultyPercent, MAX_LEVEL } from '../game/levelGenerator.ts';

interface LevelBrowserModalProps {
  highestUnlocked: number;
  practiceUnlockedAll: boolean;
  onTogglePracticeAll: () => void;
  onSelectLevel: (level: number) => void;
  onClose: () => void;
}

export const LevelBrowserModal: React.FC<LevelBrowserModalProps> = ({
  highestUnlocked,
  practiceUnlockedAll,
  onTogglePracticeAll,
  onSelectLevel,
  onClose,
}) => {
  const [selectedTierId, setSelectedTierId] = useState<number>(() => {
    const t = COMPLEXITY_TIERS.find(
      (tier) => highestUnlocked >= tier.minLevel && highestUnlocked <= tier.maxLevel,
    );
    return t?.id ?? 1;
  });
  const [jumpInput, setJumpInput] = useState<string>(String(highestUnlocked));

  const activeTier =
    COMPLEXITY_TIERS.find((t) => t.id === selectedTierId) ?? COMPLEXITY_TIERS[0];

  // Sample milestone levels inside selected tier for crisp 1-click access
  const tierSpan = activeTier.maxLevel - activeTier.minLevel;
  const sampleCount = 24;
  const sampleLevels: number[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const lv =
      i === sampleCount - 1
        ? activeTier.maxLevel
        : Math.round(activeTier.minLevel + (tierSpan * i) / (sampleCount - 1));
    if (!sampleLevels.includes(lv)) sampleLevels.push(lv);
  }

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Math.max(1, Math.min(MAX_LEVEL, parseInt(jumpInput, 10) || 1));
    if (!practiceUnlockedAll && parsed > highestUnlocked) return;
    onSelectLevel(parsed);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-3xl max-h-[90dvh] bg-[#111927] border border-slate-700 rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-800">
          <div className="min-w-0">
            <h2 className="font-display font-bold text-base sm:text-lg text-slate-50">
              10,000-Level Circuit Matrix
            </h2>
            <p className="text-xs text-slate-400">
              Unlocked up to Level {highestUnlocked.toLocaleString()}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onTogglePracticeAll}
              className={`px-3 min-h-[40px] rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                practiceUnlockedAll
                  ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              {practiceUnlockedAll ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{practiceUnlockedAll ? 'Practice: ON' : 'Unlock All'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close level browser"
              className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tier Tabs */}
        <div className="px-5 pt-4 flex gap-2 overflow-x-auto pb-2">
          {COMPLEXITY_TIERS.map((tier) => (
            <button
              key={tier.id}
              type="button"
              onClick={() => setSelectedTierId(tier.id)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                selectedTierId === tier.id
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-slate-900/80 text-slate-300 border-slate-800 hover:border-slate-600'
              }`}
            >
              T{tier.id} · {tier.minLevel.toLocaleString()}–{tier.maxLevel.toLocaleString()}
            </button>
          ))}
        </div>

        {/* Active Tier Info + Direct Jump */}
        <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80">
          <div>
            <div className="text-sm font-bold text-slate-100">{activeTier.name}</div>
            <div className="text-xs text-slate-400">{activeTier.mechanicsSummary}</div>
          </div>

          <form onSubmit={handleJump} className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={practiceUnlockedAll ? MAX_LEVEL : highestUnlocked}
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              className="w-28 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-amber-400"
              placeholder="1 - 10000"
            />
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Go to Level
            </button>
          </form>
        </div>

        {/* Level Milestone Grid */}
        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
          {sampleLevels.map((lv) => {
            const locked = !practiceUnlockedAll && lv > highestUnlocked;
            const diff = getDifficultyPercent(lv);
            return (
              <button
                key={lv}
                type="button"
                disabled={locked}
                onClick={() => onSelectLevel(lv)}
                className={`p-3 rounded-xl border text-left transition-colors flex flex-col gap-1 ${
                  locked
                    ? 'bg-slate-900/50 border-slate-800/80 text-slate-600 cursor-not-allowed'
                    : lv === 10000
                      ? 'bg-amber-500/15 border-amber-400/70 hover:bg-amber-500/25 text-amber-200 cursor-pointer'
                      : 'bg-slate-900/90 border-slate-700/80 hover:border-sky-400/70 text-slate-100 cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-tabular font-bold text-sm">
                    {lv.toLocaleString()}
                  </span>
                  {locked ? (
                    <Lock className="w-3 h-3 text-slate-600" />
                  ) : (
                    <Play className="w-3 h-3 text-sky-400" />
                  )}
                </div>
                <span className="text-[11px] font-mono-tabular text-slate-400">
                  {diff}% Diff
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
