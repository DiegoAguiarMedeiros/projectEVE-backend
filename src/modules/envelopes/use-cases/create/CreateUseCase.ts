
import { Color } from "../../../../shared/domain/Color";
import { Percentage } from "../../../../shared/domain/Percentage";
import { Money } from "../../../../shared/domain/Money";
import { Interface as IEnvelopeRepo } from "../../repos/Interface";
import { AppError } from "../../../../shared/core/AppError";
import { left, Result, right } from "../../../../shared/core/Result";
import { UseCase } from "../../../../shared/core/UseCase";
import { Id } from "../../../../shared/domain/Id";
import { Name } from "../../../../shared/domain/Name";
import { UniqueEntityID } from "../../../../shared/domain/UniqueEntityID";
import { CreateErrors } from "./CreateErrors";
import { CreateResponse } from "./CreateResponse";
import { CreateDTO } from "../../dtos";
import { Envelopes } from "../../domain/Envelopes";
import { Balance } from "../../../../shared/domain/Balance";


export class CreateUseCase implements UseCase<CreateDTO, Promise<CreateResponse>> {
  private repo: IEnvelopeRepo;

  constructor(repo: IEnvelopeRepo) {
    this.repo = repo;
  }

  async execute(request: CreateDTO): Promise<CreateResponse> {
    const allocationType = request.allocationType === 'fixed' ? 'fixed' : 'percentage';
    const nameOrError = Name.create({ name: request.name });
    const userIdOrError = Id.create(new UniqueEntityID(request.userId));
    const colorOrError = Color.create({ color: request.color });
    const percentageOrError = Percentage.create({
      percentage: allocationType === 'fixed' ? 0 : (request.percentage ?? 0),
    });
    const orderOrError = Balance.create({ balance: request.order ?? 99 });
    const fixedAmountOrError =
      allocationType === 'fixed'
        ? Balance.create({ balance: request.fixedAmount ?? 0 })
        : null;

    const resultsToCombine: Result<any>[] = [
      nameOrError, userIdOrError, colorOrError, percentageOrError, orderOrError
    ];
    if (fixedAmountOrError) {
      resultsToCombine.push(fixedAmountOrError);
    }

    const dtoResult = Result.combine(resultsToCombine);

    if (dtoResult.isFailure) {
      return left(Result.fail<void>(dtoResult.getErrorValue())) as CreateResponse;
    }

    const name: Name = nameOrError.getValue();
    const userId: Id = userIdOrError.getValue();
    const color: Color = colorOrError.getValue();
    const percentage: Percentage = percentageOrError.getValue();
    const order: Balance = orderOrError.getValue();
    const fixedAmount: Balance | undefined = fixedAmountOrError?.getValue();

    try {

      if (request.id && typeof this.repo.getById === 'function') {
        const existing = await this.repo.getById(request.id, request.userId.toString());
        if (existing) {
          return right(Result.ok<void>());
        }
      }

      const checkname = await this.repo.checkName(request.name, request.userId.toString());
      if (checkname) {
        return left(
          new CreateErrors.NameTakenError(request.name)
        ) as CreateResponse;
      }

      if (allocationType === 'percentage' && percentage.scaledUnits > 0) {
        const currentTotal = await this.repo.getTotalPercentage(request.userId.toString());
        const totalWithNew = Money.round(Money.addPercentages(currentTotal, percentage.value));
        if (Money.compare(totalWithNew, 100) > 0) {
          return left(
            new CreateErrors.ExceedsTotalPercentageError(totalWithNew)
          ) as CreateResponse;
        }
      }

      const EnvelopesOrError: Result<Envelopes> = Envelopes.create({
        name,
        userId,
        color,
        percentage,
        allocationType,
        fixedAmount,
        order
      }, request.id ? new UniqueEntityID(request.id) : undefined);

      if (EnvelopesOrError.isFailure) {
        return left(
          Result.fail<Envelopes>(EnvelopesOrError.getErrorValue().toString())
        ) as CreateResponse;
      }

      const envelope: Envelopes = EnvelopesOrError.getValue();

      await this.repo.create(envelope);

      return right(Result.ok<void>())

    } catch (err) {
      return left(new AppError.UnexpectedError(err)) as CreateResponse;
    }
  }
}