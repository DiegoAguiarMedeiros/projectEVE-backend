import { Response } from 'express';
import { AppError } from '../../../../shared/core/AppError';
import { Either, Result, left, right } from '../../../../shared/core/Result';
import { UseCase } from '../../../../shared/core/UseCase';
import { UseCaseError } from '../../../../shared/core/UseCaseError';
import { BaseController } from '../../../../shared/infrastructure/http/models/BaseController';
import { DecodedExpressRequest } from '../../../../shared/infrastructure/http/models/DecodedExpressRequest';
import { INotificationsRepository } from '../../repos/Interface';
import { notificationsRepo } from '../../repos/implementation';

export class NotificationNotFoundError extends Result<UseCaseError> {
  constructor() {
    super(false, { message: 'Notification not found' } as UseCaseError);
  }
}

export interface MarkAsReadRequest {
  id: string;
  userId: string;
}

export type MarkAsReadResponse = Either<
  AppError.UnexpectedError | NotificationNotFoundError,
  Result<void>
>;

export class MarkNotificationAsReadUseCase
  implements UseCase<MarkAsReadRequest, Promise<MarkAsReadResponse>>
{
  constructor(private repo: INotificationsRepository) {}

  async execute(request: MarkAsReadRequest): Promise<MarkAsReadResponse> {
    try {
      const updated = await this.repo.markAsRead(request.id, request.userId);
      if (!updated) {
        return left(new NotificationNotFoundError());
      }
      return right(Result.ok<void>());
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class MarkNotificationAsReadController extends BaseController {
  constructor(private useCase: MarkNotificationAsReadUseCase) {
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

const markNotificationAsReadUseCase = new MarkNotificationAsReadUseCase(notificationsRepo);
const markNotificationAsReadController = new MarkNotificationAsReadController(
  markNotificationAsReadUseCase
);

export { markNotificationAsReadUseCase, markNotificationAsReadController };
