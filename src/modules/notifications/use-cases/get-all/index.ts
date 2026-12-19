import { notificationsRepo } from '../../repos/implementation';
import { GetNotificationsController } from './GetNotificationsController';
import { GetNotificationsUseCase } from './GetNotificationsUseCase';

const getNotificationsUseCase = new GetNotificationsUseCase(notificationsRepo);
const getNotificationsController = new GetNotificationsController(getNotificationsUseCase);

export { getNotificationsUseCase, getNotificationsController };
