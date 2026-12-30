import { Response } from "express";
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
      return this.clientError(res, 'Invalid UUID provided for processed income id');
    }
    const dto: CreateDTO = {
      ...req.body,
      id: req.body.id || undefined,
      userId: id,
    }
    try {
      const result = await this.useCase.execute(dto);

      if (result.isLeft()) {
        const error = result.value;

        switch (error.constructor) {
          case CreateErrors.NameTakenError:
            return this.conflict(res, error.getErrorValue())
          case CreateErrors.EnvelopesNotDistributed:
            return this.unprocessable(res, error.getErrorValue().message);
          case CreateErrors.EnvelopeRequired:
            return this.unprocessable(res, error.getErrorValue().message);
          case CreateErrors.EnvelopeNotFound:
            return this.notFound(res, error.getErrorValue().message);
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