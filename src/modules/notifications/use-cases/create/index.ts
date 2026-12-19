import { notificationsRepo } from '../../repos/implementation';
import { CreateNotificationUseCase } from './CreateNotificationUseCase';

const createNotificationUseCase = new CreateNotificationUseCase(notificationsRepo);

export { createNotificationUseCase, CreateNotificationUseCase };
