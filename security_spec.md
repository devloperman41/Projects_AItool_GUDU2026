# Taskora Security Specification

## 1. Data Invariants
1. Every document in `users/{userId}`, `projects/{projectId}`, `timeEntries/{entryId}`, and `timerState/{userId}` belongs strictly to a single authenticated and email-verified user (`request.auth.uid`).
2. `email` (PII) inside `users/{userId}` is readable only by its owner; `allow list` on `users` and `timerState` is disabled.
3. All `list` queries on `projects` and `timeEntries` enforce `existing().userId == request.auth.uid` at the rule level.
4. `userId` and `createdAt` are immutable across updates. Server timestamps (`request.time`) are strictly enforced for `createdAt` (on create) and `updatedAt` (on create/update).
5. A `timeEntry` referencing a non-empty `projectId` must reference an existing `projects/{projectId}` document owned by the same `request.auth.uid`.
6. No document accepts unexpected shadow fields (`keys().hasAll(...) && keys().hasOnly(...)` inside validation helpers + `affectedKeys().hasOnly(...)` in action-based update branches).
7. Every document ID path parameter is validated against `^[a-zA-Z0-9_\\-]+$` (max 128 chars), and every string/numeric field is strictly bounded.

## 2. The Dirty Dozen Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/alice` or `/projects`.
2. **Cross-user PII read**: Bob attempting `get /users/alice`.
3. **Global user enumeration**: Authenticated user attempting `list /users`.
4. **Unverified email write**: User with `email_verified: false` creating `/projects/p1`.
5. **Identity spoofing**: Bob creating `/projects/p2` with `userId: "alice"`.
6. **Shadow field injection**: Alice creating `/projects/p3` with extra field `isAdmin: true`.
7. **ID poisoning**: Alice creating `/projects/` with a 200-char or invalid-char document ID (`bad$id!`).
8. **Cross-owner project link**: Alice creating `/timeEntries/t1` referencing Bob's `projectId`.
9. **Client timestamp forgery**: Alice creating `/timeEntries/t2` with client-supplied past `createdAt`.
10. **Immutable owner mutation**: Alice updating `/projects/p1` to change `userId` to `"bob"`.
11. **Value poisoning**: Alice updating `/users/alice` with `hourlyRate: -500` or `currency: "XYZ"`.
12. **Unfiltered list query**: Alice issuing `collection('timeEntries')` without `where('userId', '==', alice.uid)`.
