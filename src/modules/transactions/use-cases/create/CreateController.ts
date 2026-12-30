import { Request, Response } from "express";
import { BaseController } from "../../../../shared/infrastructure/http/models/BaseController";
import { DecodedExpressRequest } from "../../../../shared/infrastructure/http/models/DecodedExpressRequest";
import { TextUtils } from "../../../../shared/utils/TextUtils";
import { isValidUuid } from "../../../../shared/utils/UuidUtils";
import { CreateDTO } from "../../dtos";
import { CreateUseCase } from "./CreateUseCase";
import { CreateErrors } from "./CreateErrors";
import { billSplitService } from "../../services/BillSplitService";

export class CreateController extends BaseController {

  private useCase: CreateUseCase;

  constructor(useCase: CreateUseCase) {
    super();
    this.useCase = useCase;
  }


  async executeImpl(req: DecodedExpressRequest, res: Response): Promise<void | any> {
    const { id } = req.decoded;
    if (req.body.id !== undefined && req.body.id !== null && !isValidUuid(req.body.id)) {
      return this.clientError(res, 'Invalid UUID provided for transaction id');
    }
    if (req.body.entryId !== undefined && req.body.entryId !== null && !isValidUuid(req.body.entryId)) {
      return this.clientError(res, 'Invalid UUID provided for entryId');
    }
    if (Array.isArray(req.body.entries)) {
      for (const entry of req.body.entries) {
        if (entry?.id !== undefined && entry?.id !== null && !isValidUuid(entry.id)) {
          return this.clientError(res, 'Invalid UUID provided for transaction entry id');
        }
      }
    }
    const dto: CreateDTO = {
      ...req.body,
      id: req.body.id || undefined,
      entryId: req.body.entryId || undefined,
      description: TextUtils.sanitize(req.body.description),
      userId: id,
    }
    try {
      if (Array.isArray(dto.splits) && dto.splits.length > 0) {
        const splitValidationError = await billSplitService.validateSplits(
          id,
          Number(dto.amount),
          dto.splits
        );
        if (splitValidationError) {
          return this.clientError(res, splitValidationError);
        }
      }

      const result = await this.useCase.execute(dto);

      if (result.isLeft()) {
        const error = result.value;

        switch (error.constructor) {
          case CreateErrors.ExceedsEnvelopeBudget:
            return this.conflict(res, error.getErrorValue().message);
          default:
            return this.fail(res, error.getErrorValue().message);
        }

      } else {
        if (Array.isArray(dto.splits) && dto.splits.length > 0) {
          const createdTx = result.value.getValue();
          await billSplitService.createSplitsForTransaction({
            ownerUserId: id,
            ownerEnvelopeId: createdTx.envelopeId.value,
            ownerTransactionId: createdTx.id.toString(),
            description: createdTx.description.value,
            totalAmount: Number(createdTx.amount.value),
            date: createdTx.date,
            referenceYear: createdTx.referenceYear,
            referenceMonth: createdTx.referenceMonth,
            splits: dto.splits,
          });
        }
        return this.ok(res);
      }

    } catch (err) {
      return this.fail(res, err as string | Error)
    }

  }

}