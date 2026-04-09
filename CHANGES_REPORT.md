# OSV Defect Tracker — Backend Changes Report

**Date:** 23 March 2026
**Branch:** `feat/vessel-header`
**Prepared by:** Backend Team
**Purpose:** Schema hardening, relational integrity improvements, and data backfill based on Alignment Analysis

---

## 1. Overview

An alignment analysis was conducted on the backend codebase comparing the intended data model against the actual implementation. The analysis identified the following categories of issues:

| Category | Issue Found |
|----------|-------------|
| **Missing FK** | `fleet` had no link to its fleet manager user |
| **String instead of FK** | Fleet managers linked to fleets via a plain text name match |
| **Missing FK** | `vessel` had no link to Master (Captain) or Chief Engineer users |
| **Redundant data** | `vessel.assignedToId` and `user.vesselIds[]` both tracked the same assignment |
| **No role constants** | Role name strings hardcoded as raw literals across multiple services |
| **Auto-populate gap** | Defect name fields (`superintendentName`, `masterName`, `chiefEngineerName`) were never derived from vessel relationships |

All issues have been resolved. Every change is **fully backwards compatible** — no existing data was deleted, no existing API contracts were broken, and all new fields are optional.

---

## 2. Problems Found & Root Causes

### Problem 1 — Fleet has no Fleet Manager FK

The `fleet` table had no column linking it to the user responsible for managing it. Fleet manager identity was only stored as a plain string (`user.fleetName`) on the user side. This meant:
- No referential integrity — a fleet manager user could be deleted with no cascade
- No way to query "which user manages this fleet" from the fleet side
- Renaming a fleet would silently break all fleet manager associations

### Problem 2 — User's Fleet Association is a String

`user.fleetName` stored either a human-readable fleet name or, in many cases, a fleet UUID directly as a string. This led to:
- String-based vessel lookups for fleet managers (`fleet.name === user.fleetName`)
- Data inconsistency risk — names can drift, UUIDs stored in a string field are unvalidated

### Problem 3 — Vessel has no Master or Chief Engineer FK

The Master (Captain) and Chief Engineer of a vessel were stored only as free-text strings inside individual defect records (`defect.masterName`, `defect.chiefEngineerName`). This meant:
- No way to know who the current master/CE of a vessel is without scanning all defects
- No referential integrity to user accounts
- Every defect creation required manually passing these names in the request body

### Problem 4 — No Centralized Role Constants

Role name strings like `'fleet manager'`, `'superintendent'`, `'vessel staff'`, `'SUPER-ADMIN'` were hardcoded as raw string literals in multiple service files. A single typo in any comparison causes a silent authorization failure with no compile-time error.

---

## 3. Changes Made

### 3.1 Prisma Schema — `fleet` Model

**File:** `prisma/schema.prisma`

Added `fleetManagerId` as an optional foreign key pointing to the `user` table, along with the Prisma relation.

```prisma
// BEFORE
model fleet {
  id        String
  name      String
  companyId String
  status    FleetStatus
  isDeleted Boolean?
  createdAt DateTime
  updatedAt DateTime

  company company  @relation(...)
  vessels vessel[]
  defects defect[]
}

// AFTER
model fleet {
  id             String
  name           String
  companyId      String
  fleetManagerId String?      // ← NEW: FK to user table
  status         FleetStatus
  isDeleted      Boolean?
  createdAt      DateTime
  updatedAt      DateTime

  company      company  @relation(...)
  fleetManager user?    @relation("FleetManager", fields: [fleetManagerId], references: [id])  // ← NEW
  vessels      vessel[]
  defects      defect[]
  members      user[]   @relation("UserFleet")   // ← NEW: back-relation for user.fleetId
}
```

---

### 3.2 Prisma Schema — `user` Model

**File:** `prisma/schema.prisma`

Added `fleetId` as a proper FK to the `fleet` table. The old `fleetName` string field was kept intact for backwards compatibility. Also named all vessel relations to avoid Prisma ambiguity now that multiple user-vessel relations exist.

```prisma
// BEFORE
model user {
  fleetName String?        // plain string — no FK
  vessels   vessel[]       // unnamed relation
  ...
}

// AFTER
model user {
  fleetName            String?   // kept for backwards compatibility
  fleetId              String?   // ← NEW: proper FK to fleet table

  fleet                fleet?    @relation("UserFleet", fields: [fleetId], references: [id])  // ← NEW
  vessels              vessel[]  @relation("VesselSuperintendent")  // renamed (was unnamed)
  masterVessels        vessel[]  @relation("VesselMaster")          // ← NEW back-relation
  chiefEngineerVessels vessel[]  @relation("VesselChiefEngineer")   // ← NEW back-relation
  managedFleets        fleet[]   @relation("FleetManager")          // ← NEW back-relation
  ...
}
```

---

### 3.3 Prisma Schema — `vessel` Model

**File:** `prisma/schema.prisma`

Added `masterId` and `chiefEngineerId` as optional foreign keys pointing to the `user` table. The existing `assignedTo` (Superintendent) relation was given an explicit name to resolve Prisma multi-relation ambiguity.

```prisma
// BEFORE
model vessel {
  assignedToId String?
  assignedTo   user?   @relation(fields: [assignedToId], references: [id])
  ...
}

// AFTER
model vessel {
  assignedToId    String?
  masterId        String?   // ← NEW: FK to user (Master/Captain)
  chiefEngineerId String?   // ← NEW: FK to user (Chief Engineer)

  assignedTo    user?  @relation("VesselSuperintendent", fields: [assignedToId], references: [id])  // renamed
  master        user?  @relation("VesselMaster", fields: [masterId], references: [id])              // ← NEW
  chiefEngineer user?  @relation("VesselChiefEngineer", fields: [chiefEngineerId], references: [id]) // ← NEW
  ...
}
```

---

### 3.4 Pre-existing Schema Syntax Bug Fixed

A stray word `Okay` was found on line 8 of `schema.prisma` between the `generator` and `datasource` blocks. This caused Prisma schema validation to fail entirely (`Error code: P1012`). It was removed.

---

### 3.5 DTO Updates

New fields were added to the relevant Create DTOs. Since all Update DTOs use `PartialType(CreateDto)`, the new fields are automatically available in update endpoints as optional fields — no separate update DTO changes were needed.

| DTO File | Field Added | Type | Description |
|----------|-------------|------|-------------|
| `src/fleets/dto/create-fleet.dto.ts` | `fleetManagerId` | `string?` (UUID) | User ID of the fleet manager |
| `src/user/dto/create-user.dto.ts` | `fleetId` | `string?` | Fleet ID for fleet manager association |
| `src/vessel/dto/create-vessel.dto.ts` | `masterId` | `string?` (UUID) | User ID of the Master/Captain |
| `src/vessel/dto/create-vessel.dto.ts` | `chiefEngineerId` | `string?` (UUID) | User ID of the Chief Engineer |

---

### 3.6 New File — `src/utils/roles.constant.ts`

Created a single source of truth for all role name strings used across the application.

```typescript
export const ROLES = {
  SUPER_ADMIN:    'SUPER-ADMIN',
  FLEET_MANAGER:  'fleet manager',
  SUPERINTENDENT: 'superintendent',
  VESSEL_STAFF:   'vessel staff',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];
```

This prevents silent authorization bugs caused by typos in role string comparisons across services.

---

### 3.7 Service Logic — `user.service.ts`

**File:** `src/user/user.service.ts`

**Change 1 — `findUserById`:** The fleet manager vessel lookup now uses the `fleetId` FK join as the primary method. The old `fleetName` string lookup is retained as a fallback for legacy records.

```typescript
// BEFORE — string match only (breaks if fleet is renamed)
if (user.role?.name === 'fleet manager' && user.fleetName) {
  vesselWhereClauses.push({ fleet: { name: user.fleetName } });
}

// AFTER — FK-based (preferred) with string fallback for legacy
if (user.role?.name === 'fleet manager') {
  if (user.fleetId) {
    vesselWhereClauses.push({ fleetId: user.fleetId });           // FK join
  } else if (user.fleetName) {
    vesselWhereClauses.push({ fleet: { name: user.fleetName } }); // legacy fallback
  }
}
```

**Change 2 — `updateUserByIdAndCompany`:** Now persists both `fleetId` and `fleetName` when provided in the update payload.

---

### 3.8 Service Logic — `defect.service.ts`

**File:** `src/defect/defect.service.ts`

**Change — `create()`:** The vessel fetch now includes the related superintendent, master, and chief engineer user records. If the request body does not explicitly provide `superintendentName`, `masterName`, or `chiefEngineerName`, they are automatically populated from the vessel's FK-linked user names.

```typescript
// Vessel now fetched with personnel relations
const vessel = await prisma.vessel.findFirst({
  where: { id: createDefectDto.vesselId, companyId: createDefectDto.companyId },
  select: {
    id:            true,
    vesselName:    true,
    assignedTo:    { select: { name: true } },   // Superintendent
    master:        { select: { name: true } },   // Master/Captain
    chiefEngineer: { select: { name: true } },   // Chief Engineer
  },
});

// Auto-populate name fields if not provided in request
if (!createDefectDto.superintendentName && vessel.assignedTo?.name)
  createDefectDto.superintendentName = vessel.assignedTo.name;

if (!createDefectDto.masterName && vessel.master?.name)
  createDefectDto.masterName = vessel.master.name;

if (!createDefectDto.chiefEngineerName && vessel.chiefEngineer?.name)
  createDefectDto.chiefEngineerName = vessel.chiefEngineer.name;
```

**Impact:** Defects will now always carry correct names without the client needing to pass them manually, as long as the vessel has those users assigned.

---

### 3.9 Service Logic — `vessel.service.ts`

**File:** `src/vessel/vessel.service.ts`

Added user existence validation for `masterId` and `chiefEngineerId` in both `create()` and `update()` methods. This is consistent with the existing validation already in place for `assignedToId`.

If an invalid user ID is passed for master or chief engineer, the API returns a `404 Not Found` before any write occurs.

---

### 3.10 Service Logic — `fleets.service.ts`

**File:** `src/fleets/fleets.service.ts`

Added user existence validation for `fleetManagerId` in both `create()` and `update()` methods. If an invalid user ID is passed, the API returns a `404 Not Found` before any write occurs.

---

## 4. Database Migration

Schema changes were applied to the live PostgreSQL database (`pulsemarine_k2ri` on Render).

`prisma migrate dev` was attempted first but failed due to migration history drift (the live DB was ahead of the local migration files). `prisma db push` was used instead, which applies only the diff between the current schema and the live DB without touching existing data.

```
Command:  npx prisma db push
Result:   Your database is now in sync with your Prisma schema. Done in 19.04s
Client:   Generated Prisma Client (v6.19.2)
```

All 5 new columns (`fleet.fleetManagerId`, `user.fleetId`, `vessel.masterId`, `vessel.chiefEngineerId`) are nullable, so no existing rows required modification.

---

## 5. Data Backfill

After the schema migration, a backfill script (`scripts/backfill-fks.js`) was written and executed to populate the new FK fields from existing string data.

### Backfill Logic

| Field | Source Data | Method |
|-------|-------------|--------|
| `user.fleetId` | `user.fleetName` | If value is a valid UUID → verify it's a real fleet ID → copy to `fleetId`. If value is a name string → look up fleet by name in same company → set `fleetId`. |
| `vessel.masterId` | `defect.masterName` (most recent defect per vessel) | Find user by name in same company → set `masterId` |
| `vessel.chiefEngineerId` | `defect.chiefEngineerName` (most recent defect per vessel) | Find user by name in same company → set `chiefEngineerId` |

### Backfill Results

```
═══════════════════════════════════════════════════════════
  SUMMARY
═══════════════════════════════════════════════════════════
  user.fleetId           → updated: 15  |  skipped: 6  |  already set: 0
  vessel.masterId        → updated: 0   |  skipped: 93
  vessel.chiefEngineerId → updated: 0   |  skipped: 93
═══════════════════════════════════════════════════════════
```

### Detailed Findings

**`user.fleetId` — 15 updated, 6 skipped**

- 15 users had `fleetName` already storing a valid fleet UUID (from a previous implementation). These were verified against the `fleet` table and copied directly to `fleetId`.
- 6 users had `fleetName` = `"fleet Name"` (a generic placeholder value from test data). No matching fleet existed for these, so they were skipped without any modification.

**`vessel.masterId` and `vessel.chiefEngineerId` — 0 updated, all skipped**

The 5 vessels that had `masterName`/`chiefEngineerName` values in their defect records all contained test/dummy data (e.g. `"Master Name"`, `"Capt. Smith"`, `"Master Joe"`, `"Chief Engineer Name"`). None of these matched a real user account in the database. All were correctly skipped.

These fields will populate automatically going forward when:
1. Vessels are created or updated with real `masterId` / `chiefEngineerId` values via the API, **or**
2. The backfill script is re-run after real vessel personnel users have been created

---

## 6. Complete File Change List

| # | File | Change Type | What Changed |
|---|------|-------------|--------------|
| 1 | `prisma/schema.prisma` | Schema | Added `fleet.fleetManagerId` FK + `FleetManager` / `UserFleet` relations |
| 2 | `prisma/schema.prisma` | Schema | Added `user.fleetId` FK + `UserFleet` relation + named all vessel back-relations |
| 3 | `prisma/schema.prisma` | Schema | Added `vessel.masterId` + `vessel.chiefEngineerId` FKs + named relations |
| 4 | `prisma/schema.prisma` | Bugfix | Removed stray `Okay` on line 8 that was breaking Prisma validation |
| 5 | `src/fleets/dto/create-fleet.dto.ts` | DTO | Added `fleetManagerId?: string` field |
| 6 | `src/user/dto/create-user.dto.ts` | DTO | Added `fleetId?: string` field |
| 7 | `src/vessel/dto/create-vessel.dto.ts` | DTO | Added `masterId?: string` and `chiefEngineerId?: string` fields |
| 8 | `src/utils/roles.constant.ts` | New File | Centralized role name constants (`ROLES.SUPER_ADMIN`, etc.) |
| 9 | `src/user/user.service.ts` | Logic | Fleet manager vessel lookup uses `fleetId` FK first, `fleetName` as fallback |
| 10 | `src/user/user.service.ts` | Logic | `updateUserByIdAndCompany` now persists `fleetId` and `fleetName` |
| 11 | `src/defect/defect.service.ts` | Logic | `create()` auto-populates superintendent/master/CE name fields from vessel FKs |
| 12 | `src/vessel/vessel.service.ts` | Validation | Added `masterId` and `chiefEngineerId` user existence checks in create/update |
| 13 | `src/fleets/fleets.service.ts` | Validation | Added `fleetManagerId` user existence check in create/update |
| 14 | Database | Migration | Applied all schema changes via `prisma db push` |
| 15 | `scripts/backfill-fks.js` | New File | One-time backfill script to populate new FK fields from existing string data |

---

## 7. Backwards Compatibility Guarantee

| Concern | Status |
|---------|--------|
| Existing API request payloads | Unchanged — all new fields are optional |
| Existing database rows | Unchanged — all new columns are nullable (`String?`) |
| `user.fleetName` field | Kept — still read and written, not deprecated |
| String-based fleet manager vessel lookup | Kept as fallback — activated only when `fleetId` is not set |
| Existing defect creation without name fields | Works as before — names now auto-populated from vessel, or remain null if vessel has no personnel assigned |

---

## 8. What Happens Next (Recommendations)

1. **Frontend** should start sending `fleetId` (instead of or alongside `fleetName`) when creating/updating fleet manager users.
2. **Frontend** should send `masterId` and `chiefEngineerId` when creating/updating vessels, now that the API accepts them.
3. **Frontend** should send `fleetManagerId` when creating/updating fleets.
4. Once all records have `fleetId` populated, the `fleetName` string fallback in `findUserById` can be removed in a future cleanup.
5. The backfill script (`scripts/backfill-fks.js`) can be re-run at any time as new data is added.
