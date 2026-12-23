import { Response } from 'express';
import { AppError } from '../../../../shared/core/AppError';
import { Either, Result, left, right } from '../../../../shared/core/Result';
import { UseCase } from '../../../../shared/core/UseCase';
import { BaseController } from '../../../../shared/infrastructure/http/models/BaseController';
import { DecodedExpressRequest } from '../../../../shared/infrastructure/http/models/DecodedExpressRequest';
import { socketService } from '../../../../shared/infrastructure/services/SocketService';
import { GroupDTO, UpdateGroupDTO } from '../../dtos';
import { GroupMap } from '../../mappers';
import { IGroupsRepository } from '../../repos/Interface';
import { groupsRepo } from '../../repos/implementation';
import { GroupErrors } from '../GroupErrors';

export type UpdateGroupResponse = Either<
  | AppError.UnexpectedError
  | GroupErrors.GroupNotFoundError
  | GroupErrors.NotGroupOwnerError
  | GroupErrors.ValidationError,
  Result<GroupDTO>
>;

export class UpdateGroupUseCase implements UseCase<UpdateGroupDTO, Promise<UpdateGroupResponse>> {
  constructor(private repo: IGroupsRepository) {}

  async execute(request: UpdateGroupDTO): Promise<UpdateGroupResponse> {
    try {
      const group = await this.repo.getGroupById(request.groupId);
      if (!group) {
        return left(new GroupErrors.GroupNotFoundError());
      }

      if (group.ownerId.value !== request.userId) {
        return left(new GroupErrors.NotGroupOwnerError());
      }

      if (request.name !== undefined) {
        const trimmed = request.name.trim();
        if (!trimmed || trimmed.length > 120) {
          return left(new GroupErrors.ValidationError('errors.groups.name_required'));
        }
        group.updateName(trimmed);
      }

      if (request.description !== undefined) {
        group.updateDescription(request.description ? request.description.trim() : null);
      }

      await this.repo.updateGroup(group);
      const members = await this.repo.getGroupMembers(request.groupId);

      for (const m of members) {
        if (m.userId.value !== request.userId) {
          socketService.emitToUser(m.userId.value, 'sync:invalidate', {
            resource: 'groups',
            method: 'PUT',
            keys: [['groups'], ['group-invitations']],
            timestamp: Date.now(),
          });
        }
      }

      return right(Result.ok<GroupDTO>(GroupMap.toDTO(group, members)));
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class UpdateGroupController extends BaseController {
  constructor(private useCase: UpdateGroupUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: userId } = req.decoded;
    const { groupId } = req.params as Record<string, string>;
    const result = await this.useCase.execute({
      groupId,
      userId,
      name: req.body.name,
      description: req.body.description,
    });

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

    return this.ok(res, result.value.getValue());
  }
}

export type DeleteGroupResponse = Either<
  AppError.UnexpectedError | GroupErrors.GroupNotFoundError | GroupErrors.NotGroupOwnerError,
  Result<void>
>;

export class DeleteGroupUseCase
  implements UseCase<{ groupId: string; userId: string }, Promise<DeleteGroupResponse>>
{
  constructor(private repo: IGroupsRepository) {}

  async execute(request: { groupId: string; userId: string }): Promise<DeleteGroupResponse> {
    try {
      const group = await this.repo.getGroupById(request.groupId);
      if (!group) {
        return left(new GroupErrors.GroupNotFoundError());
      }

      if (group.ownerId.value !== request.userId) {
        return left(new GroupErrors.NotGroupOwnerError());
      }

      const members = await this.repo.getGroupMembers(request.groupId);
      await this.repo.deleteGroup(request.groupId);

      for (const m of members) {
        if (m.userId.value !== request.userId) {
          socketService.emitToUser(m.userId.value, 'sync:invalidate', {
            resource: 'groups',
            method: 'DELETE',
            keys: [['groups'], ['group-invitations'], ['group-splits'], ['group-transfers']],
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

export class DeleteGroupController extends BaseController {
  constructor(private useCase: DeleteGroupUseCase) {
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
      if (error instanceof GroupErrors.NotGroupOwnerError) {
        return this.forbidden(res, error.getErrorValue().message);
      }
      return this.fail(res, error.getErrorValue());
    }

    return this.ok(res);
  }
}

const updateGroupUseCase = new UpdateGroupUseCase(groupsRepo);
const updateGroupController = new UpdateGroupController(updateGroupUseCase);
const deleteGroupUseCase = new DeleteGroupUseCase(groupsRepo);
const deleteGroupController = new DeleteGroupController(deleteGroupUseCase);

export {
  updateGroupUseCase,
  updateGroupController,
  deleteGroupUseCase,
  deleteGroupController,
};
