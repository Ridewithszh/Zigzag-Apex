# Security Specification: Zigzag Apex

## 1. Data Invariants
1. **Identity Integrity**: A `PlayerProfile`, `PlayerCareerProgress`, or `DailyEntry` document at `{userId}` can only be created or modified by an authenticated, email-verified user whose `request.auth.uid == userId` and `incoming().uid == request.auth.uid`.
2. **PII Isolation**: Public `/players/{userId}` and `/dailyChallenges/{dateId}/entries/{userId}` documents contain zero PII (`email`, `phone`, `address` are strictly forbidden by `hasOnly` key allowlists).
3. **Numerical Bounds**: `highestLevel` is strictly bounded `[1, 10000]`, `rating` is `[0, 10000]`, `totalSolved` is `[0, 100000]`, `dailyStreak` is `[0, 5000]`, `timeMs` is `[500, 3600000]`, `moves` is `[1, 1000]`, and `score` is `[0, 10000000]`.
4. **Immutable Creation Fields**: `uid` and `createdAt` cannot be modified after document creation; `createdAt` and `updatedAt` must equal `request.time`.
5. **Bounded Arrays**: `dailyCompletedDates` (<= 366 strings) and `recentClears` (<= 25 strings) in `PlayerCareerProgress` are strictly size-bounded and first-element type-checked.
6. **Public Query Guard**: `allow list` on `/players` and `/dailyChallenges/{dateId}/entries` explicitly enforces `resource.data.isPublic == true`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Identity Spoofing on Profile Create**: `{ uid: "victim_uid", ... }` written to `/players/attacker_uid`.
2. **Shadow Field Injection**: `{ uid: "attacker_uid", ..., isAdmin: true }` written to `/players/attacker_uid`.
3. **Level Overflow**: `{ highestLevel: 999999 }` written to `/players/attacker_uid`.
4. **Client Timestamp Forgery**: `{ createdAt: "2020-01-01T00:00:00Z" }` instead of `request.time`.
5. **Unverified Email Bypass**: Authenticated request with `email_verified: false` attempting a write.
6. **Cross-User Career Read**: User A reading `/players/userB/progress/career`.
7. **Cross-User Career Write**: User A updating `/players/userB/progress/career`.
8. **Path ID Poisoning**: Document ID > 128 chars or containing invalid characters (`../` or spaces).
9. **Unbounded Array Bomb**: `dailyCompletedDates` with 400 strings written to `PlayerCareerProgress`.
10. **Daily Date Mismatch**: Entry with `dateId: "2026-12-16"` written under `/dailyChallenges/2026-12-15/entries/{uid}`.
11. **Daily Entry Tampering**: Attempting to `update` or `delete` a submitted `/dailyChallenges/{dateId}/entries/{uid}` record.
12. **PII Leak Attempt**: Writing `email: "user@example.com"` inside `/players/{uid}`.
