import { Response } from 'express';
import { AppError } from '../../../../shared/core/AppError';
import { Either, left, Result, right } from '../../../../shared/core/Result';
import { UseCase } from '../../../../shared/core/UseCase';
import { BaseController } from '../../../../shared/infrastructure/http/models/BaseController';
import { DecodedExpressRequest } from '../../../../shared/infrastructure/http/models/DecodedExpressRequest';
import { GroupSplitTransactionDTO } from '../../dtos';
import { groupsRepo } from '../../repos/implementation';
import { IGroupsRepository } from '../../repos/Interface';
import { GroupErrors } from '../GroupErrors';

export type GetGroupSplitsResponse = Either<
  AppError.UnexpectedError | GroupErrors.NotGroupMemberError,
  Result<GroupSplitTransactionDTO[]>
>;

export class GetGroupSplitsUseCase
  implements UseCase<{ groupId: string; userId: string }, Promise<GetGroupSplitsResponse>>
{
  constructor(private repo: IGroupsRepository) {}

  async execute(request: {
    groupId: string;
    userId: string;
  }): Promise<GetGroupSplitsResponse> {
    try {
      const member = await this.repo.getMember(request.groupId, request.userId);
      if (!member || member.status !== 'accepted') {
        return left(new GroupErrors.NotGroupMemberError());
      }

      const splits = await this.repo.getSplitsForGroup(request.groupId);
      return right(Result.ok<GroupSplitTransactionDTO[]>(splits));
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class GetGroupSplitsController extends BaseController {
  constructor(private useCase: GetGroupSplitsUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: userId } = req.decoded;
    const { groupId } = req.params as Record<string, string>;

    const result = await this.useCase.execute({ groupId, userId });
    if (result.isLeft()) {
      const error = result.value;
      if (error.constructor === GroupErrors.NotGroupMemberError) {
        return this.forbidden(res, error.getErrorValue().message);
      }
      return this.fail(res, error.getErrorValue().message);
    }

    return this.ok(res, result.value.getValue());
  }
}

const getGroupSplitsUseCase = new GetGroupSplitsUseCase(groupsRepo);
export const getGroupSplitsController = new GetGroupSplitsController(getGroupSplitsUseCase);
