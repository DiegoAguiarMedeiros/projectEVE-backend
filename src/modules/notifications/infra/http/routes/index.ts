import express from 'express';
import { middleware } from '../../../../../shared/infrastructure/http';
import {
  getNotificationsController,
  markNotificationAsReadController,
  markAllNotificationsAsReadController,
  deleteNotificationController,
} from '../controller';

const notificationsRouter = express.Router();

notificationsRouter.get('/', middleware.ensureAuthenticated(), (req, res) =>
  getNotificationsController.execute(req, res)
);

notificationsRouter.patch('/read-all', middleware.ensureAuthenticated(), (req, res) =>
  markAllNotificationsAsReadController.execute(req, res)
);

notificationsRouter.patch('/:id/read', middleware.ensureAuthenticated(), (req, res) =>
  markNotificationAsReadController.execute(req, res)
);

notificationsRouter.delete('/:id', middleware.ensureAuthenticated(), (req, res) =>
  deleteNotificationController.execute(req, res)
);

export { notificationsRouter };
