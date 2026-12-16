/**
 * Dirty Dozen Security Rules Test Suite Specification for Zigzag Apex.
 * Run against Firebase Emulator Suite with @firebase/rules-unit-testing when testing locally.
 */
export interface AdversarialCase {
  name: string;
  path: string;
  operation: 'create' | 'update' | 'get' | 'delete';
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    name: '1. Identity Spoofing on Profile Create',
    path: 'players/attacker_uid',
    operation: 'create',
    auth: { uid: 'attacker_uid', email_verified: true },
    payload: {
      uid: 'victim_uid',
      displayName: 'Spoofer',
      highestLevel: 1,
      totalSolved: 0,
      rating: 1000,
      dailyStreak: 0,
      bestScore: 0,
      isPublic: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Shadow Field Injection (isAdmin)',
    path: 'players/attacker_uid',
    operation: 'create',
    auth: { uid: 'attacker_uid', email_verified: true },
    payload: {
      uid: 'attacker_uid',
      displayName: 'Attacker',
      highestLevel: 1,
      totalSolved: 0,
      rating: 1000,
      dailyStreak: 0,
      bestScore: 0,
      isPublic: true,
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Level Overflow (> 10000)',
    path: 'players/attacker_uid',
    operation: 'update',
    auth: { uid: 'attacker_uid', email_verified: true },
    payload: { highestLevel: 999999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Client Timestamp Forgery',
    path: 'players/attacker_uid',
    operation: 'create',
    auth: { uid: 'attacker_uid', email_verified: true },
    payload: {
      uid: 'attacker_uid',
      displayName: 'ClockForger',
      highestLevel: 1,
      totalSolved: 0,
      rating: 1000,
      dailyStreak: 0,
      bestScore: 0,
      isPublic: true,
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Unverified Email Bypass',
    path: 'players/attacker_uid',
    operation: 'create',
    auth: { uid: 'attacker_uid', email_verified: false },
    payload: { uid: 'attacker_uid', displayName: 'Unverified' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Cross-User Career Read',
    path: 'players/userB/progress/career',
    operation: 'get',
    auth: { uid: 'userA', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Cross-User Career Write',
    path: 'players/userB/progress/career',
    operation: 'update',
    auth: { uid: 'userA', email_verified: true },
    payload: { highestLevel: 10000 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Path ID Poisoning',
    path: 'players/' + 'x'.repeat(130),
    operation: 'create',
    auth: { uid: 'x'.repeat(130), email_verified: true },
    payload: { uid: 'x'.repeat(130) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Unbounded Array Bomb',
    path: 'players/attacker_uid/progress/career',
    operation: 'update',
    auth: { uid: 'attacker_uid', email_verified: true },
    payload: {
      dailyCompletedDates: Array.from({ length: 400 }, () => '2026-12-15'),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Daily Date Mismatch',
    path: 'dailyChallenges/2026-12-15/entries/attacker_uid',
    operation: 'create',
    auth: { uid: 'attacker_uid', email_verified: true },
    payload: {
      uid: 'attacker_uid',
      displayName: 'Cheater',
      dateId: '2026-12-16',
      timeMs: 1000,
      moves: 10,
      score: 5000,
      isPublic: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Daily Entry Tampering (Update/Delete)',
    path: 'dailyChallenges/2026-12-15/entries/attacker_uid',
    operation: 'update',
    auth: { uid: 'attacker_uid', email_verified: true },
    payload: { score: 9999999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. PII Leak Attempt',
    path: 'players/attacker_uid',
    operation: 'create',
    auth: { uid: 'attacker_uid', email_verified: true },
    payload: {
      uid: 'attacker_uid',
      displayName: 'Leaky',
      email: 'private@example.com',
      highestLevel: 1,
      totalSolved: 0,
      rating: 1000,
      dailyStreak: 0,
      bestScore: 0,
      isPublic: true,
    },
    expected: 'PERMISSION_DENIED',
  },
];
