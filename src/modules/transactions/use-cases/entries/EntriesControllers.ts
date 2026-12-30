import { Response } from "express";
import { BaseController } from "../../../../shared/infrastructure/http/models/BaseController";
import { DecodedExpressRequest } from "../../../../shared/infrastructure/http/models/DecodedExpressRequest";
import { TextUtils } from "../../../../shared/utils/TextUtils";
import { isValidUuid } from "../../../../shared/utils/UuidUtils";
import { AddEntryUseCase } from "./AddEntryUseCase";
import { DeleteEntryUseCase } from "./DeleteEntryUseCase";
import { EntriesErrors } from "./EntriesErrors";
import { UpdateEntryStatusUseCase } from "./UpdateEntryStatusUseCase";
import { UpdateEntryUseCase } from "./UpdateEntryUseCase";

export class AddEntryController extends BaseController {
  constructor(private useCase: AddEntryUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<void | any> {
    const { id: userId } = req.decoded;
    const transactionId = String(req.params.id);
    if (req.body.id !== undefined && req.body.id !== null && !isValidUuid(req.body.id)) {
      return this.clientError(res, 'Invalid UUID provided for entry id');
    }
    try {
      const result = await this.useCase.execute({
        id: req.body.id || undefined,
        transactionId,
        userId,
        amount: req.body.amount,
        date: req.body.date,
        note: req.body.note ? TextUtils.sanitize(req.body.note) : undefined,
        status: req.body.status,
        paymentMethod: req.body.paymentMethod,
        creditCardId: req.body.creditCardId,
      });

      if (result.isLeft()) {
        const error = result.value;
        switch (error.constructor) {
          case EntriesErrors.TransactionNotFound:
            return this.notFound(res, error.getErrorValue().message);
          case EntriesErrors.InvalidEntry:
            return this.clientError(res, error.getErrorValue().message);
          case EntriesErrors.ExceedsEnvelopeBudget:
            return this.conflict(res, error.getErrorValue().message);
          default:
            return this.fail(res, error.getErrorValue().message);
        }
      }

      return this.ok(res, result.value.getValue());
    } catch (err) {
      return this.fail(res, err as string | Error);
    }
  }
}

export class UpdateEntryController extends BaseController {
  constructor(private useCase: UpdateEntryUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<void | any> {
    const { id: userId } = req.decoded;
    const transactionId = String(req.params.id);
    const entryId = String(req.params.entryId);
    try {
      const result = await this.useCase.execute({
        transactionId,
        entryId,
        userId,
        amount: req.body.amount,
        date: req.body.date,
        note: req.body.note !== undefined ? TextUtils.sanitize(req.body.note) : undefined,
        status: req.body.status,
        paymentMethod: req.body.paymentMethod,
        creditCardId: req.body.creditCardId,
      });

      if (result.isLeft()) {
        const error = result.value;
        switch (error.constructor) {
          case EntriesErrors.TransactionNotFound:
          case EntriesErrors.EntryNotFound:
            return this.notFound(res, error.getErrorValue().message);
          case EntriesErrors.InvalidEntry:
            return this.clientError(res, error.getErrorValue().message);
          case EntriesErrors.ExceedsEnvelopeBudget:
            return this.conflict(res, error.getErrorValue().message);
          default:
            return this.fail(res, error.getErrorValue().message);
        }
      }

      return this.ok(res);
    } catch (err) {
      return this.fail(res, err as string | Error);
    }
  }
}

export class UpdateEntryStatusController extends BaseController {
  constructor(private useCase: UpdateEntryStatusUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<void | any> {
    const { id: userId } = req.decoded;
    const transactionId = String(req.params.id);
    const entryId = String(req.params.entryId);
    try {
      const result = await this.useCase.execute({
        transactionId,
        entryId,
        userId,
        status: req.body.status,
      });

      if (result.isLeft()) {
        const error = result.value;
        switch (error.constructor) {
          case EntriesErrors.TransactionNotFound:
          case EntriesErrors.EntryNotFound:
            return this.notFound(res, error.getErrorValue().message);
          case EntriesErrors.ExceedsEnvelopeBudget:
            return this.conflict(res, error.getErrorValue().message);
          default:
            return this.fail(res, error.getErrorValue().message);
        }
      }

      return this.ok(res);
    } catch (err) {
      return this.fail(res, err as string | Error);
    }
  }
}

export class DeleteEntryController extends BaseController {
  constructor(private useCase: DeleteEntryUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<void | any> {
    const { id: userId } = req.decoded;
    const transactionId = String(req.params.id);
    const entryId = String(req.params.entryId);
    try {
      const result = await this.useCase.execute({
        transactionId,
        entryId,
        userId,
      });

      if (result.isLeft()) {
        const error = result.value;
        switch (error.constructor) {
          case EntriesErrors.TransactionNotFound:
          case EntriesErrors.EntryNotFound:
            return this.notFound(res, error.getErrorValue().message);
          default:
            return this.fail(res, error.getErrorValue().message);
        }
      }

      return this.ok(res);
    } catch (err) {
      return this.fail(res, err as string | Error);
    }
  }
}
