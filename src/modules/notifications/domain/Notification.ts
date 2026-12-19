import { Guard } from '../../../shared/core/Guard';
import { Result } from '../../../shared/core/Result';
import { AggregateRoot } from '../../../shared/domain/AggregateRoot';
import { Id } from '../../../shared/domain/Id';
import { UniqueEntityID } from '../../../shared/domain/UniqueEntityID';

export type NotificationType =
  | 'group_invite'
  | 'group_invite_accepted'
  | 'group_invite_rejected'
  | 'item_shared'
  | 'group_transfer_received'
  | 'bill_split_received'
  | 'bill_split_paid';

export interface NotificationProps {
  userId: Id;
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Record<string, any> | null;
  isRead: boolean;
  createdAt?: Date;
}

export class Notification extends AggregateRoot<NotificationProps> {
  get userId(): Id {
    return this.props.userId;
  }

  get type(): NotificationType {
    return this.props.type;
  }

  get title(): string {
    return this.props.title;
  }

  get message(): string {
    return this.props.message;
  }

  get metadata(): Record<string, any> | null {
    return this.props.metadata ?? null;
  }

  get isRead(): boolean {
    return this.props.isRead;
  }

  get createdAt(): Date {
    return this.props.createdAt ?? new Date();
  }

  public markAsRead(): void {
    this.props.isRead = true;
  }

  private constructor(props: NotificationProps, id?: UniqueEntityID) {
    super(props, id);
  }

  public static create(props: NotificationProps, id?: UniqueEntityID): Result<Notification> {
    const guardResult = Guard.againstNullOrUndefinedBulk([
      { argument: props.userId, argumentName: 'userId' },
      { argument: props.type, argumentName: 'type' },
      { argument: props.title, argumentName: 'title' },
      { argument: props.message, argumentName: 'message' },
    ]);

    if (guardResult.isFailure) {
      return Result.fail<Notification>('Notification: ' + guardResult.getErrorValue());
    }

    if (!props.title.trim()) {
      return Result.fail<Notification>('Notification: title cannot be empty');
    }

    if (!props.message.trim()) {
      return Result.fail<Notification>('Notification: message cannot be empty');
    }

    return Result.ok<Notification>(
      new Notification(
        {
          ...props,
          isRead: props.isRead ?? false,
          metadata: props.metadata ?? null,
          createdAt: props.createdAt ?? new Date(),
        },
        id
      )
    );
  }
}
