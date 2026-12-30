# Security Specification — Divisi Konsumsi Firestore Rules

## 1. Data Invariants

1. **Workspace Ownership**: A workspace document at `/workspaces/{workspaceId}` can only be read, created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == workspaceId` and `ownerId == request.auth.uid`.
2. **No Cross-Tenant Reads or Lists**: Every `get` and `list` operation on `loanItems`, `rabCategories`, and `rabItems` verifies `workspaceId == request.auth.uid` and `resource.data.ownerId == request.auth.uid`.
3. **Referential Integrity & Atomicity**: A `loanItem`, `rabCategory`, or `rabItem` cannot be created unless its parent workspace exists after the write batch (`existsAfter`). A `rabItem` cannot be created unless its `categoryId` references a `rabCategories/{categoryId}` document that exists after the write batch (`existsAfter`).
4. **Immutable Identity & Timestamps**: `ownerId`, `workspaceId`, and `createdAt` can never change after creation. `createdAt` and `updatedAt` must equal `request.time`.
5. **Strict Schema & Bounds**: Every document enforces `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, numeric ranges (`0 <= harga/jumlah <= 1_000_000_000`), and string `.size()` limits matching `firebase-blueprint.json`.
6. **Verified Identity**: All write operations require `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Malicious Payload / Request | Expected Result |
|---|--------------|-------------|----------------------------|-----------------|
| 1 | Unauthenticated Read | `/workspaces/userA` | `auth: null`, `get` | `PERMISSION_DENIED` |
| 2 | Cross-Tenant Read | `/workspaces/userA/loanItems/item1` | `auth: userB`, `get` | `PERMISSION_DENIED` |
| 3 | Blanket List Scraping | `/workspaces/userA/rabItems` | `auth: userB`, `list` | `PERMISSION_DENIED` |
| 4 | Unverified Email Write | `/workspaces/userA` | `auth: { uid: 'userA', email_verified: false }`, `create` | `PERMISSION_DENIED` |
| 5 | Identity Spoofing | `/workspaces/userA/loanItems/item1` | `ownerId: 'userB'` while `auth.uid == 'userA'` | `PERMISSION_DENIED` |
| 6 | Shadow / Ghost Field | `/workspaces/userA/rabItems/item1` | Valid fields + `isAdmin: true` | `PERMISSION_DENIED` |
| 7 | Poisoned Document ID | `/workspaces/userA/loanItems/<1500 chars>` | Long/special-char ID | `PERMISSION_DENIED` |
| 8 | Orphaned RAB Item | `/workspaces/userA/rabItems/item99` | `categoryId: 'nonexistent-cat'` | `PERMISSION_DENIED` |
| 9 | Immutable Field Tamper | `/workspaces/userA/rabItems/item1` | Update changing `createdAt` or `ownerId` | `PERMISSION_DENIED` |
| 10 | Client Timestamp Spoof | `/workspaces/userA/loanItems/item1` | `updatedAt: 2020-01-01T00:00:00Z` (`!= request.time`) | `PERMISSION_DENIED` |
| 11 | Value Poisoning (Type/Range) | `/workspaces/userA/rabItems/item1` | `jumlah: -50000` or `nama: <500 chars>` | `PERMISSION_DENIED` |
| 12 | Unlisted Collection Write | `/admins/userA` | `auth: userA`, `create` `{ role: 'admin' }` | `PERMISSION_DENIED` |
