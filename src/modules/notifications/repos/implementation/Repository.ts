import { Notification } from '../../domain';
import { NotificationMap } from '../../mappers';
import { INotificationsRepository } from '../Interface';

export class Repository implements INotificationsRepository {
  private model: any;

  constructor(models: any) {
    this.model = models.Notifications;
  }

  async create(notification: Notification): Promise<void> {
    const rawData = NotificationMap.toPersistence(notification);
    await this.model.create(rawData);
  }

  async getAllByUserId(userId: string, page: number = 0, pageSize: number = 30): Promise<Notification[]> {
    const rows = await this.model.findAll({
      where: { user_id: userId },
      order: [['created_at', 'DESC']],
      limit: pageSize,
      offset: page * pageSize,
      raw: true,
    });
    return rows.map((row: any) => NotificationMap.toDomain(row));
  }

  async countByUserId(userId: string): Promise<number> {
    return this.model.count({ where: { user_id: userId } });
  }

  async countUnreadByUserId(userId: string): Promise<number> {
    return this.model.count({ where: { user_id: userId, is_read: false } });
  }

  async markAsRead(id: string, userId: string): Promise<boolean> {
    const [updated] = await this.model.update(
      { is_read: true },
      { where: { id, user_id: userId } }
    );
    return updated > 0;
  }

  async markAllAsRead(userId: string): Promise<number> {
    const [updated] = await this.model.update(
      { is_read: true },
      { where: { user_id: userId, is_read: false } }
    );
    return updated;
  }

  async delete(id: string, userId: string): Promise<boolean> {
    const deleted = await this.model.destroy({
      where: { id, user_id: userId },
    });
    return deleted > 0;
  }
}
