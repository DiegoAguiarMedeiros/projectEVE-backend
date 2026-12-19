import { Id } from '../../../shared/domain/Id';
import { UniqueEntityID } from '../../../shared/domain/UniqueEntityID';
import { Mapper } from '../../../shared/mappers/Mapper';
import { Notification, NotificationType } from '../domain';
import { NotificationDTO } from '../dtos';

export class NotificationMap implements Mapper<Notification> {
  public static toDTO(notification: Notification): NotificationDTO {
    return {
      id: notification.id.toString(),
      userId: notification.userId.value,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      metadata: notification.metadata,
      isRead: notification.isRead,
      createdAt: notification.createdAt,
    };
  }

  public static toDomain(raw: any): Notification {
    const userIdOrError = Id.create(new UniqueEntityID(raw.user_id));
    const notificationOrError = Notification.create(
      {
        userId: userIdOrError.getValue(),
        type: raw.type as NotificationType,
        title: raw.title,
        message: raw.message,
        metadata: raw.metadata ?? null,
        isRead: Boolean(raw.is_read),
        createdAt: raw.created_at ? new Date(raw.created_at) : new Date(),
      },
      new UniqueEntityID(raw.id)
    );
    return notificationOrError.getValue();
  }

  public static toPersistence(notification: Notification): any {
    return {
      id: notification.id.toString(),
      user_id: notification.userId.value,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      metadata: notification.metadata ?? null,
      is_read: notification.isRead,
    };
  }
}
