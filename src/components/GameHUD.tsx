import React from 'react';
import {
  ArrowLeftRight,
  ChevronsRight,
  Crosshair,
  Flame,
  Lightbulb,
  Pause,
  RotateCcw,
  Shield,
  User,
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

const LOBBY_NODE_COLORS = [
  'border-sky-400 text-sky-300 bg-sky-500/20',
  'border-rose-400 text-rose-300 bg-rose-500/20',
  'border-purple-400 text-purple-300 bg-purple-500/20',
  'border-amber-400 text-amber-300 bg-amber-500/20',
  'border-emerald-400 text-emerald-300 bg-emerald-500/20',
  'border-slate-600 text-slate-400 bg-slate-800/60',
];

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
    <div className="pointer-events-none fixed inset-0 flex flex-col justify-between z-20 px-2.5 sm:px-4 pt-[max(0.45rem,env(safe-area-inset-top))] pb-[max(0.45rem,env(safe-area-inset-bottom))] max-w-5xl mx-auto">
      {/* TOP CYBER-CIRCUIT HUD CLUSTER */}
      <div className="pointer-events-auto flex flex-col gap-1.5 sm:gap-2">
        {/* Row 1: Chamfered Level Frame + Golden Max Complexity Plaque + Mute */}
        <div className="flex items-stretch justify-between gap-2">
          {/* Left Cyber-Cyan Level Plaque */}
          <div className="relative flex-1 min-w-0 bg-[#0A1322]/92 border border-sky-400/75 rounded-xl px-3 sm:px-4 py-1.5 sm:py-2 shadow-[0_0_20px_rgba(56,189,248,0.18)] flex items-center justify-between gap-2 overflow-hidden">
            {/* Subtle corner diagonal brackets */}
            <span aria-hidden="true" className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-sky-300 rounded-tl-xl" />
            <span aria-hidden="true" className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-sky-300 rounded-br-xl" />

            <div className="flex items-baseline gap-1.5 sm:gap-2 min-w-0 flex-wrap">
              <span className="font-display font-extrabold text-sm sm:text-xl tracking-tight text-white font-mono-tabular whitespace-nowrap drop-shadow-[0_0_8px_rgba(56,189,248,0.45)]">
                <span className="sm:hidden">LV {level.levelNumber.toLocaleString()}</span>
                <span className="hidden sm:inline">LEVEL {level.levelNumber.toLocaleString()}</span>{' '}
                <span className="text-sky-300/80 font-semibold text-xs sm:text-base">/ 10,000</span>
              </span>
              {mode === 'GAUNTLET' && (
                <span className="text-[10px] sm:text-xs font-bold text-rose-400 whitespace-nowrap font-mono-tabular">
                  · R{gauntletRound}/10
                </span>
              )}
              {mode === 'DAILY' && (
                <span className="text-[10px] sm:text-xs font-bold text-amber-300 whitespace-nowrap">
                  · DAILY
                </span>
              )}
              {proMode && (
                <span className="text-[10px] sm:text-xs font-bold text-sky-300 whitespace-nowrap">
                  · PRO
                </span>
              )}
            </div>

            <span className="hidden md:inline-block font-mono-tabular text-[11px] text-sky-300/80 uppercase tracking-widest whitespace-nowrap">
              {level.nodeCount} NODES
            </span>
          </div>

          {/* Right Golden Circuit Complexity Badge + Audio Toggle */}
          <div className="flex items-stretch gap-1.5 shrink-0">
            <div
              className={`relative px-2.5 sm:px-3.5 py-1 rounded-xl border flex flex-col items-center justify-center overflow-hidden ${
                level.isMaxComplexity
                  ? 'bg-[#1D160B]/92 border-amber-400/85 text-amber-300 shadow-[0_0_18px_rgba(245,158,11,0.22)]'
                  : 'bg-[#0D1829]/92 border-sky-400/60 text-sky-300 shadow-[0_0_14px_rgba(56,189,248,0.16)]'
              }`}
            >
              {/* Decorative circuit traces */}
              <svg
                aria-hidden="true"
                viewBox="0 0 100 40"
                className="absolute inset-0 w-full h-full opacity-25 pointer-events-none"
                preserveAspectRatio="none"
              >
                <path d="M0 10 H16 L22 16 M0 30 H14 L20 24 M100 10 H84 L78 16 M100 30 H86 L80 24" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
              <span className="relative z-10 font-display font-extrabold text-[11px] sm:text-sm leading-none tracking-wide uppercase whitespace-nowrap">
                {level.isMaxComplexity ? 'MAX' : `TIER ${level.tier.id}`}
              </span>
              <span className="relative z-10 text-[9px] sm:text-[10px] font-bold tracking-widest uppercase opacity-90 whitespace-nowrap max-w-[92px] sm:max-w-none truncate">
                {level.isMaxComplexity ? 'COMPLEXITY' : level.tier.name}
              </span>
            </div>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="px-2.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[#0D1626]/92 border border-slate-600/80 text-slate-200 hover:border-sky-400/70 hover:text-white cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Row 2: Segmented Calibration Spectrum Bar */}
        <div className="bg-[#0A1220]/90 border border-slate-700/80 rounded-xl px-3 py-1.5 shadow-md">
          <div className="flex items-center justify-center gap-2 mb-1">
            <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-sky-400/70 to-sky-300" />
            <span className="w-1.5 h-1.5 rounded-full bg-sky-300 shadow-[0_0_6px_#38BDF8]" />
            <span className="font-mono-tabular text-[10px] sm:text-xs font-extrabold tracking-widest text-slate-100 uppercase whitespace-nowrap">
              {level.difficultyPercent}%{' '}
              {level.difficultyPercent >= 90 ? 'MAXIMUM DIFFICULTY' : 'CIRCUIT COMPLEXITY'}
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shadow-[0_0_6px_#F43F5E]" />
            <span className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-rose-400/70 to-rose-400" />
          </div>

          <div className="relative h-3 sm:h-3.5 rounded-md bg-[#060B13] border border-slate-600/80 p-[2px] overflow-hidden">
            <div
              className="h-full rounded-[3px] relative transition-transform duration-300"
              style={{
                width: `${level.difficultyPercent}%`,
                background:
                  'linear-gradient(90deg, #38BDF8 0%, #2DD4BF 28%, #A3E635 50%, #F59E0B 75%, #F43F5E 100%)',
                boxShadow: '0 0 12px rgba(244,63,94,0.4)',
              }}
            />
            {/* Crisp calibration tick dividers */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none opacity-45"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(90deg, transparent, transparent calc(5% - 1px), rgba(6,11,19,0.9) calc(5% - 1px), rgba(6,11,19,0.9) 5%)',
              }}
            />
          </div>
        </div>

        {/* Row 3: PLAYER 1 | Circular Neon Chronometer | RIVAL / SOLO CORE */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-3">
          {/* Left: PLAYER 1 Pod */}
          <div className="relative bg-[#0B1424]/92 border border-sky-400/65 rounded-xl px-2 sm:px-3 py-1.5 flex items-center gap-2 min-w-0 shadow-[0_0_16px_rgba(56,189,248,0.14)]">
            <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-full border-2 border-sky-400 bg-sky-500/15 flex items-center justify-center shrink-0 shadow-[0_0_10px_rgba(56,189,248,0.35)]">
              <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1 text-[10px] sm:text-xs font-bold">
                <span className="text-sky-300 tracking-wide truncate">
                  <span className="sm:hidden">P1</span>
                  <span className="hidden sm:inline">PLAYER 1</span>
                </span>
                <span className="font-mono-tabular text-slate-100">{hud.progressPct.toFixed(1)}%</span>
              </div>
              <div className="mt-1 h-1.5 sm:h-2 rounded-full bg-slate-900 border border-slate-700/70 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300 shadow-[0_0_8px_#38BDF8]"
                  style={{ width: `${Math.min(100, hud.progressPct)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Center: VS + Double-Ring Circular Chronometer */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <span className="hidden sm:inline font-display font-black text-xs tracking-wider text-sky-300/90">
              VS
            </span>
            <div className="relative w-[68px] h-[44px] sm:w-[92px] sm:h-[54px] rounded-full bg-[#09111E]/95 border-2 border-sky-400/70 shadow-[0_0_16px_rgba(56,189,248,0.28)] flex flex-col items-center justify-center">
              <span aria-hidden="true" className="absolute inset-[3px] rounded-full border border-rose-400/50 pointer-events-none" />
              <span className="font-mono-tabular text-[11px] sm:text-sm font-extrabold text-white tracking-tight">
                {formatChronometer(hud.elapsedMs)}
              </span>
            </div>
            <span className="hidden sm:inline font-display font-black text-xs tracking-wider text-rose-400/90">
              VS
            </span>
          </div>

          {/* Right: RIVAL (Multiplayer) or SHIELDS & SCORE (Solo) */}
          {mode === 'MULTIPLAYER' && leadRival ? (
            <div className="relative bg-[#19101C]/92 border border-rose-400/65 rounded-xl px-2 sm:px-3 py-1.5 flex items-center gap-2 min-w-0 shadow-[0_0_16px_rgba(244,63,94,0.14)]">
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1 text-[10px] sm:text-xs font-bold">
                  <span className="font-mono-tabular text-slate-100">{leadRival.progressPct.toFixed(1)}%</span>
                  <span className="text-rose-300 tracking-wide truncate">{leadRival.name.toUpperCase()}</span>
                </div>
                <div className="mt-1 h-1.5 sm:h-2 rounded-full bg-slate-900 border border-slate-700/70 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-rose-500 to-amber-400 ml-auto shadow-[0_0_8px_#F43F5E]"
                    style={{ width: `${Math.min(100, leadRival.progressPct)}%` }}
                  />
                </div>
              </div>
              <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-full border-2 border-rose-400 bg-rose-500/15 flex items-center justify-center shrink-0 shadow-[0_0_10px_rgba(244,63,94,0.35)]">
                <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-300" />
              </div>
            </div>
          ) : (
            <div className="relative bg-[#16121E]/92 border border-amber-400/60 rounded-xl px-2 sm:px-3 py-1.5 flex items-center justify-end gap-2 min-w-0 shadow-[0_0_16px_rgba(245,158,11,0.14)]">
              <div className="flex-1 min-w-0 text-right">
                <div className="text-[10px] sm:text-[11px] font-bold text-amber-300/90 uppercase tracking-wider truncate">
                  SCORE
                </div>
                <div className="font-mono-tabular text-xs sm:text-sm font-extrabold text-white truncate">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="px-2 py-1 rounded-lg border border-emerald-400/60 bg-emerald-500/15 flex items-center gap-1 text-emerald-300 font-mono-tabular text-[11px] sm:text-xs font-bold shrink-0">
                <Shield className="w-3.5 h-3.5" />
                <span>
                  {hud.shields}/{hud.maxShields}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Transient Event Banner */}
        {hud.bannerText && (
          <div className="self-center px-3.5 py-1 rounded-lg bg-[#0D1626]/95 border border-amber-400/75 text-amber-300 text-[11px] sm:text-xs font-extrabold tracking-widest uppercase shadow-[0_0_14px_rgba(245,158,11,0.28)] text-center max-w-[92vw]">
            {hud.bannerText}
          </div>
        )}
      </div>

      {/* BOTTOM CYBER ACTION DECK + STATUS FOOTER */}
      <div className="pointer-events-auto flex flex-col gap-1.5 sm:gap-2">
        {/* Quick Utility Row */}
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onHint}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[36px] rounded-lg bg-[#0B1424]/92 border border-emerald-400/50 text-xs font-bold text-emerald-300 hover:border-emerald-300 cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>Hint</span>
            </button>
            <button
              type="button"
              onClick={onReset}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[36px] rounded-lg bg-[#0B1424]/92 border border-slate-600/80 text-xs font-bold text-slate-200 hover:border-sky-400/60 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
          <div className="px-2.5 py-1 rounded-lg bg-[#0B1424]/90 border border-slate-700/80 text-[11px] sm:text-xs font-mono-tabular text-sky-200 whitespace-nowrap">
            L{hud.currentLane + 1} · {hud.gemsCollected} Gems · {hud.combo}x
          </div>
        </div>

        {/* 3 Tactile Cyber-Circuit Action Pads (>= 56px touch targets) */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {/* TAP TO TURN */}
          <button
            type="button"
            onClick={onTurn}
            className="relative min-h-[58px] sm:min-h-[68px] px-1.5 rounded-xl bg-gradient-to-b from-[#102238]/95 to-[#091220]/95 hover:from-[#152D49] active:scale-[0.98] border border-sky-400/75 shadow-[0_0_16px_rgba(56,189,248,0.2)] flex flex-col items-center justify-center gap-1 transition-transform cursor-pointer overflow-hidden"
          >
            <span aria-hidden="true" className="absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-sky-300 rounded-tl-xl" />
            <span aria-hidden="true" className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-sky-300 rounded-br-xl" />
            <Crosshair className="w-5 h-5 sm:w-6 sm:h-6 text-sky-300 drop-shadow-[0_0_6px_rgba(56,189,248,0.6)]" />
            <span className="text-[10px] sm:text-xs font-extrabold tracking-wider text-white whitespace-nowrap">
              TAP TO TURN
            </span>
          </button>

          {/* LANE SWITCH */}
          <button
            type="button"
            onClick={onLaneSwitch}
            className="relative min-h-[58px] sm:min-h-[68px] px-1.5 rounded-xl bg-gradient-to-b from-[#131F32]/95 to-[#0A111D]/95 hover:from-[#1A2B45] active:scale-[0.98] border border-slate-400/60 shadow-[0_0_12px_rgba(148,163,184,0.14)] flex flex-col items-center justify-center gap-1 transition-transform cursor-pointer overflow-hidden"
          >
            <span aria-hidden="true" className="absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-slate-300 rounded-tl-xl" />
            <span aria-hidden="true" className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-slate-300 rounded-br-xl" />
            <ArrowLeftRight className="w-5 h-5 sm:w-6 sm:h-6 text-sky-200" />
            <span className="text-[10px] sm:text-xs font-extrabold tracking-wider text-slate-100 whitespace-nowrap">
              LANE SWITCH
            </span>
          </button>

          {/* BOOST */}
          <button
            type="button"
            onClick={onBoost}
            disabled={!boostReady}
            className={`relative min-h-[58px] sm:min-h-[68px] px-1.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-transform overflow-hidden ${
              boostReady
                ? 'bg-gradient-to-b from-[#291E0B]/95 to-[#120D06]/95 hover:from-[#3A2B10] active:scale-[0.98] border-amber-400/85 text-amber-200 shadow-[0_0_18px_rgba(245,158,11,0.28)] cursor-pointer'
                : 'bg-[#0B111C]/92 border-slate-700/80 text-slate-500 cursor-not-allowed'
            }`}
          >
            <span
              className={`absolute top-1 right-1 px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-mono-tabular font-extrabold uppercase ${
                boostReady
                  ? 'bg-sky-400 text-slate-950 shadow-[0_0_8px_#38BDF8]'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {hud.isBoosting ? 'ACTIVE' : boostReady ? 'READY' : `${hud.boostCharge}%`}
            </span>
            <ChevronsRight
              className={`w-6 h-6 sm:w-7 sm:h-7 ${
                boostReady ? 'text-sky-300 drop-shadow-[0_0_8px_rgba(56,189,248,0.75)]' : 'text-slate-600'
              }`}
            />
            <span className="text-[10px] sm:text-xs font-extrabold tracking-wider whitespace-nowrap">
              BOOST
            </span>
          </button>
        </div>

        {/* Bottom Telemetry / Connected Lobby Avatars / Pause Bar */}
        <div className="flex items-center justify-between gap-2 bg-[#09111E]/95 border border-slate-700/80 rounded-xl px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs shadow-lg">
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
            <div className="whitespace-nowrap">
              <span className="text-slate-400 font-semibold">RANK </span>
              <span className="font-mono-tabular font-extrabold text-amber-300">
                {worldRank ? `#${worldRank}` : '--'}
              </span>
            </div>
            <div className="flex items-center gap-1 whitespace-nowrap">
              <Flame className="w-3.5 h-3.5 text-amber-400 fill-amber-400/30" />
              <span className="text-slate-400 font-semibold hidden sm:inline">STREAK </span>
              <span className="font-mono-tabular font-extrabold text-slate-100">{streak}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Connected 6-Slot Multiplayer Avatar Strip */}
            <button
              type="button"
              onClick={onOpenMultiplayer}
              className="flex items-center gap-1.5 px-2 sm:px-2.5 min-h-[34px] rounded-lg bg-[#0F1B2D] border border-sky-500/40 hover:border-sky-400 cursor-pointer whitespace-nowrap"
            >
              <span className="hidden md:inline text-[10px] font-bold tracking-wider text-slate-300 uppercase">
                LOBBY ({filledLobbySlots}/6)
              </span>
              <div className="flex items-center">
                {LOBBY_NODE_COLORS.map((cls, idx) => {
                  const active = idx < filledLobbySlots;
                  return (
                    <React.Fragment key={idx}>
                      {idx > 0 && (
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-[1px] ${active ? 'bg-sky-400/70' : 'bg-slate-700'}`}
                        />
                      )}
                      <span
                        className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full border flex items-center justify-center text-[9px] font-bold ${
                          active ? cls : 'border-slate-700 bg-slate-900 text-slate-500'
                        }`}
                      >
                        {active ? <User className="w-2.5 h-2.5" /> : '+'}
                      </span>
                    </React.Fragment>
                  );
                })}
              </div>
            </button>

            <button
              type="button"
              onClick={onPause}
              aria-label="Pause game"
              className="flex items-center gap-1 px-2 sm:px-2.5 min-h-[34px] rounded-lg bg-[#0F1B2D] border border-slate-600/80 text-slate-200 hover:border-sky-400/70 hover:text-white cursor-pointer whitespace-nowrap"
            >
              <Pause className="w-3.5 h-3.5" />
              <span className="hidden sm:inline text-[11px] font-semibold">Tap to Pause</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
