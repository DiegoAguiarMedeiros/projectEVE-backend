import models from '../../../shared/infrastructure/database/sequelize/models';
import { socketService } from '../../../shared/infrastructure/services/SocketService';
import { computeThreeWayMerge } from '../domain/ThreeWayMerge';
import {
  ConflictKind,
  SyncConflictDTO,
  SyncEntityType,
  SyncPushOperation,
  SyncPushResultItem,
} from '../dtos';
import { executeDomainOperation } from './DomainUseCaseExecutor';
import { loadRemoteSnapshot, mapConflictToDTO } from './EntitySnapshotMapper';

const ENTITY_PRIORITY: Record<SyncEntityType, number> = {
  envelopes: 1,
  'credit-cards': 2,
  incomes: 3,
  'fixed-expenses': 4,
  goals: 5,
  debts: 6,
  'processed-incomes': 7,
  transactions: 8,
  'transaction-entries': 9,
};

const RESOURCE_KEYS: Record<SyncEntityType, string[][]> = {
  transactions: [
    ['transactions'],
    ['envelopes'],
    ['upcoming-pending'],
    ['debts'],
    ['goals'],
    ['graph-analytics-current-envelopes'],
    ['graph-analytics-envelopes-month-overview'],
    ['graph-analytics-envelopes-by-year'],
  ],
  'transaction-entries': [
    ['transactions'],
    ['envelopes'],
    ['upcoming-pending'],
    ['debts'],
    ['graph-analytics-current-envelopes'],
    ['graph-analytics-envelopes-month-overview'],
  ],
  envelopes: [
    ['envelopes'],
    ['transactions'],
    ['processed-incomes'],
    ['goals'],
    ['graph-analytics-current-envelopes'],
  ],
  'credit-cards': [['credit-cards'], ['transactions']],
  incomes: [['incomes'], ['incomes-total'], ['envelopes']],
  'fixed-expenses': [['fixed-expenses'], ['envelopes']],
  goals: [['goals'], ['goals-cumulative'], ['envelopes']],
  debts: [['debts'], ['debts-summary'], ['envelopes'], ['transactions']],
  'processed-incomes': [
    ['processed-incomes'],
    ['processed-incomes-month'],
    ['processed-incomes-total'],
    ['envelopes'],
    ['transactions'],
    ['debts'],
  ],
};

function sortOperations(ops: SyncPushOperation[]): SyncPushOperation[] {
  return [...ops].sort((a, b) => {
    const pDiff = (ENTITY_PRIORITY[a.entityType] ?? 99) - (ENTITY_PRIORITY[b.entityType] ?? 99);
    if (pDiff !== 0) return pDiff;
    return (a.clientTimestamp ?? 0) - (b.clientTimestamp ?? 0);
  });
}

async function upsertOpenConflict(params: {
  userId: string;
  op: SyncPushOperation;
  conflictKind: ConflictKind;
  remoteVersion: number | null;
  remoteSnapshot: Record<string, any> | null;
  autoMergedSnapshot: Record<string, any> | null;
  conflictingFields: string[];
  errorCode: string | null;
}): Promise<SyncConflictDTO> {
  const {
    userId,
    op,
    conflictKind,
    remoteVersion,
    remoteSnapshot,
    autoMergedSnapshot,
    conflictingFields,
    errorCode,
  } = params;

  const existing = await models.SyncConflicts.findOne({
    where: {
      user_id: userId,
      entity_type: op.entityType,
      entity_id: op.entityId,
      status: 'OPEN',
    },
  });

  if (existing) {
    await existing.update({
      op_id: op.opId,
      action: op.action,
      conflict_kind: conflictKind,
      base_version: op.baseVersion ?? null,
      remote_version: remoteVersion,
      base_snapshot: op.baseSnapshot ?? null,
      local_snapshot: op.payload ?? null,
      remote_snapshot: remoteSnapshot,
      auto_merged_snapshot: autoMergedSnapshot,
      conflicting_fields: conflictingFields,
      error_code: errorCode,
    });
    return mapConflictToDTO(existing);
  }

  const created = await models.SyncConflicts.create({
    user_id: userId,
    op_id: op.opId,
    entity_type: op.entityType,
    entity_id: op.entityId,
    action: op.action,
    conflict_kind: conflictKind,
    base_version: op.baseVersion ?? null,
    remote_version: remoteVersion,
    base_snapshot: op.baseSnapshot ?? null,
    local_snapshot: op.payload ?? null,
    remote_snapshot: remoteSnapshot,
    auto_merged_snapshot: autoMergedSnapshot,
    conflicting_fields: conflictingFields,
    error_code: errorCode,
    status: 'OPEN',
  });
  return mapConflictToDTO(created);
}

export class SyncExecutionService {
  async processPushBatch(
    userId: string,
    operations: SyncPushOperation[]
  ): Promise<{ results: SyncPushResultItem[]; openConflicts: SyncConflictDTO[] }> {
    const orderedOps = sortOperations(operations);
    const results: SyncPushResultItem[] = [];
    const conflictedEntityIds = new Set<string>();
    const invalidatedKeySet = new Set<string>();
    const invalidatedKeys: string[][] = [];
    const detectedConflicts: SyncConflictDTO[] = [];

    const addInvalidationKeys = (entityType: SyncEntityType) => {
      const keys = RESOURCE_KEYS[entityType] || [[entityType]];
      for (const k of keys) {
        const sig = JSON.stringify(k);
        if (!invalidatedKeySet.has(sig)) {
          invalidatedKeySet.add(sig);
          invalidatedKeys.push(k);
        }
      }
    };

    for (const op of orderedOps) {
      // Check if parent or dependency is currently in conflict
      const parentId =
        op.parentEntityId ||
        op.payload?.envelopeId ||
        op.payload?.creditCardId ||
        op.payload?.transactionId;
      if (parentId && conflictedEntityIds.has(String(parentId))) {
        const conflict = await upsertOpenConflict({
          userId,
          op,
          conflictKind: 'DOMAIN_RULE',
          remoteVersion: null,
          remoteSnapshot: null,
          autoMergedSnapshot: op.payload ?? null,
          conflictingFields: [],
          errorCode: 'sync.errors.parent_in_conflict',
        });
        conflictedEntityIds.add(op.entityId);
        detectedConflicts.push(conflict);
        results.push({
          opId: op.opId,
          entityType: op.entityType,
          entityId: op.entityId,
          status: 'CONFLICT',
          conflictId: conflict.id,
          errorCode: 'sync.errors.parent_in_conflict',
        });
        continue;
      }

      // Check existing remote state in PostgreSQL
      const remoteState = await loadRemoteSnapshot(models, userId, op.entityType, op.entityId);

      // Handle CREATE idempotency
      if (op.action === 'CREATE') {
        if (remoteState.snapshot) {
          // Already created (safe idempotent retry)
          results.push({
            opId: op.opId,
            entityType: op.entityType,
            entityId: op.entityId,
            status: 'APPLIED',
            version: remoteState.version ?? 1,
            mergedSnapshot: remoteState.snapshot,
          });
          addInvalidationKeys(op.entityType);
          continue;
        }

        const execRes = await executeDomainOperation(
          userId,
          op.entityType,
          op.entityId,
          'CREATE',
          op.payload,
          op.parentEntityId
        );

        if (!execRes.ok) {
          const conflict = await upsertOpenConflict({
            userId,
            op,
            conflictKind: 'DOMAIN_RULE',
            remoteVersion: null,
            remoteSnapshot: null,
            autoMergedSnapshot: op.payload ?? null,
            conflictingFields: op.payload?.amount !== undefined ? ['amount'] : [],
            errorCode: execRes.errorCode ?? 'errors.unexpected',
          });
          conflictedEntityIds.add(op.entityId);
          detectedConflicts.push(conflict);
          results.push({
            opId: op.opId,
            entityType: op.entityType,
            entityId: op.entityId,
            status: 'CONFLICT',
            conflictId: conflict.id,
            errorCode: execRes.errorCode,
          });
          continue;
        }

        const afterCreate = await loadRemoteSnapshot(models, userId, op.entityType, op.entityId);
        results.push({
          opId: op.opId,
          entityType: op.entityType,
          entityId: op.entityId,
          status: 'APPLIED',
          version: afterCreate.version ?? 1,
          mergedSnapshot: afterCreate.snapshot,
        });
        addInvalidationKeys(op.entityType);
        continue;
      }

      // Compute Git-style 3-way merge for UPDATE / PATCH_STATUS / DELETE
      const merge = computeThreeWayMerge({
        entityType: op.entityType,
        action: op.action,
        baseVersion: op.baseVersion,
        remoteVersion: remoteState.version,
        baseSnapshot: op.baseSnapshot,
        localSnapshot: op.payload,
        remoteSnapshot: remoteState.snapshot,
      });

      if (merge.outcome === 'CONFLICT') {
        const conflict = await upsertOpenConflict({
          userId,
          op,
          conflictKind: merge.conflictKind || 'FIELD_COLLISION',
          remoteVersion: remoteState.version,
          remoteSnapshot: remoteState.snapshot,
          autoMergedSnapshot: merge.mergedSnapshot,
          conflictingFields: merge.conflictingFields,
          errorCode: null,
        });
        conflictedEntityIds.add(op.entityId);
        detectedConflicts.push(conflict);
        results.push({
          opId: op.opId,
          entityType: op.entityType,
          entityId: op.entityId,
          status: 'CONFLICT',
          conflictId: conflict.id,
        });
        continue;
      }

      // Idempotent DELETE when already deleted on server
      if (op.action === 'DELETE' && !remoteState.snapshot) {
        results.push({
          opId: op.opId,
          entityType: op.entityType,
          entityId: op.entityId,
          status: 'APPLIED',
          version: remoteState.version ?? undefined,
          mergedSnapshot: null,
        });
        addInvalidationKeys(op.entityType);
        continue;
      }

      const payloadToApply =
        op.action === 'DELETE'
          ? null
          : merge.mergedSnapshot ?? op.payload ?? null;

      const effectiveAction =
        merge.outcome === 'AUTO_MERGED' && op.action === 'PATCH_STATUS'
          ? 'UPDATE'
          : op.action;

      const execRes = await executeDomainOperation(
        userId,
        op.entityType,
        op.entityId,
        effectiveAction,
        payloadToApply,
        op.parentEntityId
      );

      if (!execRes.ok) {
        const conflict = await upsertOpenConflict({
          userId,
          op,
          conflictKind: 'DOMAIN_RULE',
          remoteVersion: remoteState.version,
          remoteSnapshot: remoteState.snapshot,
          autoMergedSnapshot: payloadToApply,
          conflictingFields: merge.localChangedFields.length > 0 ? merge.localChangedFields : ['amount'],
          errorCode: execRes.errorCode ?? 'errors.unexpected',
        });
        conflictedEntityIds.add(op.entityId);
        detectedConflicts.push(conflict);
        results.push({
          opId: op.opId,
          entityType: op.entityType,
          entityId: op.entityId,
          status: 'CONFLICT',
          conflictId: conflict.id,
          errorCode: execRes.errorCode,
        });
        continue;
      }

      const afterApply =
        op.action === 'DELETE'
          ? { snapshot: null, version: null }
          : await loadRemoteSnapshot(models, userId, op.entityType, op.entityId);

      results.push({
        opId: op.opId,
        entityType: op.entityType,
        entityId: op.entityId,
        status: merge.outcome === 'AUTO_MERGED' ? 'AUTO_MERGED' : 'APPLIED',
        version: afterApply.version ?? undefined,
        mergedSnapshot: afterApply.snapshot,
      });
      addInvalidationKeys(op.entityType);
    }

    if (invalidatedKeys.length > 0) {
      socketService.emitToUser(userId, 'sync:invalidate', {
        resource: 'sync',
        method: 'POST',
        keys: invalidatedKeys,
        timestamp: Date.now(),
      });
    }

    const allOpenRows = await models.SyncConflicts.findAll({
      where: { user_id: userId, status: 'OPEN' },
      order: [['created_at', 'DESC']],
    });
    const openConflicts = allOpenRows.map(mapConflictToDTO);

    if (detectedConflicts.length > 0) {
      socketService.emitToUser(userId, 'sync:conflict:detected', {
        conflicts: openConflicts,
        timestamp: Date.now(),
      });
    }

    return { results, openConflicts };
  }

  async getOpenConflicts(userId: string): Promise<SyncConflictDTO[]> {
    const rows = await models.SyncConflicts.findAll({
      where: { user_id: userId, status: 'OPEN' },
      order: [['created_at', 'DESC']],
    });
    return rows.map(mapConflictToDTO);
  }
}

export const syncExecutionService = new SyncExecutionService();
