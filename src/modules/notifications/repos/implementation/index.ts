import models from '../../../../shared/infrastructure/database/sequelize/models';
import { Repository as NotificationsRepo } from './Repository';

const notificationsRepo = new NotificationsRepo(models);

export { notificationsRepo };
