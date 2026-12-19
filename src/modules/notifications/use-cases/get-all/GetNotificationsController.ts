import { Response } from 'express';
import { BaseController } from '../../../../shared/infrastructure/http/models/BaseController';
import { DecodedExpressRequest } from '../../../../shared/infrastructure/http/models/DecodedExpressRequest';
import { GetNotificationsUseCase } from './GetNotificationsUseCase';

export class GetNotificationsController extends BaseController {
  constructor(private useCase: GetNotificationsUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id } = req.decoded;
    const page = req.query.page !== undefined ? Number(req.query.page) : 0;
    const pageSize = req.query.pageSize !== undefined ? Number(req.query.pageSize) : 30;

    const result = await this.useCase.execute({ userId: id, page, pageSize });
    if (result.isLeft()) {
      return this.fail(res, result.value.getErrorValue());
    }
    return this.ok(res, result.value.getValue());
  }
}
