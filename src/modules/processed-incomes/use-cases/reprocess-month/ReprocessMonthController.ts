import { Response } from "express";
import { BaseController } from "../../../../shared/infrastructure/http/models/BaseController";
import { DecodedExpressRequest } from "../../../../shared/infrastructure/http/models/DecodedExpressRequest";
import { ProcessAllDTO } from "../../dtos";
import { ReprocessMonthUseCase } from "./ReprocessMonthUseCase";
import { ReprocessMonthErrors } from "./ReprocessMonthErrors";

export class ReprocessMonthController extends BaseController {
  private useCase: ReprocessMonthUseCase;

  constructor(useCase: ReprocessMonthUseCase) {
    super();
    this.useCase = useCase;
  }

  async executeImpl(req: DecodedExpressRequest, res: Response): Promise<void | any> {
    const { id } = req.decoded;
    const dto: ProcessAllDTO = {
      userId: id,
      month: Number(req.body.month),
      year: Number(req.body.year),
    };

    try {
      const result = await this.useCase.execute(dto);

      if (result.isLeft()) {
        const error = result.value;

        switch (error.constructor) {
          case ReprocessMonthErrors.NoIncomesFound:
            return this.notFound(res, error.getErrorValue());
          case ReprocessMonthErrors.EnvelopesNotDistributed:
            return this.unprocessable(res, error.getErrorValue().message);
          default:
            return this.fail(res, error.getErrorValue());
        }
      } else {
        return this.ok(res);
      }
    } catch (err) {
      return this.fail(res, err as string | Error);
    }
  }
}
