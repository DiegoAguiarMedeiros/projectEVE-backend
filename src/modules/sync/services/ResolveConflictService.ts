import models from '../../../shared/infrastructure/database/sequelize/models';
import { socketService } from '../../../shared/infrastructure/services/SocketService';
import { ResolveConflictRequestDTO, SyncAction, SyncConflictDTO, SyncEntityType } from '../dtos';
import { executeDomainOperation } from './DomainUseCaseExecutor';
import { loadRemoteSnapshot, mapConflictToDTO } from './EntitySnapshotMapper';

export interface ResolveResult {
  ok: boolean;
  statusCode: number;
  message?: string;
  conflict?: SyncConflictDTO;
  updatedSnapshot?: Record<string, any> | null;
}

export class ResolveConflictService {
  async resolve(
    userId: string,
    conflictId: string,
    body: ResolveConflictRequestDTO
  ): Promise<ResolveResult> {
    const row = await models.SyncConflicts.findOne({
      where: { id: conflictId, user_id: userId },
    });

    if (!row) {
      return { ok: false, statusCode: 404, message: 'sync.errors.conflict_not_found' };
    }

    const plain = row.get ? row.get({ plain: true }) : row;
    if (plain.status === 'RESOLVED') {
      return { ok: true, statusCode: 200, conflict: mapConflictToDTO(row) };
    }

    const entityType = plain.entity_type as SyncEntityType;
    const entityId = String(plain.entity_id);
    const originalAction = plain.action as SyncAction;
    const resolution = body.resolution;

    if (!['KEEP_LOCAL', 'KEEP_REMOTE', 'CUSTOM_MERGE'].includes(resolution)) {
      return { ok: false, statusCode: 400, message: 'sync.errors.invalid_resolution' };
    }

    let updatedSnapshot: Record<string, any> | null = null;

    if (resolution !== 'KEEP_REMOTE') {
      const currentRemote = await loadRemoteSnapshot(models, userId, entityType, entityId);
      const chosenPayload: Record<string, any> =
        resolution === 'CUSTOM_MERGE'
          ? {
              ...(plain.remote_snapshot || {}),
              ...(plain.auto_merged_snapshot || {}),
              ...(body.customPayload || {}),
            }
          : { ...(plain.local_snapshot || {}) };

      if (entityType === 'transactions') {
        const hasExplicitCustomEntries =
          resolution === 'CUSTOM_MERGE' &&
          Array.isArray(body.customPayload?.entries) &&
          body.customPayload.entries.length > 0;
        if (!hasExplicitCustomEntries) {
          delete chosenPayload.entries;
        }
      }

      let execAction: SyncAction;
      if (resolution === 'KEEP_LOCAL' && originalAction === 'DELETE') {
        execAction = 'DELETE';
      } else if (!currentRemote.snapshot) {
        execAction = 'CREATE';
      } else if (originalAction === 'PATCH_STATUS' && resolution === 'KEEP_LOCAL') {
        execAction = 'UPDATE';
      } else {
        execAction = 'UPDATE';
      }

      const execRes = await executeDomainOperation(
        userId,
        entityType,
        entityId,
        execAction,
        execAction === 'DELETE' ? null : chosenPayload,
        chosenPayload?.transactionId
      );

      if (!execRes.ok) {
        return {
          ok: false,
          statusCode: 409,
          message: execRes.errorCode || 'sync.errors.resolve_failed',
        };
      }

      if (execAction !== 'DELETE') {
        const refreshed = await loadRemoteSnapshot(models, userId, entityType, entityId);
        updatedSnapshot = refreshed.snapshot;
      }
    } else {
      const refreshed = await loadRemoteSnapshot(models, userId, entityType, entityId);
      updatedSnapshot = refreshed.snapshot;
    }

    await row.update({
      status: 'RESOLVED',
      resolution,
      resolved_at: new Date(),
    });

    const resolvedDTO = mapConflictToDTO(row);

    socketService.emitToUser(userId, 'sync:conflict:resolved', {
      conflictId: resolvedDTO.id,
      entityType: resolvedDTO.entityType,
      entityId: resolvedDTO.entityId,
      resolution,
      updatedSnapshot,
      timestamp: Date.now(),
    });

    socketService.emitToUser(userId, 'sync:invalidate', {
      resource: resolvedDTO.entityType,
      method: 'POST',
      keys: [
        [resolvedDTO.entityType],
        ['transactions'],
        ['envelopes'],
        ['upcoming-pending'],
        ['debts'],
        ['debts-summary'],
        ['goals'],
        ['incomes'],
        ['incomes-total'],
        ['processed-incomes'],
        ['processed-incomes-month'],
        ['processed-incomes-total'],
        ['credit-cards'],
        ['fixed-expenses'],
        ['graph-analytics-current-envelopes'],
        ['graph-analytics-envelopes-month-overview'],
      ],
      timestamp: Date.now(),
    });

    return { ok: true, statusCode: 200, conflict: resolvedDTO, updatedSnapshot };
  }
}

export const resolveConflictService = new ResolveConflictService();
