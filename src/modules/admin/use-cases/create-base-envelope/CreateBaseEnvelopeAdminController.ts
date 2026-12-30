import * as express from 'express';
import { BaseController } from '../../../../shared/infrastructure/http/models/BaseController';
import { isValidUuid } from '../../../../shared/utils/UuidUtils';
import { CreateBaseEnvelopeAdminUseCase } from './CreateBaseEnvelopeAdminUseCase';

export class CreateBaseEnvelopeAdminController extends BaseController {
  private useCase: CreateBaseEnvelopeAdminUseCase;

  constructor(useCase: CreateBaseEnvelopeAdminUseCase) {
    super();
    this.useCase = useCase;
  }

  async executeImpl(req: express.Request, res: express.Response): Promise<any> {
    try {
      const { id, name, color, order, percentage } = req.body;
      if (id !== undefined && id !== null && !isValidUuid(id)) {
        return this.clientError(res, 'Invalid UUID provided for base envelope id');
      }
      const result = await this.useCase.execute({ id: id || undefined, name, color, order, percentage });

      if (result.isLeft()) {
        return this.fail(res, result.value.getErrorValue().message);
      }

      return this.created(res);
    } catch (err) {
      return this.fail(res, err as string | Error);
    }
  }
}
