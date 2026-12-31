jest.mock('../../../shared/infrastructure/database/sequelize/models', () => ({
  __esModule: true,
  default: {
    SyncConflicts: {
      findOne: jest.fn(),
    },
  },
}));

jest.mock('../../../shared/infrastructure/services/SocketService', () => ({
  socketService: {
    emitToUser: jest.fn(),
  },
}));

jest.mock('../services/DomainUseCaseExecutor', () => ({
  executeDomainOperation: jest.fn(),
}));

jest.mock('../services/EntitySnapshotMapper', () => ({
  loadRemoteSnapshot: jest.fn(),
  mapConflictToDTO: jest.fn(),
}));

import models from '../../../shared/infrastructure/database/sequelize/models';
import { executeDomainOperation } from '../services/DomainUseCaseExecutor';
import { loadRemoteSnapshot, mapConflictToDTO } from '../services/EntitySnapshotMapper';
import { ResolveConflictService } from '../services/ResolveConflictService';

describe('ResolveConflictService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('preserves auto-merged remote amount + local status and strips stale entries on CUSTOM_MERGE', async () => {
    const updateMock = jest.fn().mockResolvedValue(undefined);
    const conflictRow = {
      id: 'conflict-1',
      user_id: 'user-1',
      entity_type: 'transactions',
      entity_id: 'tx-1',
      action: 'PATCH_STATUS',
      status: 'OPEN',
      base_snapshot: {
        description: 'teste',
        amount: 100,
        status: 'transaction.status.overdue',
      },
      remote_snapshot: {
        description: 'teste',
        amount: 800,
        status: 'transaction.status.pending',
      },
      local_snapshot: {
        description: 'teste',
        amount: 100,
        status: 'transaction.status.completed',
        entries: [
          {
            id: 'entry-1',
            amount: 100,
            status: 'transaction.status.overdue',
          },
        ],
      },
      auto_merged_snapshot: {
        description: 'teste',
        amount: 800,
        status: 'transaction.status.completed',
      },
      update: updateMock,
      get: function () {
        return this;
      },
    };

    (models.SyncConflicts.findOne as jest.Mock).mockResolvedValue(conflictRow);
    (loadRemoteSnapshot as jest.Mock).mockResolvedValue({
      snapshot: { id: 'tx-1', amount: 800, status: 'transaction.status.completed' },
      version: 2,
    });
    (executeDomainOperation as jest.Mock).mockResolvedValue({ ok: true });
    (mapConflictToDTO as jest.Mock).mockReturnValue({
      id: 'conflict-1',
      entityType: 'transactions',
      entityId: 'tx-1',
      status: 'RESOLVED',
    });

    const service = new ResolveConflictService();
    const res = await service.resolve('user-1', 'conflict-1', {
      resolution: 'CUSTOM_MERGE',
      customPayload: {
        description: 'teste',
        amount: 800,
        status: 'transaction.status.completed',
      },
    });

    expect(res.ok).toBe(true);
    expect(executeDomainOperation).toHaveBeenCalledTimes(1);
    const [, , , execAction, passedPayload] = (executeDomainOperation as jest.Mock).mock.calls[0];
    expect(execAction).toBe('UPDATE');
    expect(passedPayload.amount).toBe(800);
    expect(passedPayload.status).toBe('transaction.status.completed');
    expect(passedPayload.entries).toBeUndefined();
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'RESOLVED', resolution: 'CUSTOM_MERGE' })
    );
  });

  it('strips stale entries on KEEP_LOCAL for transactions as well', async () => {
    const updateMock = jest.fn().mockResolvedValue(undefined);
    const conflictRow = {
      id: 'conflict-2',
      user_id: 'user-1',
      entity_type: 'transactions',
      entity_id: 'tx-2',
      action: 'PATCH_STATUS',
      status: 'OPEN',
      remote_snapshot: { amount: 100, status: 'transaction.status.overdue' },
      local_snapshot: {
        amount: 100,
        status: 'transaction.status.completed',
        entries: [{ id: 'entry-2', amount: 100, status: 'transaction.status.overdue' }],
      },
      auto_merged_snapshot: null,
      update: updateMock,
      get: function () {
        return this;
      },
    };

    (models.SyncConflicts.findOne as jest.Mock).mockResolvedValue(conflictRow);
    (loadRemoteSnapshot as jest.Mock).mockResolvedValue({
      snapshot: { id: 'tx-2', amount: 100, status: 'transaction.status.completed' },
      version: 2,
    });
    (executeDomainOperation as jest.Mock).mockResolvedValue({ ok: true });
    (mapConflictToDTO as jest.Mock).mockReturnValue({
      id: 'conflict-2',
      entityType: 'transactions',
      entityId: 'tx-2',
      status: 'RESOLVED',
    });

    const service = new ResolveConflictService();
    const res = await service.resolve('user-1', 'conflict-2', {
      resolution: 'KEEP_LOCAL',
    });

    expect(res.ok).toBe(true);
    const [, , , , passedPayload] = (executeDomainOperation as jest.Mock).mock.calls[0];
    expect(passedPayload.status).toBe('transaction.status.completed');
    expect(passedPayload.entries).toBeUndefined();
  });
});
