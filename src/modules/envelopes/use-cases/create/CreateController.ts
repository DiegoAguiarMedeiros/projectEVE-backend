import { Request, Response } from "express";
import { UniqueEntityID } from "../../../../shared/domain/UniqueEntityID";
import { TextUtils } from "../../../../shared/utils/TextUtils";
import { isValidUuid } from "../../../../shared/utils/UuidUtils";
import { BaseController } from "../../../../shared/infrastructure/http/models/BaseController";
import { DecodedExpressRequest } from "../../../../shared/infrastructure/http/models/DecodedExpressRequest";
import { CreateDTO } from "../../dtos";
import { CreateUseCase } from "./CreateUseCase";
import { CreateErrors } from "./CreateErrors";

export class CreateController extends BaseController {

  private useCase: CreateUseCase;

  constructor(useCase: CreateUseCase) {
    super();
    this.useCase = useCase;
  }


  async executeImpl(req: DecodedExpressRequest, res: Response): Promise<void | any> {
    const { id } = req.decoded;
    if (req.body.id !== undefined && req.body.id !== null && !isValidUuid(req.body.id)) {
      return this.clientError(res, 'Invalid UUID provided for envelope id');
    }
    const dto: CreateDTO = {
      id: req.body.id || undefined,
      name: TextUtils.sanitize(req.body.name),
      userId: id,
      color: req.body.color || "#1877F2",
      order: req.body.order ?? 99,
      percentage: req.body.percentage ?? 0,
      allocationType: req.body.allocationType === 'fixed' ? 'fixed' : 'percentage',
      fixedAmount: req.body.fixedAmount ?? null,
    }

    try {
      const result = await this.useCase.execute(dto);

      if (result.isLeft()) {
        const error = result.value;

        switch (error.constructor) {
          case CreateErrors.NameTakenError:
          case CreateErrors.ExceedsTotalPercentageError:
            return this.conflict(res, error.getErrorValue().message)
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