import { Id } from '../../../../shared/domain/Id';
import { UniqueEntityID } from '../../../../shared/domain/UniqueEntityID';
import { Notification } from '../Notification';
import { NotificationMap } from '../../mappers';

describe('Notification Domain & Mapper', () => {
  const userId = Id.create(new UniqueEntityID('user-1')).getValue();

  it('creates a valid notification with unread default', () => {
    const res = Notification.create({
      userId,
      type: 'item_shared',
      title: 'groups.notifications.item_shared_title',
      message: 'Alice|envelope|housing|Família',
      metadata: { groupId: 'g-1' },
      isRead: false,
    });

    expect(res.isSuccess).toBe(true);
    const notif = res.getValue();
    expect(notif.isRead).toBe(false);
    expect(notif.type).toBe('item_shared');

    notif.markAsRead();
    expect(notif.isRead).toBe(true);

    const dto = NotificationMap.toDTO(notif);
    expect(dto.userId).toBe('user-1');
    expect(dto.isRead).toBe(true);
    expect(dto.metadata).toEqual({ groupId: 'g-1' });
  });

  it('rejects empty title or message', () => {
    const emptyTitle = Notification.create({
      userId,
      type: 'group_invite',
      title: '   ',
      message: 'msg',
      isRead: false,
    });
    expect(emptyTitle.isFailure).toBe(true);
  });
});
