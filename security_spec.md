# Security Specification — JARVIS AI Cloud Sync

## Data Invariants
1. Every document lives strictly under `/users/{userId}/...` and is readable/writable **only** by the authenticated owner whose `request.auth.uid == userId`.
2. Every write requires `request.auth.token.email_verified == true`.
3. Every document ID matches `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
4. Every document enforces strict `keys().hasAll(...)` and `keys().hasOnly(...)` on create, and `affectedKeys().hasOnly(...)` on update with immutable `ownerId` and `createdAt`.
5. All timestamps (`createdAt`, `updatedAt`) are verified against `request.time`.
6. All strings, numbers, and bounded arrays enforce strict type and size caps (no unbounded blobs or base64 uploads).

## Dirty Dozen Adversarial Payloads
1. Cross-user read: `userB` attempting `get /users/userA/tasks/t1` -> `PERMISSION_DENIED`.
2. Cross-user list: `userB` attempting `list /users/userA/expenses` -> `PERMISSION_DENIED`.
3. Unverified email write: `email_verified: false` creating `/users/userA/notes/n1` -> `PERMISSION_DENIED`.
4. Identity spoofing: `userA` writing `ownerId: "userB"` inside `/users/userA/tasks/t1` -> `PERMISSION_DENIED`.
5. Shadow field injection: `userA` creating task with extra `"isAdmin": true` -> `PERMISSION_DENIED`.
6. ID poisoning: creating `/users/userA/notes/<150-char-invalid-id!@#>` -> `PERMISSION_DENIED`.
7. Negative/NaN expense amount: `amount: -50` or `amount: 9999999999` -> `PERMISSION_DENIED`.
8. Value poisoning on update: changing `title` to a number or >300 char string -> `PERMISSION_DENIED`.
9. Immutable field tampering: updating `ownerId` or `createdAt` on an existing note -> `PERMISSION_DENIED`.
10. Client-forged timestamp: creating alarm with `createdAt: 12345` instead of `request.time` -> `PERMISSION_DENIED`.
11. Unbounded conversation array: pushing 120 messages into a single conversation backup doc -> `PERMISSION_DENIED`.
12. Unprotected collection access: reading/writing `/admin/secrets` or `/test/connection` -> `PERMISSION_DENIED` (default-deny).
