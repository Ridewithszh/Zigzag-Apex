import React from 'react';
import {
  ArrowLeftRight,
  ChevronsRight,
  Crosshair,
  Diamond,
  Flame,
  Lightbulb,
  Pause,
  RotateCcw,
  Shield,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GameMode, MultiplayerPlayerState, ZigzagLevel } from '../game/types.ts';
import type { HudSnapshot } from './GameCanvas.tsx';

interface GameHUDProps {
  level: ZigzagLevel;
  mode: GameMode;
  gauntletRound?: number;
  proMode: boolean;
  hud: HudSnapshot;
  muted: boolean;
  worldRank: number | null;
  streak: number;
  rivals: MultiplayerPlayerState[];
  lobbyCount: number;
  onTurn: () => void;
  onLaneSwitch: () => void;
  onBoost: () => void;
  onHint: () => void;
  onReset: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onOpenMultiplayer: () => void;
}

function formatChronometer(ms: number): string {
  const totalSeconds = Math.max(0, ms / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  const centis = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  level,
  mode,
  gauntletRound = 1,
  proMode,
  hud,
  muted,
  worldRank,
  streak,
  rivals,
  lobbyCount,
  onTurn,
  onLaneSwitch,
  onBoost,
  onHint,
  onReset,
  onToggleMute,
  onPause,
  onOpenMultiplayer,
}) => {
  const leadRival = rivals[0] ?? null;
  const boostReady = hud.boostCharge >= 100 || hud.isBoosting;
  const filledLobbySlots = Math.min(6, Math.max(1, lobbyCount));

  return (
    <div className="pointer-events-none fixed inset-0 flex flex-col justify-between z-20 px-2.5 sm:px-5 pt-[max(0.45rem,env(safe-area-inset-top))] pb-[max(0.45rem,env(safe-area-inset-bottom))]">
      {/* TOP ULTRA-SLIM HUD BAR (Single compact row so 88%+ of viewport stays open for 3D playfield) */}
      <div className="flex flex-col items-center gap-1.5 w-full max-w-6xl mx-auto">
        <div className="w-full flex items-center justify-between gap-2">
          {/* Left: Mini Emblem + Level + Inline Progress */}
          <div className="pointer-events-auto flex items-center gap-2 sm:gap-2.5 bg-[#09111E]/75 backdrop-blur-md border border-sky-400/45 rounded-xl px-2.5 sm:px-3 py-1.5 min-w-0 shadow-[0_4px_16px_rgba(0,0,0,0.35)]">
            <svg viewBox="0 0 32 32" className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" aria-hidden="true">
              <path
                d="M4 24 L12 10 L20 22 L28 8"
                fill="none"
                stroke="#38BDF8"
                strokeWidth="3.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="28" cy="8" r="3" fill="#F59E0B" />
            </svg>

            <div className="flex items-baseline gap-1 min-w-0">
              <span className="font-display font-extrabold text-xs sm:text-sm text-white font-mono-tabular whitespace-nowrap">
                LV {level.levelNumber.toLocaleString()}
              </span>
              <span className="hidden md:inline text-[10px] font-semibold text-sky-300/75 whitespace-nowrap">
                / 10k
              </span>
              {mode === 'GAUNTLET' && (
                <span className="text-[10px] font-bold text-rose-400 font-mono-tabular whitespace-nowrap">
                  · R{gauntletRound}/10
                </span>
              )}
              {mode === 'DAILY' && (
                <span className="text-[10px] font-bold text-amber-300 whitespace-nowrap">· DAILY</span>
              )}
              {proMode && (
                <span className="text-[10px] font-bold text-sky-300 whitespace-nowrap">· PRO</span>
              )}
            </div>

            {/* Inline Progress Bar */}
            <div className="hidden xs:flex sm:flex items-center gap-1.5 pl-1 border-l border-slate-700/80">
              <div className="w-12 sm:w-20 h-1.5 rounded-full bg-slate-900 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-300"
                  style={{ width: `${Math.min(100, hud.progressPct)}%` }}
                />
              </div>
              <span className="font-mono-tabular text-[11px] font-bold text-sky-200 whitespace-nowrap">
                {hud.progressPct.toFixed(0)}%
              </span>
            </div>
          </div>

          {/* Center: Timer + Score + Shields / Rival */}
          <div className="pointer-events-auto flex items-center gap-2 sm:gap-3.5 bg-[#09111E]/75 backdrop-blur-md border border-slate-700/75 rounded-xl px-2.5 sm:px-3.5 py-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.35)]">
            <span className="font-mono-tabular text-xs sm:text-sm font-extrabold text-white whitespace-nowrap">
              {formatChronometer(hud.elapsedMs)}
            </span>

            <span aria-hidden="true" className="h-3.5 w-[1px] bg-slate-700" />

            {mode === 'MULTIPLAYER' && leadRival ? (
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-bold whitespace-nowrap">
                <span className="text-rose-300 max-w-[72px] truncate">{leadRival.name}</span>
                <span className="font-mono-tabular text-white">{leadRival.progressPct.toFixed(0)}%</span>
              </div>
            ) : (
              <>
                <span className="font-mono-tabular text-xs sm:text-sm font-bold text-amber-300 whitespace-nowrap">
                  {hud.score.toLocaleString()}
                </span>
                <span className="flex items-center gap-1 font-mono-tabular text-[11px] sm:text-xs font-bold text-emerald-300 whitespace-nowrap">
                  <Shield className="w-3.5 h-3.5" />
                  {hud.shields}/{hud.maxShields}
                </span>
              </>
            )}
          </div>

          {/* Right: Compact Utility Buttons */}
          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onHint}
              title="Hint (H)"
              aria-label="Hint"
              className="h-8 sm:h-9 px-2 sm:px-2.5 flex items-center justify-center gap-1 rounded-xl bg-[#09111E]/75 backdrop-blur-md border border-emerald-400/45 text-emerald-300 hover:border-emerald-300 cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span className="hidden md:inline text-[11px] font-bold">Hint</span>
            </button>
            <button
              type="button"
              onClick={onReset}
              title="Reset (R)"
              aria-label="Reset run"
              className="h-8 sm:h-9 px-2 sm:px-2.5 flex items-center justify-center gap-1 rounded-xl bg-[#09111E]/75 backdrop-blur-md border border-slate-600/75 text-slate-200 hover:border-sky-400/70 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span className="hidden md:inline text-[11px] font-bold">Reset</span>
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? 'Unmute' : 'Mute'}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="h-8 sm:h-9 w-8 sm:w-9 flex items-center justify-center rounded-xl bg-[#09111E]/75 backdrop-blur-md border border-slate-600/75 text-slate-200 hover:border-sky-400/70 hover:text-white cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              title="Pause (Esc)"
              aria-label="Pause game"
              className="h-8 sm:h-9 px-2 sm:px-2.5 flex items-center justify-center gap-1 rounded-xl bg-[#09111E]/75 backdrop-blur-md border border-slate-600/75 text-slate-200 hover:border-sky-400/70 hover:text-white cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span className="hidden lg:inline text-[11px] font-bold">Pause</span>
            </button>
          </div>
        </div>

        {/* Transient Event Banner */}
        {hud.bannerText && (
          <div className="px-3 py-0.5 rounded-lg bg-[#09111E]/85 border border-amber-400/65 text-amber-300 text-[10px] sm:text-xs font-extrabold tracking-widest uppercase shadow-[0_0_12px_rgba(245,158,11,0.22)] text-center max-w-[90vw]">
            {hud.bannerText}
          </div>
        )}
      </div>

      {/* BOTTOM SLIM CONTROL BAR */}
      <div className="w-full max-w-4xl mx-auto flex items-center justify-between gap-2">
        {/* Left: Lane / Gems / Combo compact pill */}
        <div className="pointer-events-auto hidden sm:flex items-center gap-2 bg-[#09111E]/70 backdrop-blur-md border border-slate-700/70 rounded-xl px-2.5 h-10 text-[11px] font-mono-tabular text-sky-200 whitespace-nowrap">
          <span>L{hud.currentLane + 1}</span>
          <span className="text-slate-600">·</span>
          <span className="inline-flex items-center gap-1">
            <Diamond className="w-3 h-3 text-sky-300" />
            {hud.gemsCollected}
          </span>
          <span className="text-slate-600">·</span>
          <span className="text-amber-300 font-bold">{hud.combo}x</span>
        </div>

        {/* Center: 3 Compact Translucent Action Controls */}
        <div className="pointer-events-auto flex-1 sm:flex-initial grid grid-cols-3 gap-1.5 sm:gap-2.5 max-w-md mx-auto">
          <button
            type="button"
            onClick={onTurn}
            className="h-10 sm:h-11 px-3 sm:px-5 rounded-xl bg-[#0D1E33]/75 hover:bg-[#132B47]/85 active:scale-[0.97] backdrop-blur-md border border-sky-400/65 text-white flex items-center justify-center gap-1.5 transition-transform cursor-pointer shadow-[0_0_12px_rgba(56,189,248,0.18)]"
          >
            <Crosshair className="w-4 h-4 text-sky-300 shrink-0" />
            <span className="text-[11px] sm:text-xs font-extrabold tracking-wider whitespace-nowrap">TURN</span>
          </button>

          <button
            type="button"
            onClick={onLaneSwitch}
            className="h-10 sm:h-11 px-3 sm:px-5 rounded-xl bg-[#0E1828]/75 hover:bg-[#17253C]/85 active:scale-[0.97] backdrop-blur-md border border-slate-500/70 text-slate-100 flex items-center justify-center gap-1.5 transition-transform cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4 text-sky-200 shrink-0" />
            <span className="text-[11px] sm:text-xs font-extrabold tracking-wider whitespace-nowrap">LANE</span>
          </button>

          <button
            type="button"
            onClick={onBoost}
            disabled={!boostReady}
            className={`h-10 sm:h-11 px-3 sm:px-5 rounded-xl border backdrop-blur-md flex items-center justify-center gap-1.5 transition-transform ${
              boostReady
                ? 'bg-[#291D0B]/80 hover:bg-[#3A280E]/90 active:scale-[0.97] border-amber-400/80 text-amber-200 cursor-pointer shadow-[0_0_14px_rgba(245,158,11,0.24)]'
                : 'bg-[#09111E]/65 border-slate-700/65 text-slate-400 cursor-not-allowed'
            }`}
          >
            <ChevronsRight className={`w-4 h-4 shrink-0 ${boostReady ? 'text-amber-300' : 'text-slate-500'}`} />
            <span className="text-[11px] sm:text-xs font-extrabold font-mono-tabular tracking-wider whitespace-nowrap">
              {hud.isBoosting ? 'ACTIVE' : boostReady ? 'BOOST' : `${hud.boostCharge}%`}
            </span>
          </button>
        </div>

        {/* Right: Compact Rank / Streak / Multiplayer Lobby Chip */}
        <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
          {(worldRank || streak > 0) && (
            <div className="hidden md:flex items-center gap-2 bg-[#09111E]/70 backdrop-blur-md border border-slate-700/70 rounded-xl px-2.5 h-10 text-[11px] font-mono-tabular whitespace-nowrap">
              {worldRank && <span className="text-amber-300 font-bold">#{worldRank}</span>}
              {streak > 0 && (
                <span className="inline-flex items-center gap-1 text-slate-100 font-bold">
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  {streak}
                </span>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={onOpenMultiplayer}
            title="Multiplayer Lobby"
            className="h-10 px-2.5 rounded-xl bg-[#09111E]/75 backdrop-blur-md border border-sky-500/45 hover:border-sky-400 text-sky-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap text-[11px] font-bold"
          >
            <Users className="w-3.5 h-3.5 text-sky-300" />
            <span className="font-mono-tabular">{filledLobbySlots}/6</span>
          </button>
        </div>
      </div>
    </div>
  );
};
