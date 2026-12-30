import { Response } from 'express';
import { AppError } from '../../../../shared/core/AppError';
import { Either, Result, left, right } from '../../../../shared/core/Result';
import { UseCase } from '../../../../shared/core/UseCase';
import { Id } from '../../../../shared/domain/Id';
import { UniqueEntityID } from '../../../../shared/domain/UniqueEntityID';
import { isValidUuid } from '../../../../shared/utils/UuidUtils';
import { BaseController } from '../../../../shared/infrastructure/http/models/BaseController';
import { DecodedExpressRequest } from '../../../../shared/infrastructure/http/models/DecodedExpressRequest';
import { Group } from '../../domain';
import { CreateGroupDTO, GroupDTO } from '../../dtos';
import { GroupMap } from '../../mappers';
import { IGroupsRepository } from '../../repos/Interface';
import { groupsRepo } from '../../repos/implementation';
import { GroupErrors } from '../GroupErrors';

export type CreateGroupResponse = Either<
  AppError.UnexpectedError | GroupErrors.ValidationError,
  Result<GroupDTO>
>;

export class CreateGroupUseCase implements UseCase<CreateGroupDTO, Promise<CreateGroupResponse>> {
  constructor(private repo: IGroupsRepository) {}

  async execute(request: CreateGroupDTO): Promise<CreateGroupResponse> {
    try {
      const ownerIdOrError = Id.create(new UniqueEntityID(request.userId));
      if (ownerIdOrError.isFailure) {
        return left(new GroupErrors.ValidationError('errors.groups.invalid_user'));
      }

      const groupOrError = Group.create({
        name: request.name ?? '',
        description: request.description ?? null,
        ownerId: ownerIdOrError.getValue(),
      }, request.id ? new UniqueEntityID(request.id) : undefined);

      if (groupOrError.isFailure) {
        return left(new GroupErrors.ValidationError('errors.groups.name_required'));
      }

      const group = groupOrError.getValue();
      await this.repo.createGroup(group);

      const members = await this.repo.getGroupMembers(group.id.toString());
      return right(Result.ok<GroupDTO>(GroupMap.toDTO(group, members)));
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class CreateGroupController extends BaseController {
  constructor(private useCase: CreateGroupUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: userId } = req.decoded;
    if (req.body.id !== undefined && req.body.id !== null && !isValidUuid(req.body.id)) {
      return this.clientError(res, 'Invalid UUID provided for group id');
    }
    const result = await this.useCase.execute({
      id: req.body.id || undefined,
      userId,
      name: req.body.name,
      description: req.body.description,
    });

    if (result.isLeft()) {
      const error = result.value;
      if (error instanceof GroupErrors.ValidationError) {
        return this.clientError(res, error.getErrorValue().message);
      }
      return this.fail(res, error.getErrorValue());
    }

    return this.ok(res, result.value.getValue());
  }
}

const createGroupUseCase = new CreateGroupUseCase(groupsRepo);
const createGroupController = new CreateGroupController(createGroupUseCase);

export { createGroupUseCase, createGroupController };
