import React, { useState } from 'react';
import {
  Calendar,
  Flame,
  Grid3X3,
  Play,
  ShieldCheck,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { PlayerCareerLocal } from '../game/types.ts';
import { getTodayDateId } from '../game/levelGenerator.ts';
import heroBackdropUrl from '../assets/images/zigzag_hero_backdrop_1797395980006.jpg';
import crestEmblemUrl from '../assets/images/zigzag_crest_emblem_1797395979159.jpg';

interface TitleScreenProps {
  career: PlayerCareerLocal;
  proMode: boolean;
  muted: boolean;
  userDisplayName: string | null;
  isCrazyGames?: boolean;
  authError?: string | null;
  onDismissAuthError?: () => void;
  onlineCount: number;
  onToggleProMode: () => void;
  onToggleMute: () => void;
  onStartCampaign: (level: number) => void;
  onStartGauntlet: () => void;
  onStartDaily: () => void;
  onOpenLevels: () => void;
  onOpenMultiplayer: () => void;
  onOpenLeaderboard: () => void;
  onSignIn: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  career,
  proMode,
  muted,
  userDisplayName,
  isCrazyGames = false,
  authError = null,
  onDismissAuthError,
  onlineCount,
  onToggleProMode,
  onToggleMute,
  onStartCampaign,
  onStartGauntlet,
  onStartDaily,
  onOpenLevels,
  onOpenMultiplayer,
  onOpenLeaderboard,
  onSignIn,
}) => {
  const [logoFailed, setLogoFailed] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const todayId = getTodayDateId();
  const dailyDone = career.dailyCompletedDates.includes(todayId);

  return (
    <div className="relative h-[100dvh] w-full overflow-y-auto overflow-x-hidden bg-[#090E17] text-[#F4F1EA] flex flex-col justify-between pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {/* Key-Art Backdrop */}
      {!backdropFailed && (
        <img
          src={heroBackdropUrl}
          alt="Architectural cyber-circuit zigzag board backdrop"
          onError={() => setBackdropFailed(true)}
          className="fixed inset-0 w-full h-full object-cover opacity-60 pointer-events-none"
        />
      )}
      {/* Left-Side Atmospheric Gradient Scrim */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(100deg, rgba(9,14,23,0.97) 0%, rgba(9,14,23,0.88) 54%, rgba(9,14,23,0.42) 100%)',
        }}
      />

      {/* Top Cyber Header Bar */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-4 sm:px-8 pt-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {!logoFailed ? (
            <img
              src={crestEmblemUrl}
              alt="Zigzag Apex Emblem"
              onError={() => setLogoFailed(true)}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg object-cover border border-sky-400/70 shadow-[0_0_12px_rgba(56,189,248,0.35)] shrink-0"
            />
          ) : (
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0D1728] border border-sky-400/70 shadow-[0_0_12px_rgba(56,189,248,0.35)] flex items-center justify-center shrink-0">
              <svg viewBox="0 0 32 32" className="w-5 h-5" aria-hidden="true">
                <path d="M5 23 L12 10 L19 21 L27 8" fill="none" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="27" cy="8" r="3" fill="#F59E0B" />
              </svg>
            </span>
          )}
          <span className="font-display font-extrabold text-sm sm:text-base tracking-wide text-white whitespace-nowrap truncate">
            ZIGZAG APEX
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {userDisplayName ? (
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="px-3 py-2 min-h-[40px] rounded-xl bg-[#0D1728]/92 border border-sky-400/50 text-xs font-bold text-sky-200 hover:border-sky-300 cursor-pointer whitespace-nowrap max-w-[140px] truncate shadow-[0_0_12px_rgba(56,189,248,0.16)]"
            >
              {userDisplayName}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="px-3 py-2 min-h-[40px] rounded-xl bg-[#0D1728]/92 border border-amber-400/60 text-xs font-bold text-amber-300 hover:border-amber-300 cursor-pointer whitespace-nowrap shadow-[0_0_12px_rgba(245,158,11,0.16)]"
            >
              <span className="sm:hidden">Sign In</span>
              <span className="hidden sm:inline">{isCrazyGames ? 'Pilot Login' : 'Sign In with Google'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="p-2.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#0D1728]/92 border border-slate-600/80 text-slate-200 hover:border-sky-400/60 hover:text-white cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {authError && (
        <div className="relative z-10 mx-4 sm:mx-8 mt-2 max-w-xl px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-400/50 text-xs text-rose-200 flex items-center justify-between gap-2">
          <span>{authError}</span>
          {onDismissAuthError && (
            <button
              type="button"
              onClick={onDismissAuthError}
              className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-100 font-bold cursor-pointer shrink-0"
            >
              ×
            </button>
          )}
        </div>
      )}

      {/* Main Left-Anchored Hero Content */}
      <div className="relative z-10 px-4 sm:px-8 max-w-2xl my-auto py-4 flex flex-col gap-4 sm:gap-5">
        {/* Bespoke Inline SVG Title Lockup */}
        <div className="flex flex-col gap-2.5">
          <svg
            viewBox="0 0 420 56"
            className="w-60 sm:w-96 h-auto overflow-visible drop-shadow-[0_0_18px_rgba(56,189,248,0.3)]"
            aria-label="Zigzag Apex"
          >
            <path
              d="M4 42 L22 14 L40 42 L58 14"
              fill="none"
              stroke="#38BDF8"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="58" cy="14" r="4" fill="#F59E0B" />
            <text
              x="76"
              y="39"
              fill="#F8FAFC"
              fontFamily="Outfit, sans-serif"
              fontWeight="800"
              fontSize="36"
              letterSpacing="1.5"
            >
              ZIGZAG APEX
            </text>
          </svg>
          <p className="text-xs sm:text-base text-slate-300 max-w-lg leading-relaxed">
            Master 10,000 extended 3D circuit courses with dual-lane laser gates, quantum portal warps, daily challenges, and live 6-player races.
          </p>
        </div>

        {/* Career Telemetry Strip */}
        <div className="inline-flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3.5 py-2 rounded-xl bg-[#0B1424]/88 border border-sky-400/40 text-xs sm:text-sm text-slate-200 font-mono-tabular max-w-fit shadow-[0_0_16px_rgba(56,189,248,0.12)]">
          <span>
            LV <strong className="text-sky-300">{career.highestLevel.toLocaleString()}</strong> / 10,000
          </span>
          <span aria-hidden="true" className="text-slate-600">|</span>
          <span>
            RATING <strong className="text-amber-300">{career.rating.toLocaleString()}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-600">|</span>
          <span className="inline-flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-amber-400 fill-amber-400/30" />
            <strong>{career.dailyStreak}</strong>
          </span>
          {onlineCount > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-600">|</span>
              <span>
                <strong className="text-emerald-400">{onlineCount}</strong> Online
              </span>
            </>
          )}
        </div>

        {/* Primary CTA + 10-Round Hard Gauntlet + Pro Mode Toggle */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => onStartCampaign(career.highestLevel)}
            className="relative w-full sm:w-auto min-h-[52px] px-6 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 hover:brightness-110 active:scale-[0.98] text-slate-950 font-display font-extrabold text-sm sm:text-base flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-[0_0_24px_rgba(245,158,11,0.4)]"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>
              {career.highestLevel > 1
                ? `Continue Level ${career.highestLevel.toLocaleString()}`
                : 'Start Level 1'}
            </span>
          </button>

          <div className="grid grid-cols-2 sm:flex gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onStartGauntlet}
              className="min-h-[48px] px-3 sm:px-4 py-2.5 rounded-xl bg-gradient-to-b from-rose-500/25 to-rose-900/30 hover:from-rose-500/35 border border-rose-400/75 text-rose-200 font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer whitespace-nowrap shadow-[0_0_16px_rgba(244,63,94,0.2)]"
            >
              <Flame className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="truncate">10-Round Hard</span>
            </button>

            <button
              type="button"
              onClick={onToggleProMode}
              className={`min-h-[48px] px-3 sm:px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                proMode
                  ? 'bg-sky-500/25 border-sky-400 text-sky-200 shadow-[0_0_16px_rgba(56,189,248,0.25)]'
                  : 'bg-[#0D1728]/92 border-slate-600/80 text-slate-200 hover:border-sky-400/60'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0 text-sky-300" />
              <span className="truncate">Pro: {proMode ? 'ON (1.5x)' : 'OFF'}</span>
            </button>
          </div>
        </div>

        {/* Cyber Mode Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-w-xl">
          <button
            type="button"
            onClick={onOpenLevels}
            className="relative min-h-[76px] p-3 rounded-xl bg-gradient-to-b from-[#101D33]/95 to-[#0A111E]/95 border border-sky-400/55 hover:border-sky-300 flex flex-col items-start gap-1 text-left cursor-pointer transition-colors shadow-[0_0_14px_rgba(56,189,248,0.12)]"
          >
            <Grid3X3 className="w-4 h-4 text-sky-300" />
            <span className="text-xs font-extrabold text-white">10,000 Levels</span>
            <span className="text-[11px] text-sky-300/80">6 Tiers</span>
          </button>

          <button
            type="button"
            onClick={onStartDaily}
            className="relative min-h-[76px] p-3 rounded-xl bg-gradient-to-b from-[#1B1914]/95 to-[#0E0D0B]/95 border border-amber-400/55 hover:border-amber-300 flex flex-col items-start gap-1 text-left cursor-pointer transition-colors shadow-[0_0_14px_rgba(245,158,11,0.12)]"
          >
            <Calendar className="w-4 h-4 text-amber-300" />
            <span className="text-xs font-extrabold text-white">Daily Run</span>
            <span className="text-[11px] text-amber-300/80">{dailyDone ? 'Completed' : 'Live Today'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenMultiplayer}
            className="relative min-h-[76px] p-3 rounded-xl bg-gradient-to-b from-[#0E211D]/95 to-[#091312]/95 border border-emerald-400/55 hover:border-emerald-300 flex flex-col items-start gap-1 text-left cursor-pointer transition-colors shadow-[0_0_14px_rgba(16,185,129,0.12)]"
          >
            <Users className="w-4 h-4 text-emerald-300" />
            <span className="text-xs font-extrabold text-white">Multiplayer</span>
            <span className="text-[11px] text-emerald-300/80">1v1 &amp; 6-Player</span>
          </button>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="relative min-h-[76px] p-3 rounded-xl bg-gradient-to-b from-[#1D1528]/95 to-[#100B18]/95 border border-purple-400/55 hover:border-purple-300 flex flex-col items-start gap-1 text-left cursor-pointer transition-colors shadow-[0_0_14px_rgba(168,85,247,0.12)]"
          >
            <Trophy className="w-4 h-4 text-amber-300" />
            <span className="text-xs font-extrabold text-white">Leaderboards</span>
            <span className="text-[11px] text-purple-300/80">Global &amp; Daily</span>
          </button>
        </div>
      </div>

      {/* Control-Hint Footer */}
      <div className="relative z-10 px-4 sm:px-8 pb-2 text-[11px] sm:text-xs text-slate-400 font-mono-tabular">
        Tap / Space Turn · Swipe / Shift Lane Switch · E Boost · H Hint · Esc Pause
      </div>
    </div>
  );
};
