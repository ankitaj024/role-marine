/**
 * Backfill Script — FK fields added during Alignment Analysis
 *
 * Fills in:
 *   1. user.fleetId     — from user.fleetName (UUID or name string)
 *   2. vessel.masterId        — from defect.masterName (most recent defect per vessel)
 *   3. vessel.chiefEngineerId — from defect.chiefEngineerName (most recent defect per vessel)
 *
 * Rules:
 *   - Only updates rows where the source name/string is already present
 *   - Skips if no matching record is found
 *   - Never overwrites a field that already has a value
 *   - Prints a full summary at the end
 *
 * Run:
 *   node scripts/backfill-fks.js
 */

'use strict';

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ─── counters ────────────────────────────────────────────────────────────────
const stats = {
  fleetId:        { updated: 0, skipped: 0, alreadySet: 0 },
  masterId:       { updated: 0, skipped: 0, alreadySet: 0 },
  chiefEngineerId:{ updated: 0, skipped: 0, alreadySet: 0 },
};

// ─── helpers ─────────────────────────────────────────────────────────────────
function pad(str, len) {
  return String(str).padEnd(len, ' ');
}

function log(symbol, label, msg) {
  const icons = { ok: '✔', skip: '—', warn: '!', section: '►' };
  console.log(`  ${icons[symbol] || symbol}  [${label}] ${msg}`);
}

// ─── 1. Backfill user.fleetId ─────────────────────────────────────────────────
async function backfillUserFleetId() {
  console.log('\n► STEP 1: Backfill user.fleetId from user.fleetName\n');

  const users = await prisma.user.findMany({
    where: { fleetName: { not: null } },
    select: { id: true, name: true, email: true, fleetName: true, fleetId: true, companyId: true },
  });

  for (const user of users) {
    // Skip if fleetId is already set
    if (user.fleetId) {
      stats.fleetId.alreadySet++;
      log('skip', 'user', `${pad(user.name, 30)} — fleetId already set (${user.fleetId})`);
      continue;
    }

    let fleetId = null;

    // Case A: fleetName is already a UUID — verify it points to a real fleet
    if (UUID_REGEX.test(user.fleetName)) {
      const fleet = await prisma.fleet.findUnique({
        where: { id: user.fleetName },
        select: { id: true, name: true },
      });

      if (fleet) {
        fleetId = fleet.id;
        log('ok', 'user', `${pad(user.name, 30)} — fleetName is UUID → Fleet "${fleet.name}" (${fleet.id})`);
      } else {
        log('warn', 'user', `${pad(user.name, 30)} — fleetName UUID "${user.fleetName}" has no matching fleet → SKIP`);
        stats.fleetId.skipped++;
        continue;
      }

    // Case B: fleetName is a human-readable name — find fleet by name in same company
    } else {
      const fleet = await prisma.fleet.findFirst({
        where: {
          name: { equals: user.fleetName, mode: 'insensitive' },
          companyId: user.companyId,
          isDeleted: false,
        },
        select: { id: true, name: true },
      });

      if (fleet) {
        fleetId = fleet.id;
        log('ok', 'user', `${pad(user.name, 30)} — fleetName "${user.fleetName}" → Fleet "${fleet.name}" (${fleet.id})`);
      } else {
        log('skip', 'user', `${pad(user.name, 30)} — no fleet found for name "${user.fleetName}" in company → SKIP`);
        stats.fleetId.skipped++;
        continue;
      }
    }

    // Apply update
    await prisma.user.update({
      where: { id: user.id },
      data: { fleetId },
    });
    stats.fleetId.updated++;
  }
}

// ─── 2. Backfill vessel.masterId ─────────────────────────────────────────────
async function backfillVesselMasterId() {
  console.log('\n► STEP 2: Backfill vessel.masterId from defect.masterName\n');

  const vessels = await prisma.vessel.findMany({
    where: { masterId: null, isDeleted: false },
    select: { id: true, vesselName: true, companyId: true },
  });

  for (const vessel of vessels) {
    // Find most recent defect on this vessel that has a masterName
    const defect = await prisma.defect.findFirst({
      where: {
        vesselId: vessel.id,
        masterName: { not: null },
        isDeleted: false,
      },
      orderBy: { createdAt: 'desc' },
      select: { masterName: true },
    });

    if (!defect?.masterName) {
      stats.masterId.skipped++;
      continue; // no masterName data — silently skip
    }

    // Try to find a user with this name in the same company
    const user = await prisma.user.findFirst({
      where: {
        name: { equals: defect.masterName, mode: 'insensitive' },
        companyId: vessel.companyId,
        isDeleted: false,
      },
      select: { id: true, name: true },
    });

    if (user) {
      await prisma.vessel.update({
        where: { id: vessel.id },
        data: { masterId: user.id },
      });
      log('ok', 'vessel', `${pad(vessel.vesselName, 30)} — masterName "${defect.masterName}" → User "${user.name}" (${user.id})`);
      stats.masterId.updated++;
    } else {
      log('skip', 'vessel', `${pad(vessel.vesselName, 30)} — masterName "${defect.masterName}" has no matching user → SKIP`);
      stats.masterId.skipped++;
    }
  }
}

// ─── 3. Backfill vessel.chiefEngineerId ──────────────────────────────────────
async function backfillVesselChiefEngineerId() {
  console.log('\n► STEP 3: Backfill vessel.chiefEngineerId from defect.chiefEngineerName\n');

  const vessels = await prisma.vessel.findMany({
    where: { chiefEngineerId: null, isDeleted: false },
    select: { id: true, vesselName: true, companyId: true },
  });

  for (const vessel of vessels) {
    // Find most recent defect on this vessel that has a chiefEngineerName
    const defect = await prisma.defect.findFirst({
      where: {
        vesselId: vessel.id,
        chiefEngineerName: { not: null },
        isDeleted: false,
      },
      orderBy: { createdAt: 'desc' },
      select: { chiefEngineerName: true },
    });

    if (!defect?.chiefEngineerName) {
      stats.chiefEngineerId.skipped++;
      continue; // no chiefEngineerName data — silently skip
    }

    // Try to find a user with this name in the same company
    const user = await prisma.user.findFirst({
      where: {
        name: { equals: defect.chiefEngineerName, mode: 'insensitive' },
        companyId: vessel.companyId,
        isDeleted: false,
      },
      select: { id: true, name: true },
    });

    if (user) {
      await prisma.vessel.update({
        where: { id: vessel.id },
        data: { chiefEngineerId: user.id },
      });
      log('ok', 'vessel', `${pad(vessel.vesselName, 30)} — chiefEngineerName "${defect.chiefEngineerName}" → User "${user.name}" (${user.id})`);
      stats.chiefEngineerId.updated++;
    } else {
      log('skip', 'vessel', `${pad(vessel.vesselName, 30)} — chiefEngineerName "${defect.chiefEngineerName}" has no matching user → SKIP`);
      stats.chiefEngineerId.skipped++;
    }
  }
}

// ─── main ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  FK Backfill Script — OSV Defect Tracker');
  console.log('═══════════════════════════════════════════════════════════');

  try {
    await backfillUserFleetId();
    await backfillVesselMasterId();
    await backfillVesselChiefEngineerId();
  } finally {
    await prisma.$disconnect();
  }

  console.log('\n═══════════════════════════════════════════════════════════');
  console.log('  SUMMARY');
  console.log('═══════════════════════════════════════════════════════════');
  console.log(`  user.fleetId          → updated: ${stats.fleetId.updated}  |  skipped: ${stats.fleetId.skipped}  |  already set: ${stats.fleetId.alreadySet}`);
  console.log(`  vessel.masterId       → updated: ${stats.masterId.updated}  |  skipped: ${stats.masterId.skipped}`);
  console.log(`  vessel.chiefEngineerId→ updated: ${stats.chiefEngineerId.updated}  |  skipped: ${stats.chiefEngineerId.skipped}`);
  console.log('═══════════════════════════════════════════════════════════\n');
}

main().catch(err => {
  console.error('\n  ERROR:', err.message);
  process.exit(1);
});
