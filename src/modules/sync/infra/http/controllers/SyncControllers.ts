import { Response } from 'express';
import { BaseController } from '../../../../../shared/infrastructure/http/models/BaseController';
import { DecodedExpressRequest } from '../../../../../shared/infrastructure/http/models/DecodedExpressRequest';
import { isValidUuid } from '../../../../../shared/utils/UuidUtils';
import { SyncPushOperation } from '../../../dtos';
import { syncExecutionService } from '../../../services/SyncExecutionService';
import { resolveConflictService } from '../../../services/ResolveConflictService';

export class PushSyncController extends BaseController {
  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: userId } = req.decoded;
    const operations = req.body?.operations as SyncPushOperation[];

    if (!Array.isArray(operations)) {
      return this.clientError(res, 'operations must be an array');
    }

    for (const op of operations) {
      if (!op?.opId || !op?.entityType || !op?.entityId || !op?.action) {
        return this.clientError(res, 'Each sync operation requires opId, entityType, entityId, and action');
      }
      if (!isValidUuid(op.entityId)) {
        return this.clientError(res, `Invalid UUID for entityId: ${op.entityId}`);
      }
    }

    try {
      const outcome = await syncExecutionService.processPushBatch(userId, operations);
      return this.ok(res, outcome);
    } catch (err) {
      return this.fail(res, err as string | Error);
    }
  }
}

export class GetOpenConflictsController extends BaseController {
  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: userId } = req.decoded;
    try {
      const conflicts = await syncExecutionService.getOpenConflicts(userId);
      return this.ok(res, { conflicts });
    } catch (err) {
      return this.fail(res, err as string | Error);
    }
  }
}

export class ResolveConflictController extends BaseController {
  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: userId } = req.decoded;
    const conflictId = String(req.params.id);

    if (!isValidUuid(conflictId)) {
      return this.clientError(res, 'Invalid conflict id UUID');
    }

    try {
      const result = await resolveConflictService.resolve(userId, conflictId, {
        resolution: req.body?.resolution,
        customPayload: req.body?.customPayload,
      });

      if (!result.ok) {
        return res.status(result.statusCode).json({ message: result.message });
      }

      return this.ok(res, {
        conflict: result.conflict,
        updatedSnapshot: result.updatedSnapshot,
      });
    } catch (err) {
      return this.fail(res, err as string | Error);
    }
  }
}

export const pushSyncController = new PushSyncController();
export const getOpenConflictsController = new GetOpenConflictsController();
export const resolveConflictController = new ResolveConflictController();
