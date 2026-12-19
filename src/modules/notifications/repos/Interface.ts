import { Notification } from '../domain';

export interface INotificationsRepository {
  create(notification: Notification): Promise<void>;
  getAllByUserId(userId: string, page?: number, pageSize?: number): Promise<Notification[]>;
  countByUserId(userId: string): Promise<number>;
  countUnreadByUserId(userId: string): Promise<number>;
  markAsRead(id: string, userId: string): Promise<boolean>;
  markAllAsRead(userId: string): Promise<number>;
  delete(id: string, userId: string): Promise<boolean>;
}
