import { Request, Response } from "express";
import { TextUtils } from "../../../../shared/utils/TextUtils";
import { isValidUuid } from "../../../../shared/utils/UuidUtils";
import { BaseController } from "../../../../shared/infrastructure/http/models/BaseController";
import { DecodedExpressRequest } from "../../../../shared/infrastructure/http/models/DecodedExpressRequest";
import { CreateUseCase } from "./CreateUseCase";
import { CreateErrors } from "./CreateErrors";
import { CreateDTO } from "../../dtos";

export class CreateController extends BaseController {

  private useCase: CreateUseCase;

  constructor(useCase: CreateUseCase) {
    super();
    this.useCase = useCase;
  }


  async executeImpl(req: DecodedExpressRequest, res: Response): Promise<void | any> {
    const { id } = req.decoded;
    if (req.body.id !== undefined && req.body.id !== null && !isValidUuid(req.body.id)) {
      return this.clientError(res, 'Invalid UUID provided for debt id');
    }
    const dto: CreateDTO = {
      id: req.body.id || undefined,
      userId: id,
      description: TextUtils.sanitize(req.body.description),
      envelopeId: req.body.envelopeId,
      amount: req.body.amount,
      installmentsTotal: req.body.installmentsTotal,
      installmentsPaid: req.body.installmentsPaid,
      status: req.body.status,
      debtType: req.body.debtType,
      creditCardId: req.body.creditCardId,
      startDate: req.body.startDate,
    }
    try {
      const result = await this.useCase.execute(dto);

      if (result.isLeft()) {
        const error = result.value;

        switch (error.constructor) {
          case CreateErrors.NameTakenError:
            return this.conflict(res, error.getErrorValue())
          default:
            return this.fail(res, error.getErrorValue());
        }

      } else {
        return this.ok(res);
      }

    } catch (err) {
      return this.fail(res, err as string | Error)
    }

  }

}