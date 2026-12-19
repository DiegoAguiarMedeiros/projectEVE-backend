import { AppError } from '../../../../shared/core/AppError';
import { Either, Result, left, right } from '../../../../shared/core/Result';
import { UseCase } from '../../../../shared/core/UseCase';
import { Id } from '../../../../shared/domain/Id';
import { UniqueEntityID } from '../../../../shared/domain/UniqueEntityID';
import { socketService } from '../../../../shared/infrastructure/services/SocketService';
import { Notification } from '../../domain';
import { CreateNotificationDTO, NotificationDTO } from '../../dtos';
import { NotificationMap } from '../../mappers';
import { INotificationsRepository } from '../../repos/Interface';

export type CreateNotificationResponse = Either<
  AppError.UnexpectedError | Result<any>,
  Result<NotificationDTO>
>;

export class CreateNotificationUseCase
  implements UseCase<CreateNotificationDTO, Promise<CreateNotificationResponse>>
{
  constructor(private repo: INotificationsRepository) {}

  async execute(request: CreateNotificationDTO): Promise<CreateNotificationResponse> {
    try {
      const userIdOrError = Id.create(new UniqueEntityID(request.userId));
      if (userIdOrError.isFailure) {
        return left(Result.fail<any>(String(userIdOrError.getErrorValue())));
      }

      const notificationOrError = Notification.create({
        userId: userIdOrError.getValue(),
        type: request.type,
        title: request.title,
        message: request.message,
        metadata: request.metadata ?? null,
        isRead: false,
      });

      if (notificationOrError.isFailure) {
        return left(Result.fail<any>(String(notificationOrError.getErrorValue())));
      }

      const notification = notificationOrError.getValue();
      await this.repo.create(notification);

      socketService.emitToUser(request.userId, 'sync:invalidate', {
        resource: 'notifications',
        method: 'POST',
        keys: [['notifications'], ['notifications-unread-count']],
        timestamp: Date.now(),
      });

      return right(Result.ok<NotificationDTO>(NotificationMap.toDTO(notification)));
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}
