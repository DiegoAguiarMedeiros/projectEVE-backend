import express from 'express';
import { middleware } from '../../../../../shared/infrastructure/http';
import {
  getOpenConflictsController,
  pushSyncController,
  resolveConflictController,
} from '../controllers/SyncControllers';

const syncRouter = express.Router();

syncRouter.post('/push', middleware.ensureAuthenticated(), (req, res) =>
  pushSyncController.execute(req, res)
);

syncRouter.get('/conflicts', middleware.ensureAuthenticated(), (req, res) =>
  getOpenConflictsController.execute(req, res)
);

syncRouter.post('/conflicts/:id/resolve', middleware.ensureAuthenticated(), (req, res) =>
  resolveConflictController.execute(req, res)
);

export { syncRouter };
