import { computeThreeWayMerge } from '../domain/ThreeWayMerge';

describe('ThreeWayMerge (Git-style)', () => {
  const baseTx = {
    id: '11111111-1111-4111-8111-111111111111',
    description: 'Supermercado',
    amount: 100,
    date: '2026-12-15',
    referenceYear: 2026,
    referenceMonth: 12,
    type: 'Debit',
    status: 'transaction.status.pending',
    paymentMethod: 'envelope.transaction.payment_method.Cash',
    creditCardId: null,
    envelopeId: '22222222-2222-4222-8222-222222222222',
    version: 1,
  };

  it('returns FAST_FORWARD when remote version matches baseVersion', () => {
    const result = computeThreeWayMerge({
      entityType: 'transactions',
      action: 'UPDATE',
      baseVersion: 1,
      remoteVersion: 1,
      baseSnapshot: baseTx,
      localSnapshot: { ...baseTx, description: 'Supermercado Extra', amount: 150 },
      remoteSnapshot: baseTx,
    });

    expect(result.outcome).toBe('FAST_FORWARD');
    expect(result.conflictingFields).toEqual([]);
    expect(result.mergedSnapshot?.description).toBe('Supermercado Extra');
    expect(result.mergedSnapshot?.amount).toBe(150);
  });

  it('returns AUTO_MERGED when local and remote changed disjoint fields', () => {
    const result = computeThreeWayMerge({
      entityType: 'transactions',
      action: 'UPDATE',
      baseVersion: 1,
      remoteVersion: 2,
      baseSnapshot: baseTx,
      localSnapshot: { ...baseTx, description: 'Supermercado Dia' },
      remoteSnapshot: {
        ...baseTx,
        paymentMethod: 'envelope.transaction.payment_method.Pix',
        version: 2,
      },
    });

    expect(result.outcome).toBe('AUTO_MERGED');
    expect(result.conflictingFields).toEqual([]);
    expect(result.mergedSnapshot?.description).toBe('Supermercado Dia');
    expect(result.mergedSnapshot?.paymentMethod).toBe(
      'envelope.transaction.payment_method.Pix'
    );
  });

  it('returns AUTO_MERGED when both sides changed the same field to the same value', () => {
    const result = computeThreeWayMerge({
      entityType: 'transactions',
      action: 'UPDATE',
      baseVersion: 1,
      remoteVersion: 2,
      baseSnapshot: baseTx,
      localSnapshot: { ...baseTx, amount: 180 },
      remoteSnapshot: { ...baseTx, amount: '180.00', version: 2 },
    });

    expect(result.outcome).toBe('AUTO_MERGED');
    expect(result.conflictingFields).toEqual([]);
  });

  it('does NOT trigger false conflict for Sequelize DECIMAL string vs number', () => {
    const result = computeThreeWayMerge({
      entityType: 'transactions',
      action: 'UPDATE',
      baseVersion: 1,
      remoteVersion: 2,
      baseSnapshot: { ...baseTx, amount: 100 },
      localSnapshot: { ...baseTx, description: 'Feira', amount: 100 },
      remoteSnapshot: { ...baseTx, amount: '100.00', date: '2026-12-15T12:00:00.000Z', version: 2 },
    });

    expect(result.outcome).toBe('FAST_FORWARD');
    expect(result.conflictingFields).toEqual([]);
    expect(result.remoteChangedFields).toEqual([]);
    expect(result.mergedSnapshot?.description).toBe('Feira');
  });

  it('returns FIELD_COLLISION conflict when both sides changed amount differently', () => {
    const result = computeThreeWayMerge({
      entityType: 'transactions',
      action: 'UPDATE',
      baseVersion: 1,
      remoteVersion: 2,
      baseSnapshot: baseTx,
      localSnapshot: { ...baseTx, amount: 150 },
      remoteSnapshot: { ...baseTx, amount: 120, version: 2 },
    });

    expect(result.outcome).toBe('CONFLICT');
    expect(result.conflictKind).toBe('FIELD_COLLISION');
    expect(result.conflictingFields).toEqual(['amount']);
  });

  it('returns MODIFY_DELETE conflict when edited offline but deleted on server', () => {
    const result = computeThreeWayMerge({
      entityType: 'transactions',
      action: 'UPDATE',
      baseVersion: 1,
      remoteVersion: null,
      baseSnapshot: baseTx,
      localSnapshot: { ...baseTx, amount: 200 },
      remoteSnapshot: null,
    });

    expect(result.outcome).toBe('CONFLICT');
    expect(result.conflictKind).toBe('MODIFY_DELETE');
  });

  it('returns DELETE_MODIFY conflict when deleted offline but modified on server', () => {
    const result = computeThreeWayMerge({
      entityType: 'transactions',
      action: 'DELETE',
      baseVersion: 1,
      remoteVersion: 2,
      baseSnapshot: baseTx,
      localSnapshot: null,
      remoteSnapshot: { ...baseTx, description: 'Atualizado na Web', version: 2 },
    });

    expect(result.outcome).toBe('CONFLICT');
    expect(result.conflictKind).toBe('DELETE_MODIFY');
  });

  it('fast-forwards DELETE when already deleted on server (idempotent)', () => {
    const result = computeThreeWayMerge({
      entityType: 'transactions',
      action: 'DELETE',
      baseVersion: 1,
      remoteVersion: null,
      baseSnapshot: baseTx,
      localSnapshot: null,
      remoteSnapshot: null,
    });

    expect(result.outcome).toBe('FAST_FORWARD');
  });
});
