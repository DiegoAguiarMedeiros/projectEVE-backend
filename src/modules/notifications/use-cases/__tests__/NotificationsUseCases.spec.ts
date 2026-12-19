import { CreateNotificationUseCase } from '../create/CreateNotificationUseCase';
import { GetNotificationsUseCase } from '../get-all/GetNotificationsUseCase';
import { MarkNotificationAsReadUseCase, NotificationNotFoundError } from '../mark-as-read';
import { MarkAllNotificationsAsReadUseCase } from '../mark-all-as-read';
import { INotificationsRepository } from '../../repos/Interface';

const makeRepo = (): jest.Mocked<INotificationsRepository> => ({
  create: jest.fn().mockResolvedValue(undefined),
  getAllByUserId: jest.fn().mockResolvedValue([]),
  countByUserId: jest.fn().mockResolvedValue(0),
  countUnreadByUserId: jest.fn().mockResolvedValue(0),
  markAsRead: jest.fn().mockResolvedValue(true),
  markAllAsRead: jest.fn().mockResolvedValue(2),
  delete: jest.fn().mockResolvedValue(true),
});

describe('Notifications Use Cases', () => {
  it('creates a notification and returns DTO', async () => {
    const repo = makeRepo();
    const useCase = new CreateNotificationUseCase(repo);

    const res = await useCase.execute({
      userId: 'user-123',
      type: 'group_transfer_received',
      title: 'Transferência recebida',
      message: 'João|150.00|Família',
      metadata: { amount: 150 },
    });

    expect(res.isRight()).toBe(true);
    expect(repo.create).toHaveBeenCalledTimes(1);
    if (res.isRight()) {
      expect(res.value.getValue().userId).toBe('user-123');
      expect(res.value.getValue().isRead).toBe(false);
    }
  });

  it('lists notifications with unread count and total', async () => {
    const repo = makeRepo();
    repo.countUnreadByUserId.mockResolvedValue(3);
    repo.countByUserId.mockResolvedValue(5);
    const useCase = new GetNotificationsUseCase(repo);

    const res = await useCase.execute({ userId: 'user-123' });
    expect(res.isRight()).toBe(true);
    if (res.isRight()) {
      expect(res.value.getValue().unreadCount).toBe(3);
      expect(res.value.getValue().total).toBe(5);
    }
  });

  it('marks single and all notifications as read', async () => {
    const repo = makeRepo();
    const markOne = new MarkNotificationAsReadUseCase(repo);
    const okRes = await markOne.execute({ id: 'n-1', userId: 'user-123' });
    expect(okRes.isRight()).toBe(true);

    repo.markAsRead.mockResolvedValueOnce(false);
    const notFoundRes = await markOne.execute({ id: 'missing', userId: 'user-123' });
    expect(notFoundRes.isLeft()).toBe(true);
    expect(notFoundRes.value).toBeInstanceOf(NotificationNotFoundError);

    const markAll = new MarkAllNotificationsAsReadUseCase(repo);
    const allRes = await markAll.execute({ userId: 'user-123' });
    expect(allRes.isRight()).toBe(true);
  });
});
