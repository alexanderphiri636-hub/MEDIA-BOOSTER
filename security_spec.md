# Media Booster Security Specification (Phase 0)

## 1. Data Invariants
1. **User & PII Isolation**: `users/{userId}` and `users/{userId}/private/{docId}` can only be read by the owning user (`request.auth.uid == userId`) or an Admin.
2. **No Self-Assigned Roles or Free Funds**: A user registering `users/{userId}` must initialize with `role == 'user'`, `status == 'active'`, `walletBalance == 0`, `totalDeposited == 0`, `totalSpent == 0`, `referralEarnings == 0`, and `referralCount == 0`. Users may never increment their own `walletBalance`; they may only decrement it during an atomic order/campaign spend (`newBalance < oldBalance` and `oldBalance - newBalance == newSpent - oldSpent`).
3. **Admin RBAC**: Admin privileges require `request.auth.token.email_verified == true` and either the bootstrapped admin email (`alexanderphiri636@gmail.com`) or an authoritative `admins/{uid}` document.
4. **Terminal State Locking**: Transactions (`approved`, `rejected`, `completed`), Orders (`completed`, `cancelled`), Campaigns (`completed`, `rejected`), and Support Tickets (`resolved`) cannot be mutated by non-admins once in a terminal state.
5. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps on write must equal `request.time`.
6. **Strict Schema & ID Guarding**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), all strings enforce explicit `.size()` bounds, and all writes check exact allowed keys (`hasAll` / `hasOnly` on create, `affectedKeys().hasOnly(...)` on update).

## 2. The "Dirty Dozen" Attack Payloads
1. **Self-Elevation on Signup**: Create `users/{uid}` with `role: "admin"`. -> `PERMISSION_DENIED`
2. **Self-Minted Wallet Balance**: Update `users/{uid}` setting `walletBalance: 99999`. -> `PERMISSION_DENIED`
3. **Cross-User PII Read**: Read `users/{otherUid}/private/info` as non-admin. -> `PERMISSION_DENIED`
4. **Shadow Ghost Field Injection**: Create `orders/{id}` with extra field `isFree: true`. -> `PERMISSION_DENIED`
5. **Unverified Email Spoofing**: Request admin action with `email_verified: false`. -> `PERMISSION_DENIED`
6. **ID Poisoning**: Create `campaigns/invalid..path..id` or >128 char ID. -> `PERMISSION_DENIED`
7. **Orphan Order Service**: Create `orders/{id}` referencing non-existent `serviceId`. -> `PERMISSION_DENIED`
8. **Self-Approved Deposit**: Create `transactions/{id}` with `type: "deposit", status: "approved"`. -> `PERMISSION_DENIED`
9. **Unauthorized List Scraping**: List `/orders` without `where('userId', '==', uid)` as non-admin. -> `PERMISSION_DENIED`
10. **Terminal Order Tampering**: Non-admin updates an order already in `status: "completed"`. -> `PERMISSION_DENIED`
11. **Backdated Timestamp Spoofing**: Create `campaigns/{id}` with client `createdAt` instead of `request.time`. -> `PERMISSION_DENIED`
12. **Admin Log Forgery**: Non-admin reads or writes `/adminLogs/{logId}`. -> `PERMISSION_DENIED`
