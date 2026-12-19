import { Response } from 'express';
import { AppError } from '../../../../shared/core/AppError';
import { Either, Result, left, right } from '../../../../shared/core/Result';
import { UseCase } from '../../../../shared/core/UseCase';
import { BaseController } from '../../../../shared/infrastructure/http/models/BaseController';
import { DecodedExpressRequest } from '../../../../shared/infrastructure/http/models/DecodedExpressRequest';
import { GroupDTO, GroupInvitationDTO } from '../../dtos';
import { GroupMap, GroupMemberMap } from '../../mappers';
import { IGroupsRepository } from '../../repos/Interface';
import { groupsRepo } from '../../repos/implementation';
import { GroupErrors } from '../GroupErrors';

export class GetMyGroupsUseCase
  implements UseCase<{ userId: string }, Promise<Either<AppError.UnexpectedError, Result<GroupDTO[]>>>>
{
  constructor(private repo: IGroupsRepository) {}

  async execute(request: {
    userId: string;
  }): Promise<Either<AppError.UnexpectedError, Result<GroupDTO[]>>> {
    try {
      const entries = await this.repo.getAcceptedGroupsByUserId(request.userId);
      const dtos = entries.map(({ group, members }) => {
        // Non-owners only see accepted members plus pending invites if they are the owner
        const visibleMembers =
          group.ownerId.value === request.userId
            ? members
            : members.filter((m) => m.status === 'accepted');
        return GroupMap.toDTO(group, visibleMembers);
      });
      return right(Result.ok<GroupDTO[]>(dtos));
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class GetMyGroupsController extends BaseController {
  constructor(private useCase: GetMyGroupsUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: userId } = req.decoded;
    const result = await this.useCase.execute({ userId });
    if (result.isLeft()) {
      return this.fail(res, result.value.getErrorValue());
    }
    return this.ok(res, result.value.getValue());
  }
}

export class GetMyInvitationsUseCase
  implements
    UseCase<{ userId: string }, Promise<Either<AppError.UnexpectedError, Result<GroupInvitationDTO[]>>>>
{
  constructor(private repo: IGroupsRepository) {}

  async execute(request: {
    userId: string;
  }): Promise<Either<AppError.UnexpectedError, Result<GroupInvitationDTO[]>>> {
    try {
      const pending = await this.repo.getPendingInvitationsForUser(request.userId);
      return right(
        Result.ok<GroupInvitationDTO[]>(pending.map((m) => GroupMemberMap.toInvitationDTO(m)))
      );
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class GetMyInvitationsController extends BaseController {
  constructor(private useCase: GetMyInvitationsUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: userId } = req.decoded;
    const result = await this.useCase.execute({ userId });
    if (result.isLeft()) {
      return this.fail(res, result.value.getErrorValue());
    }
    return this.ok(res, result.value.getValue());
  }
}

export class GetGroupByIdUseCase
  implements
    UseCase<
      { groupId: string; userId: string },
      Promise<
        Either<
          AppError.UnexpectedError | GroupErrors.GroupNotFoundError | GroupErrors.NotGroupMemberError,
          Result<GroupDTO>
        >
      >
    >
{
  constructor(private repo: IGroupsRepository) {}

  async execute(request: {
    groupId: string;
    userId: string;
  }): Promise<
    Either<
      AppError.UnexpectedError | GroupErrors.GroupNotFoundError | GroupErrors.NotGroupMemberError,
      Result<GroupDTO>
    >
  > {
    try {
      const group = await this.repo.getGroupById(request.groupId);
      if (!group) {
        return left(new GroupErrors.GroupNotFoundError());
      }

      const membership = await this.repo.getMember(request.groupId, request.userId);
      if (!membership || membership.status !== 'accepted') {
        return left(new GroupErrors.NotGroupMemberError());
      }

      const members = await this.repo.getGroupMembers(request.groupId);
      const visibleMembers =
        group.ownerId.value === request.userId
          ? members
          : members.filter((m) => m.status === 'accepted');

      return right(Result.ok<GroupDTO>(GroupMap.toDTO(group, visibleMembers)));
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class GetGroupByIdController extends BaseController {
  constructor(private useCase: GetGroupByIdUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: userId } = req.decoded;
    const { groupId } = req.params as Record<string, string>;
    const result = await this.useCase.execute({ groupId, userId });
    if (result.isLeft()) {
      const error = result.value;
      if (error instanceof GroupErrors.GroupNotFoundError) {
        return this.notFound(res, error.getErrorValue().message);
      }
      if (error instanceof GroupErrors.NotGroupMemberError) {
        return this.forbidden(res, error.getErrorValue().message);
      }
      return this.fail(res, error.getErrorValue());
    }
    return this.ok(res, result.value.getValue());
  }
}

const getMyGroupsUseCase = new GetMyGroupsUseCase(groupsRepo);
const getMyGroupsController = new GetMyGroupsController(getMyGroupsUseCase);
const getMyInvitationsUseCase = new GetMyInvitationsUseCase(groupsRepo);
const getMyInvitationsController = new GetMyInvitationsController(getMyInvitationsUseCase);
const getGroupByIdUseCase = new GetGroupByIdUseCase(groupsRepo);
const getGroupByIdController = new GetGroupByIdController(getGroupByIdUseCase);

export {
  getMyGroupsUseCase,
  getMyGroupsController,
  getMyInvitationsUseCase,
  getMyInvitationsController,
  getGroupByIdUseCase,
  getGroupByIdController,
};
