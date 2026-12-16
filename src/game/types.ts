export type Heading = 'NE' | 'SE' | 'SW' | 'NW';

export type NodeKind =
  | 'START'
  | 'END'
  | 'STRAIGHT'
  | 'TURN'
  | 'PORTAL_IN'
  | 'PORTAL_OUT';

export interface LaneFeature {
  type: 'NONE' | 'LASER' | 'SWITCH' | 'GEM' | 'PULSE_BARRIER' | 'BOOST_PAD';
  gateId?: number;
}

export interface CircuitNode {
  index: number;
  gx: number;
  gy: number;
  island: number;
  kind: NodeKind;
  headingIn: Heading;
  headingOut: Heading;
  dualLane: boolean;
  /** Features on lane 0 (inner) and lane 1 (outer) */
  lanes: [LaneFeature, LaneFeature];
  /** Portal pair ID when kind is PORTAL_IN or PORTAL_OUT */
  portalId?: number;
  /** Target node index for portals */
  portalTargetIndex?: number;
  /** Whether passing this node grants a checkpoint */
  isCheckpoint: boolean;
  /** Whether this node requires a turn input */
  requiresTurn: boolean;
  /** Expected turn direction relative to headingIn ('LEFT' | 'RIGHT') */
  turnSide?: 'LEFT' | 'RIGHT';
}

export interface ComplexityTier {
  id: number;
  name: string;
  minLevel: number;
  maxLevel: number;
  mechanicsSummary: string;
}

export interface ZigzagLevel {
  levelNumber: number;
  seed: string;
  tier: ComplexityTier;
  difficultyPercent: number;
  isMaxComplexity: boolean;
  speedBase: number;
  nodeCount: number;
  nodes: CircuitNode[];
  gemCount: number;
  switchCount: number;
  portalCount: number;
  barrierCount: number;
}

export type GameMode = 'CAMPAIGN' | 'GAUNTLET' | 'DAILY' | 'MULTIPLAYER';

export type AppScreen = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'VICTORY' | 'GAME_OVER';

export interface PlayerCareerLocal {
  highestLevel: number;
  totalSolved: number;
  totalStars: number;
  totalMoves: number;
  rating: number;
  dailyStreak: number;
  bestScore: number;
  dailyCompletedDates: string[];
  recentClears: string[];
  practiceUnlockedAll: boolean;
}

export interface LeaderboardPlayer {
  uid: string;
  displayName: string;
  photoURL?: string;
  highestLevel: number;
  totalSolved: number;
  rating: number;
  dailyStreak: number;
  bestScore: number;
}

export interface DailyLeaderboardEntry {
  uid: string;
  displayName: string;
  dateId: string;
  timeMs: number;
  moves: number;
  score: number;
}

export interface MultiplayerPlayerState {
  id: string;
  name: string;
  ready: boolean;
  progressPct: number;
  finished: boolean;
  finishTimeMs: number | null;
  mistakes: number;
}

export interface MultiplayerRoomState {
  roomId: string;
  isPublic: boolean;
  status: 'WAITING' | 'COUNTDOWN' | 'RACING' | 'FINISHED';
  levelNumber: number;
  seed: string;
  countdownSec: number;
  winnerId: string | null;
  players: MultiplayerPlayerState[];
}
