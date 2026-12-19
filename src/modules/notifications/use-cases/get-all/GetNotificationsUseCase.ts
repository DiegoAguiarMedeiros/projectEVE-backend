import { AppError } from '../../../../shared/core/AppError';
import { Either, Result, left, right } from '../../../../shared/core/Result';
import { UseCase } from '../../../../shared/core/UseCase';
import { NotificationsListResponseDTO } from '../../dtos';
import { NotificationMap } from '../../mappers';
import { INotificationsRepository } from '../../repos/Interface';

export interface GetNotificationsRequest {
  userId: string;
  page?: number;
  pageSize?: number;
}

export type GetNotificationsResponse = Either<
  AppError.UnexpectedError,
  Result<NotificationsListResponseDTO>
>;

export class GetNotificationsUseCase
  implements UseCase<GetNotificationsRequest, Promise<GetNotificationsResponse>>
{
  constructor(private repo: INotificationsRepository) {}

  async execute(request: GetNotificationsRequest): Promise<GetNotificationsResponse> {
    try {
      const page = request.page && request.page >= 0 ? request.page : 0;
      const pageSize = request.pageSize && request.pageSize > 0 ? Math.min(request.pageSize, 100) : 30;

      const [notifications, unreadCount, total] = await Promise.all([
        this.repo.getAllByUserId(request.userId, page, pageSize),
        this.repo.countUnreadByUserId(request.userId),
        this.repo.countByUserId(request.userId),
      ]);

      return right(
        Result.ok<NotificationsListResponseDTO>({
          items: notifications.map((n) => NotificationMap.toDTO(n)),
          unreadCount,
          total,
        })
      );
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}
