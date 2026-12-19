import { Response } from 'express';
import { AppError } from '../../../../shared/core/AppError';
import { Either, Result, left, right } from '../../../../shared/core/Result';
import { UseCase } from '../../../../shared/core/UseCase';
import { BaseController } from '../../../../shared/infrastructure/http/models/BaseController';
import { DecodedExpressRequest } from '../../../../shared/infrastructure/http/models/DecodedExpressRequest';
import { INotificationsRepository } from '../../repos/Interface';
import { notificationsRepo } from '../../repos/implementation';
import { NotificationNotFoundError } from '../mark-as-read';

export class DeleteNotificationUseCase
  implements
    UseCase<
      { id: string; userId: string },
      Promise<Either<AppError.UnexpectedError | NotificationNotFoundError, Result<void>>>
    >
{
  constructor(private repo: INotificationsRepository) {}

  async execute(request: {
    id: string;
    userId: string;
  }): Promise<Either<AppError.UnexpectedError | NotificationNotFoundError, Result<void>>> {
    try {
      const deleted = await this.repo.delete(request.id, request.userId);
      if (!deleted) {
        return left(new NotificationNotFoundError());
      }
      return right(Result.ok<void>());
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class DeleteNotificationController extends BaseController {
  constructor(private useCase: DeleteNotificationUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: userId } = req.decoded;
    const { id } = req.params as Record<string, string>;
    const result = await this.useCase.execute({ id, userId });
    if (result.isLeft()) {
      if (result.value instanceof NotificationNotFoundError) {
        return this.notFound(res, result.value.getErrorValue().message);
      }
      return this.fail(res, result.value.getErrorValue());
    }
    return this.ok(res);
  }
}

const deleteNotificationUseCase = new DeleteNotificationUseCase(notificationsRepo);
const deleteNotificationController = new DeleteNotificationController(deleteNotificationUseCase);

export { deleteNotificationUseCase, deleteNotificationController };
