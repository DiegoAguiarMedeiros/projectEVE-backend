import { Response } from 'express';
import { AppError } from '../../../../shared/core/AppError';
import { Either, Result, left, right } from '../../../../shared/core/Result';
import { UseCase } from '../../../../shared/core/UseCase';
import { BaseController } from '../../../../shared/infrastructure/http/models/BaseController';
import { DecodedExpressRequest } from '../../../../shared/infrastructure/http/models/DecodedExpressRequest';
import { INotificationsRepository } from '../../repos/Interface';
import { notificationsRepo } from '../../repos/implementation';

export class MarkAllNotificationsAsReadUseCase
  implements UseCase<{ userId: string }, Promise<Either<AppError.UnexpectedError, Result<number>>>>
{
  constructor(private repo: INotificationsRepository) {}

  async execute(request: { userId: string }): Promise<Either<AppError.UnexpectedError, Result<number>>> {
    try {
      const count = await this.repo.markAllAsRead(request.userId);
      return right(Result.ok<number>(count));
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class MarkAllNotificationsAsReadController extends BaseController {
  constructor(private useCase: MarkAllNotificationsAsReadUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: userId } = req.decoded;
    const result = await this.useCase.execute({ userId });
    if (result.isLeft()) {
      return this.fail(res, result.value.getErrorValue());
    }
    return this.ok(res, { updated: result.value.getValue() });
  }
}

const markAllNotificationsAsReadUseCase = new MarkAllNotificationsAsReadUseCase(notificationsRepo);
const markAllNotificationsAsReadController = new MarkAllNotificationsAsReadController(
  markAllNotificationsAsReadUseCase
);

export { markAllNotificationsAsReadUseCase, markAllNotificationsAsReadController };
