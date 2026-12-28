import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Technician, TechnicianValidationError } from './technician';

const base = {
  id: 'technician-1',
  tenantId: 'tenant-1',
  name: 'Alex Technician',
  email: 'alex@example.com',
  createdAt: new Date('2026-12-28T08:00:00.000Z'),
  qualifications: ['HVAC-L2'],
  availability: [
    {
      startAt: new Date('2026-12-28T09:00:00.000Z'),
      endAt: new Date('2026-12-28T17:00:00.000Z'),
    },
  ],
};

describe('Technician aggregate', () => {
  it('normalizes email and qualification codes', () => {
    const technician = Technician.register({ ...base, email: 'ALEX@EXAMPLE.COM' });
    assert.equal(technician.email, 'alex@example.com');
    assert.deepEqual(technician.qualifications, ['HVAC-L2']);
  });

  it('adds unique qualifications and checks capability requirements', () => {
    const technician = Technician.register(base);
    technician.addQualification(' electrical-l1 ');
    assert.equal(technician.canPerform(['HVAC-L2', 'ELECTRICAL-L1']), true);
    assert.throws(() => technician.addQualification('hvac-l2'), TechnicianValidationError);
    assert.equal(technician.canPerform(['HVAC-L2', 'PLUMBING-L1']), false);
  });

  it('requires non-overlapping, valid availability windows', () => {
    assert.throws(
      () =>
        Technician.register({
          ...base,
          availability: [
            {
              startAt: new Date('2026-12-28T09:00:00.000Z'),
              endAt: new Date('2026-12-28T13:00:00.000Z'),
            },
            {
              startAt: new Date('2026-12-28T12:00:00.000Z'),
              endAt: new Date('2026-12-28T17:00:00.000Z'),
            },
          ],
        }),
      TechnicianValidationError,
    );
    const technician = Technician.register(base);
    assert.equal(
      technician.isAvailable(
        new Date('2026-12-28T10:00:00.000Z'),
        new Date('2026-12-28T12:00:00.000Z'),
      ),
      true,
    );
    assert.equal(
      technician.isAvailable(
        new Date('2026-12-28T16:00:00.000Z'),
        new Date('2026-12-28T18:00:00.000Z'),
      ),
      false,
    );
  });

  it('prevents availability and qualification mutation from leaking', () => {
    const technician = Technician.register(base);
    const windows = technician.availability;
    windows[0].startAt.setUTCFullYear(2030);
    const qualifications = technician.qualifications;
    qualifications.push('UNSAFE');
    assert.equal(
      technician.availability[0].startAt.toISOString(),
      base.availability[0].startAt.toISOString(),
    );
    assert.deepEqual(technician.qualifications, ['HVAC-L2']);
  });

  it('deactivates once and prevents future availability', () => {
    const technician = Technician.register(base);
    technician.deactivate();
    assert.equal(technician.status, 'inactive');
    assert.equal(
      technician.isAvailable(
        new Date('2026-12-28T10:00:00.000Z'),
        new Date('2026-12-28T11:00:00.000Z'),
      ),
      false,
    );
    assert.throws(() => technician.deactivate(), TechnicianValidationError);
  });
});
