import { NotificationType } from '../domain';

export interface NotificationDTO {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Record<string, any> | null;
  isRead: boolean;
  createdAt: Date;
}

export interface CreateNotificationDTO {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Record<string, any> | null;
}

export interface NotificationsListResponseDTO {
  items: NotificationDTO[];
  unreadCount: number;
  total: number;
}
