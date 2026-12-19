import { Response } from 'express';
import { AppError } from '../../../../shared/core/AppError';
import { Either, Result, left, right } from '../../../../shared/core/Result';
import { UseCase } from '../../../../shared/core/UseCase';
import { BaseController } from '../../../../shared/infrastructure/http/models/BaseController';
import { DecodedExpressRequest } from '../../../../shared/infrastructure/http/models/DecodedExpressRequest';
import { socketService } from '../../../../shared/infrastructure/services/SocketService';
import {
  CreateNotificationUseCase,
  createNotificationUseCase,
} from '../../../notifications/use-cases/create';
import { Email } from '../../../users/domain/Email';
import { Interface as IUserRepository } from '../../../users/repos/Interface';
import { userRepo } from '../../../users/repos/implementation';
import { GroupMemberDTO, InviteMemberDTO, RespondInvitationDTO } from '../../dtos';
import { GroupMemberMap } from '../../mappers';
import { IGroupsRepository } from '../../repos/Interface';
import { groupsRepo } from '../../repos/implementation';
import { GroupErrors } from '../GroupErrors';

export type InviteMemberResponse = Either<
  | AppError.UnexpectedError
  | GroupErrors.GroupNotFoundError
  | GroupErrors.NotGroupMemberError
  | GroupErrors.ValidationError
  | GroupErrors.UserNotFoundByEmailError
  | GroupErrors.CannotInviteSelfError
  | GroupErrors.AlreadyMemberOrInvitedError,
  Result<GroupMemberDTO>
>;

export class InviteMemberUseCase
  implements UseCase<InviteMemberDTO, Promise<InviteMemberResponse>>
{
  constructor(
    private repo: IGroupsRepository,
    private usersRepo: IUserRepository,
    private notifyUseCase: CreateNotificationUseCase
  ) {}

  async execute(request: InviteMemberDTO): Promise<InviteMemberResponse> {
    try {
      const group = await this.repo.getGroupById(request.groupId);
      if (!group) {
        return left(new GroupErrors.GroupNotFoundError());
      }

      const inviterMembership = await this.repo.getMember(request.groupId, request.inviterUserId);
      if (!inviterMembership || inviterMembership.status !== 'accepted') {
        return left(new GroupErrors.NotGroupMemberError());
      }

      const rawEmail = (request.email ?? '').trim();
      const emailOrError = Email.create(rawEmail);
      if (emailOrError.isFailure) {
        return left(new GroupErrors.ValidationError('errors.groups.invalid_email'));
      }

      const emailVO = emailOrError.getValue();
      const userExists = await this.usersRepo.exists(emailVO);
      if (!userExists) {
        return left(new GroupErrors.UserNotFoundByEmailError());
      }

      const invitedUser = await this.usersRepo.getUserByEmail(emailVO);
      const invitedUserId = invitedUser.id.toString();

      if (invitedUserId === request.inviterUserId) {
        return left(new GroupErrors.CannotInviteSelfError());
      }

      const existingMembership = await this.repo.getMember(request.groupId, invitedUserId);
      if (
        existingMembership &&
        (existingMembership.status === 'accepted' || existingMembership.status === 'pending')
      ) {
        return left(new GroupErrors.AlreadyMemberOrInvitedError());
      }

      const inviterUser = await this.usersRepo.getUserByUserId(request.inviterUserId);
      const member = await this.repo.upsertMemberInvite(
        request.groupId,
        invitedUserId,
        request.inviterUserId
      );

      await this.notifyUseCase.execute({
        userId: invitedUserId,
        type: 'group_invite',
        title: 'groups.notifications.invite_title',
        message: `${inviterUser.name.value}|${group.name}`,
        metadata: {
          groupId: group.id.toString(),
          groupName: group.name,
          memberId: member.id.toString(),
          inviterId: request.inviterUserId,
          inviterName: inviterUser.name.value,
        },
      });

      socketService.emitToUser(invitedUserId, 'sync:invalidate', {
        resource: 'groups',
        method: 'POST',
        keys: [['groups'], ['group-invitations'], ['notifications'], ['notifications-unread-count']],
        timestamp: Date.now(),
      });

      return right(Result.ok<GroupMemberDTO>(GroupMemberMap.toDTO(member)));
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class InviteMemberController extends BaseController {
  constructor(private useCase: InviteMemberUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: inviterUserId } = req.decoded;
    const { groupId } = req.params as Record<string, string>;
    const result = await this.useCase.execute({
      groupId,
      inviterUserId,
      email: req.body.email,
    });

    if (result.isLeft()) {
      const error = result.value;
      if (
        error instanceof GroupErrors.GroupNotFoundError ||
        error instanceof GroupErrors.UserNotFoundByEmailError
      ) {
        return this.notFound(res, error.getErrorValue().message);
      }
      if (error instanceof GroupErrors.NotGroupMemberError) {
        return this.forbidden(res, error.getErrorValue().message);
      }
      if (
        error instanceof GroupErrors.ValidationError ||
        error instanceof GroupErrors.CannotInviteSelfError
      ) {
        return this.clientError(res, error.getErrorValue().message);
      }
      if (error instanceof GroupErrors.AlreadyMemberOrInvitedError) {
        return this.conflict(res, error.getErrorValue().message);
      }
      return this.fail(res, error.getErrorValue());
    }

    return this.ok(res, result.value.getValue());
  }
}

export type RespondInvitationResponse = Either<
  AppError.UnexpectedError | GroupErrors.InvitationNotFoundError,
  Result<void>
>;

export class RespondInvitationUseCase
  implements UseCase<RespondInvitationDTO, Promise<RespondInvitationResponse>>
{
  constructor(
    private repo: IGroupsRepository,
    private notifyUseCase: CreateNotificationUseCase
  ) {}

  async execute(request: RespondInvitationDTO): Promise<RespondInvitationResponse> {
    try {
      const membership = await this.repo.getMemberById(request.memberId);
      if (
        !membership ||
        membership.userId.value !== request.userId ||
        membership.status !== 'pending'
      ) {
        return left(new GroupErrors.InvitationNotFoundError());
      }

      const newStatus = request.accept ? 'accepted' : 'rejected';
      await this.repo.updateMemberStatus(request.memberId, newStatus);

      const group = await this.repo.getGroupById(membership.groupId.value);
      const notifyTargetUserId =
        membership.invitedById?.value ?? group?.ownerId.value ?? null;

      if (notifyTargetUserId && notifyTargetUserId !== request.userId) {
        await this.notifyUseCase.execute({
          userId: notifyTargetUserId,
          type: request.accept ? 'group_invite_accepted' : 'group_invite_rejected',
          title: request.accept
            ? 'groups.notifications.invite_accepted_title'
            : 'groups.notifications.invite_rejected_title',
          message: `${membership.userName ?? ''}|${group?.name ?? ''}`,
          metadata: {
            groupId: membership.groupId.value,
            groupName: group?.name ?? '',
            responderId: request.userId,
            responderName: membership.userName ?? '',
          },
        });
      }

      const allMembers = await this.repo.getGroupMembers(membership.groupId.value);
      for (const m of allMembers) {
        socketService.emitToUser(m.userId.value, 'sync:invalidate', {
          resource: 'groups',
          method: 'POST',
          keys: [['groups'], ['group-invitations']],
          timestamp: Date.now(),
        });
      }

      return right(Result.ok<void>());
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class RespondInvitationController extends BaseController {
  constructor(private useCase: RespondInvitationUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: userId } = req.decoded;
    const { memberId } = req.params as Record<string, string>;
    const result = await this.useCase.execute({
      memberId,
      userId,
      accept: Boolean(req.body.accept),
    });

    if (result.isLeft()) {
      const error = result.value;
      if (error instanceof GroupErrors.InvitationNotFoundError) {
        return this.notFound(res, error.getErrorValue().message);
      }
      return this.fail(res, error.getErrorValue());
    }

    return this.ok(res);
  }
}

export type RemoveMemberResponse = Either<
  | AppError.UnexpectedError
  | GroupErrors.GroupNotFoundError
  | GroupErrors.NotGroupOwnerError
  | GroupErrors.ValidationError,
  Result<void>
>;

export class RemoveMemberUseCase
  implements
    UseCase<
      { groupId: string; requesterUserId: string; memberUserId: string },
      Promise<RemoveMemberResponse>
    >
{
  constructor(private repo: IGroupsRepository) {}

  async execute(request: {
    groupId: string;
    requesterUserId: string;
    memberUserId: string;
  }): Promise<RemoveMemberResponse> {
    try {
      const group = await this.repo.getGroupById(request.groupId);
      if (!group) {
        return left(new GroupErrors.GroupNotFoundError());
      }

      const isOwner = group.ownerId.value === request.requesterUserId;
      const isSelf = request.requesterUserId === request.memberUserId;

      if (!isOwner && !isSelf) {
        return left(new GroupErrors.NotGroupOwnerError());
      }

      if (request.memberUserId === group.ownerId.value) {
        return left(new GroupErrors.ValidationError('errors.groups.owner_cannot_leave'));
      }

      await this.repo.deleteSharesForMemberInGroup(request.groupId, request.memberUserId);
      await this.repo.removeMember(request.groupId, request.memberUserId);

      const remainingMembers = await this.repo.getGroupMembers(request.groupId);
      const notifyIds = new Set([
        request.memberUserId,
        ...remainingMembers.map((m) => m.userId.value),
      ]);
      for (const uid of notifyIds) {
        if (uid !== request.requesterUserId) {
          socketService.emitToUser(uid, 'sync:invalidate', {
            resource: 'groups',
            method: 'DELETE',
            keys: [['groups'], ['group-invitations'], ['group-shares']],
            timestamp: Date.now(),
          });
        }
      }

      return right(Result.ok<void>());
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class RemoveMemberController extends BaseController {
  constructor(private useCase: RemoveMemberUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: requesterUserId } = req.decoded;
    const { groupId, memberUserId } = req.params as Record<string, string>;
    const result = await this.useCase.execute({ groupId, requesterUserId, memberUserId });

    if (result.isLeft()) {
      const error = result.value;
      if (error instanceof GroupErrors.GroupNotFoundError) {
        return this.notFound(res, error.getErrorValue().message);
      }
      if (error instanceof GroupErrors.NotGroupOwnerError) {
        return this.forbidden(res, error.getErrorValue().message);
      }
      if (error instanceof GroupErrors.ValidationError) {
        return this.clientError(res, error.getErrorValue().message);
      }
      return this.fail(res, error.getErrorValue());
    }

    return this.ok(res);
  }
}

const inviteMemberUseCase = new InviteMemberUseCase(
  groupsRepo,
  userRepo,
  createNotificationUseCase
);
const inviteMemberController = new InviteMemberController(inviteMemberUseCase);

const respondInvitationUseCase = new RespondInvitationUseCase(
  groupsRepo,
  createNotificationUseCase
);
const respondInvitationController = new RespondInvitationController(respondInvitationUseCase);

const removeMemberUseCase = new RemoveMemberUseCase(groupsRepo);
const removeMemberController = new RemoveMemberController(removeMemberUseCase);

export {
  inviteMemberUseCase,
  inviteMemberController,
  respondInvitationUseCase,
  respondInvitationController,
  removeMemberUseCase,
  removeMemberController,
};
