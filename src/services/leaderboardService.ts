import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase.ts';
import {
  DailyLeaderboardEntry,
  LeaderboardPlayer,
  PlayerCareerLocal,
} from '../game/types.ts';
import { crazyGames } from './crazyGames.ts';

const CAREER_STORAGE_KEY = 'zigzag_apex_career_v1';

export const DEFAULT_CAREER: PlayerCareerLocal = {
  highestLevel: 1,
  totalSolved: 0,
  totalStars: 0,
  totalMoves: 0,
  rating: 1000,
  dailyStreak: 0,
  bestScore: 0,
  dailyCompletedDates: [],
  recentClears: [],
  practiceUnlockedAll: false,
};

function sanitizeDisplayName(raw: string | null | undefined): string {
  const trimmed = (raw || 'Apex Pilot').trim().slice(0, 40);
  return trimmed.length > 0 ? trimmed : 'Apex Pilot';
}

function clampInt(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function loadLocalCareer(): PlayerCareerLocal {
  try {
    const raw = crazyGames.loadItem(CAREER_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CAREER };
    const parsed = JSON.parse(raw) as Partial<PlayerCareerLocal>;
    return {
      highestLevel: clampInt(parsed.highestLevel ?? 1, 1, 10000),
      totalSolved: clampInt(parsed.totalSolved ?? 0, 0, 100000),
      totalStars: clampInt(parsed.totalStars ?? 0, 0, 50000),
      totalMoves: clampInt(parsed.totalMoves ?? 0, 0, 10000000),
      rating: clampInt(parsed.rating ?? 1000, 0, 10000),
      dailyStreak: clampInt(parsed.dailyStreak ?? 0, 0, 5000),
      bestScore: clampInt(parsed.bestScore ?? 0, 0, 10000000),
      dailyCompletedDates: Array.isArray(parsed.dailyCompletedDates)
        ? parsed.dailyCompletedDates.filter((d) => /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(d)).slice(-366)
        : [],
      recentClears: Array.isArray(parsed.recentClears)
        ? parsed.recentClears.map((s) => String(s).slice(0, 64)).slice(-25)
        : [],
      practiceUnlockedAll: Boolean(parsed.practiceUnlockedAll),
    };
  } catch {
    return { ...DEFAULT_CAREER };
  }
}

export function saveLocalCareer(career: PlayerCareerLocal): void {
  crazyGames.saveItem(CAREER_STORAGE_KEY, JSON.stringify(career));
}

export async function syncCloudCareer(local: PlayerCareerLocal): Promise<PlayerCareerLocal> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return local;

  const uid = user.uid;
  const profilePath = `players/${uid}`;
  const careerPath = `players/${uid}/progress/career`;

  let merged = { ...local };

  try {
    const [profileSnap, careerSnap] = await Promise.all([
      getDoc(doc(db, 'players', uid)),
      getDoc(doc(db, 'players', uid, 'progress', 'career')),
    ]);

    const existingProfile = profileSnap.exists() ? profileSnap.data() : null;
    const existingCareer = careerSnap.exists() ? careerSnap.data() : null;

    if (existingProfile || existingCareer) {
      const mergedDates = Array.from(
        new Set([
          ...(local.dailyCompletedDates || []),
          ...((existingCareer?.dailyCompletedDates as string[] | undefined) || []),
        ]),
      ).slice(-366);
      const mergedClears = Array.from(
        new Set([
          ...(local.recentClears || []),
          ...((existingCareer?.recentClears as string[] | undefined) || []),
        ]),
      ).slice(-25);

      merged = {
        ...local,
        highestLevel: Math.max(local.highestLevel, Number(existingProfile?.highestLevel ?? 1)),
        totalSolved: Math.max(local.totalSolved, Number(existingProfile?.totalSolved ?? 0)),
        rating: Math.max(local.rating, Number(existingProfile?.rating ?? 1000)),
        dailyStreak: Math.max(local.dailyStreak, Number(existingProfile?.dailyStreak ?? 0)),
        bestScore: Math.max(local.bestScore, Number(existingProfile?.bestScore ?? 0)),
        totalStars: Math.max(local.totalStars, Number(existingCareer?.totalStars ?? 0)),
        totalMoves: Math.max(local.totalMoves, Number(existingCareer?.totalMoves ?? 0)),
        dailyCompletedDates: mergedDates,
        recentClears: mergedClears,
      };
      saveLocalCareer(merged);
    }

    const displayName = sanitizeDisplayName(user.displayName);
    const photoURL = (user.photoURL || '').slice(0, 300);

    const profilePayload: Record<string, unknown> = {
      uid,
      displayName,
      highestLevel: clampInt(merged.highestLevel, 1, 10000),
      totalSolved: clampInt(merged.totalSolved, 0, 100000),
      rating: clampInt(merged.rating, 0, 10000),
      dailyStreak: clampInt(merged.dailyStreak, 0, 5000),
      bestScore: clampInt(merged.bestScore, 0, 10000000),
      isPublic: true,
      updatedAt: serverTimestamp(),
      ...(photoURL ? { photoURL } : {}),
      ...(existingProfile ? { createdAt: existingProfile.createdAt } : { createdAt: serverTimestamp() }),
    };

    await setDoc(doc(db, 'players', uid), profilePayload, { merge: Boolean(existingProfile) });

    const careerPayload = {
      uid,
      highestLevel: clampInt(merged.highestLevel, 1, 10000),
      totalStars: clampInt(merged.totalStars, 0, 50000),
      totalMoves: clampInt(merged.totalMoves, 0, 10000000),
      dailyCompletedDates: merged.dailyCompletedDates.slice(-366),
      recentClears: merged.recentClears.slice(-25),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'players', uid, 'progress', 'career'), careerPayload, {
      merge: Boolean(existingCareer),
    });

    return merged;
  } catch (error) {
    const op = error instanceof Error && error.message.includes('permission') ? OperationType.WRITE : OperationType.GET;
    handleFirestoreError(error, op, `${profilePath} | ${careerPath}`);
  }
}

export async function fetchGlobalLeaderboard(): Promise<LeaderboardPlayer[]> {
  const path = 'players';
  try {
    const q = query(
      collection(db, 'players'),
      where('isPublic', '==', true),
      orderBy('rating', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid),
        displayName: String(data.displayName || 'Apex Pilot'),
        photoURL: typeof data.photoURL === 'string' ? data.photoURL : undefined,
        highestLevel: Number(data.highestLevel ?? 1),
        totalSolved: Number(data.totalSolved ?? 0),
        rating: Number(data.rating ?? 1000),
        dailyStreak: Number(data.dailyStreak ?? 0),
        bestScore: Number(data.bestScore ?? 0),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitDailyChallengeEntry(
  dateId: string,
  timeMs: number,
  moves: number,
  score: number,
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dateId)) return false;

  const uid = user.uid;
  const path = `dailyChallenges/${dateId}/entries/${uid}`;
  try {
    const existing = await getDoc(doc(db, 'dailyChallenges', dateId, 'entries', uid));
    if (existing.exists()) {
      return false; // Immutable daily entry already recorded
    }
    await setDoc(doc(db, 'dailyChallenges', dateId, 'entries', uid), {
      uid,
      displayName: sanitizeDisplayName(user.displayName),
      dateId,
      timeMs: clampInt(timeMs, 500, 3600000),
      moves: clampInt(moves, 1, 1000),
      score: clampInt(score, 0, 10000000),
      isPublic: true,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchDailyLeaderboard(dateId: string): Promise<DailyLeaderboardEntry[]> {
  const path = `dailyChallenges/${dateId}/entries`;
  try {
    const q = query(
      collection(db, 'dailyChallenges', dateId, 'entries'),
      where('isPublic', '==', true),
      orderBy('score', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid),
        displayName: String(data.displayName || 'Apex Pilot'),
        dateId: String(data.dateId),
        timeMs: Number(data.timeMs ?? 0),
        moves: Number(data.moves ?? 1),
        score: Number(data.score ?? 0),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
