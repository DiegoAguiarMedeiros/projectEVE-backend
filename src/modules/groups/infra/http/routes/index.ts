import express from 'express';
import { middleware } from '../../../../../shared/infrastructure/http';
import {
  createGroupController,
  getMyGroupsController,
  getMyInvitationsController,
  getGroupByIdController,
  updateGroupController,
  deleteGroupController,
  inviteMemberController,
  respondInvitationController,
  removeMemberController,
  shareItemController,
  getGroupSharesController,
  getResourceSharesController,
  unshareItemController,
  transferGroupFundsController,
  getGroupTransfersController,
} from '../controller';

const groupsRouter = express.Router();

// Static sub-routes BEFORE /:groupId
groupsRouter.get('/invitations', middleware.ensureAuthenticated(), (req, res) =>
  getMyInvitationsController.execute(req, res)
);

groupsRouter.post('/invitations/:memberId/respond', middleware.ensureAuthenticated(), (req, res) =>
  respondInvitationController.execute(req, res)
);

groupsRouter.get('/shares/by-resource', middleware.ensureAuthenticated(), (req, res) =>
  getResourceSharesController.execute(req, res)
);

// Groups CRUD
groupsRouter.post('/', middleware.ensureAuthenticated(), (req, res) =>
  createGroupController.execute(req, res)
);

groupsRouter.get('/', middleware.ensureAuthenticated(), (req, res) =>
  getMyGroupsController.execute(req, res)
);

groupsRouter.get('/:groupId', middleware.ensureAuthenticated(), (req, res) =>
  getGroupByIdController.execute(req, res)
);

groupsRouter.put('/:groupId', middleware.ensureAuthenticated(), (req, res) =>
  updateGroupController.execute(req, res)
);

groupsRouter.delete('/:groupId', middleware.ensureAuthenticated(), (req, res) =>
  deleteGroupController.execute(req, res)
);

// Members
groupsRouter.post('/:groupId/invite', middleware.ensureAuthenticated(), (req, res) =>
  inviteMemberController.execute(req, res)
);

groupsRouter.delete(
  '/:groupId/members/:memberUserId',
  middleware.ensureAuthenticated(),
  (req, res) => removeMemberController.execute(req, res)
);

// Shares
groupsRouter.post('/:groupId/shares', middleware.ensureAuthenticated(), (req, res) =>
  shareItemController.execute(req, res)
);

groupsRouter.get('/:groupId/shares', middleware.ensureAuthenticated(), (req, res) =>
  getGroupSharesController.execute(req, res)
);

groupsRouter.delete('/:groupId/shares/:shareId', middleware.ensureAuthenticated(), (req, res) =>
  unshareItemController.execute(req, res)
);

// Fund Transfers
groupsRouter.post('/:groupId/transfers', middleware.ensureAuthenticated(), (req, res) =>
  transferGroupFundsController.execute(req, res)
);

groupsRouter.get('/:groupId/transfers', middleware.ensureAuthenticated(), (req, res) =>
  getGroupTransfersController.execute(req, res)
);

export { groupsRouter };
