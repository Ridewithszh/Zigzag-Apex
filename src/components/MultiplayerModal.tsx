import React, { useState } from 'react';
import { Check, Copy, Play, Users, X, Zap } from 'lucide-react';
import type { MultiplayerRoomState } from '../game/types.ts';
import { MAX_LEVEL } from '../game/levelGenerator.ts';

interface MultiplayerModalProps {
  room: MultiplayerRoomState | null;
  playerId: string | null;
  error: string | null;
  defaultName: string;
  onQuickMatch: (name: string, levelNumber: number) => void;
  onCreateRoom: (name: string, levelNumber: number) => void;
  onJoinRoom: (name: string, roomId: string) => void;
  onSetLevel: (levelNumber: number) => void;
  onSetReady: (ready: boolean) => void;
  onLeave: () => void;
  onClose: () => void;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  room,
  playerId,
  error,
  defaultName,
  onQuickMatch,
  onCreateRoom,
  onJoinRoom,
  onSetLevel,
  onSetReady,
  onLeave,
  onClose,
}) => {
  const [pilotName, setPilotName] = useState(defaultName);
  const [joinCode, setJoinCode] = useState('');
  const [selectedLevel, setSelectedLevel] = useState(250);
  const [copied, setCopied] = useState(false);

  const me = room?.players.find((p) => p.id === playerId) ?? null;

  const copyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.roomId).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-[#111927] border border-slate-700 rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="font-display font-bold text-lg text-slate-50">
                Live Multiplayer Arena
              </h2>
              <p className="text-xs text-slate-400">
                Real-time &amp; Instant Arena racing · Up to 6 players per lobby
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close multiplayer lobby"
            className="p-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
              {error}
            </div>
          )}

          {!room ? (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Pilot Callsign
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={pilotName}
                  onChange={(e) => setPilotName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-sky-400"
                  placeholder="Enter pilot name"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Match Level (1 – 10,000)
                </label>
                <div className="flex flex-wrap gap-2">
                  {[1, 120, 1000, 10000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setSelectedLevel(preset)}
                      className={`px-3 py-2 min-h-[40px] rounded-lg border text-xs font-mono-tabular font-semibold cursor-pointer ${
                        selectedLevel === preset
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      Lv {preset.toLocaleString()}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={MAX_LEVEL}
                    value={selectedLevel}
                    onChange={(e) => setSelectedLevel(Math.max(1, Math.min(MAX_LEVEL, Number(e.target.value) || 1)))}
                    className="w-24 min-h-[40px] px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono-tabular text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onQuickMatch(pilotName || 'Apex Pilot', selectedLevel)}
                  className="py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Zap className="w-4 h-4" />
                  <span>Quick Match</span>
                </button>
                <button
                  type="button"
                  onClick={() => onCreateRoom(pilotName || 'Apex Pilot', selectedLevel)}
                  className="py-3 px-4 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>Create Room</span>
                </button>
              </div>

              <div className="pt-2 border-t border-slate-800 flex gap-2">
                <input
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="ROOM CODE"
                  className="flex-1 px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm font-mono-tabular uppercase text-slate-100 focus:outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  disabled={joinCode.trim().length < 4}
                  onClick={() => onJoinRoom(pilotName || 'Apex Pilot', joinCode.trim())}
                  className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 font-semibold text-sm cursor-pointer"
                >
                  Join Code
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {/* Active Room Info */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/90 border border-slate-800 rounded-xl p-3.5">
                <div>
                  <div className="text-xs text-slate-400">
                    {room.isPublic ? 'Public Matchmaking Room' : 'Private Room Code'}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono-tabular text-xl font-bold text-amber-300 tracking-wider">
                      {room.roomId}
                    </span>
                    <button
                      type="button"
                      onClick={copyCode}
                      className="p-1.5 rounded-md bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs text-slate-400">Track Level</div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="font-mono-tabular font-bold text-sky-300">
                      Lv {room.levelNumber.toLocaleString()}
                    </span>
                    {room.status === 'WAITING' && (
                      <button
                        type="button"
                        onClick={() => onSetLevel(room.levelNumber === 10000 ? 250 : 10000)}
                        className="text-[11px] px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                      >
                        {room.levelNumber === 10000 ? 'Lv 250' : 'Max 10k'}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Players List (up to 6/6) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Connected Pilots ({room.players.length}/6)</span>
                  <span>
                    {room.status === 'COUNTDOWN'
                      ? `Launching in ${room.countdownSec}...`
                      : room.players.length < 2
                        ? 'Waiting for at least 1 rival...'
                        : 'Ready to launch when all pilots ready'}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {room.players.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-800"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-100">
                          {p.name} {p.id === playerId ? '(You)' : ''}
                        </span>
                      </div>
                      <span
                        className={`text-xs font-bold ${
                          p.ready ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {p.ready ? 'READY' : 'WAITING'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Lobby Actions */}
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onLeave}
                  className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold cursor-pointer"
                >
                  Leave Room
                </button>
                <button
                  type="button"
                  onClick={() => onSetReady(!me?.ready)}
                  className={`flex-1 py-3 rounded-xl font-bold text-sm cursor-pointer transition-colors ${
                    me?.ready
                      ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-300'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  }`}
                >
                  {room.status === 'COUNTDOWN'
                    ? `Starting in ${room.countdownSec}...`
                    : me?.ready
                      ? 'Ready (Click to Cancel)'
                      : 'Ready Up'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
