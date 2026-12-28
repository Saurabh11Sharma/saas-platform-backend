import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, it } from 'node:test';
import postgres = require('postgres');
import { TechnicianUseCases } from '@saas/field-operations-domain';
import { createFieldOperationsPostgresClient } from './postgres-client';
import { PostgresTechnicianRepository } from './postgres-technician-repository';

const sql: postgres.Sql = createFieldOperationsPostgresClient();
const repository = new PostgresTechnicianRepository(sql);

after(async () => {
  await sql.end({ timeout: 5 });
});

it('persists tenant-scoped technician profiles, qualifications and availability', async () => {
  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const technicianId = randomUUID();
  const useCases = new TechnicianUseCases(
    repository,
    { generate: () => technicianId },
    { now: () => new Date('2026-12-28T08:00:00.000Z') },
  );

  try {
    const technician = await useCases.register({
      tenantId: tenantA,
      name: 'Alex Technician',
      email: 'ALEX@example.com',
      qualifications: ['hvac-l2'],
      availability: [
        {
          startAt: new Date('2026-12-28T09:00:00.000Z'),
          endAt: new Date('2026-12-28T17:00:00.000Z'),
        },
      ],
    });
    assert.equal(technician.email, 'alex@example.com');
    assert.equal(technician.version, 1);
    assert.deepEqual(technician.qualifications, ['HVAC-L2']);
    assert.equal((await useCases.list(tenantA)).length, 1);
    assert.equal(await repository.findById(tenantB, technicianId), null);

    const updated = await useCases.addQualification(tenantA, technicianId, 'electrical-l1');
    assert.deepEqual(updated.qualifications, ['ELECTRICAL-L1', 'HVAC-L2']);
    assert.equal(updated.version, 2);

    const revised = await useCases.replaceAvailability(tenantA, technicianId, [
      {
        startAt: new Date('2026-12-29T09:00:00.000Z'),
        endAt: new Date('2026-12-29T17:00:00.000Z'),
      },
    ]);
    assert.equal(revised.version, 3);
    assert.equal(
      revised.isAvailable(
        new Date('2026-12-29T10:00:00.000Z'),
        new Date('2026-12-29T11:00:00.000Z'),
      ),
      true,
    );

    await assert.rejects(
      useCases.replaceAvailability(tenantA, technicianId, [
        {
          startAt: new Date('2026-12-29T09:00:00.000Z'),
          endAt: new Date('2026-12-29T13:00:00.000Z'),
        },
        {
          startAt: new Date('2026-12-29T12:00:00.000Z'),
          endAt: new Date('2026-12-29T17:00:00.000Z'),
        },
      ]),
    );
    const persisted = await useCases.find(tenantA, technicianId);
    assert.equal(persisted.version, 3);
    assert.equal(persisted.availability.length, 1);

    const inactive = await useCases.deactivate(tenantA, technicianId);
    assert.equal(inactive.status, 'inactive');
    assert.equal(inactive.version, 4);
    assert.equal(await repository.findById(tenantB, technicianId), null);
  } finally {
    await sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [tenantA]);
      await tx.unsafe('DELETE FROM field_operations.technicians WHERE tenant_id = $1 AND id = $2', [
        tenantA,
        technicianId,
      ]);
    });
  }
});
