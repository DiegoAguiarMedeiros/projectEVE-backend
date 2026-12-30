
import { CreateDTO } from "../../dtos";
import { Interface as IIncomesRepo } from "../../repos/Interface";
import { Balance } from "../../../../shared/domain/Balance";
import { Description } from "../../../../shared/domain/Description";
import { Id } from "../../../../shared/domain/Id";
import { PaymentDay } from "../../../../shared/domain/PaymentDay";
import { UniqueEntityID } from "../../../../shared/domain/UniqueEntityID";
import { AppError } from "../../../../shared/core/AppError";
import { Result, left, right } from "../../../../shared/core/Result";
import { UseCase } from "../../../../shared/core/UseCase";
import { CreateResponse } from "./CreateResponse";
import { Incomes } from "../../domain";

export class CreateUseCase implements UseCase<CreateDTO, Promise<CreateResponse>> {
  private repo: IIncomesRepo;

  constructor(repo: IIncomesRepo) {
    this.repo = repo;
  }

  async execute(request: CreateDTO): Promise<CreateResponse> {
    const DescriptionOrError = Description.create({ description: request.description });
    const AmountOrError = Balance.create({ balance: request.amount });
    const UserIdOrError = Id.create(new UniqueEntityID(request.userId));
    const PaymentDayOrError = PaymentDay.create({ paymentDay: request.paymentDay });
    const dtoResult = Result.combine([
      DescriptionOrError, AmountOrError, UserIdOrError, PaymentDayOrError
    ]);

    if (dtoResult.isFailure) {
      return left(Result.fail<void>(dtoResult.getErrorValue())) as CreateResponse;
    }

    const userId: Id = UserIdOrError.getValue();
    const description: Description = DescriptionOrError.getValue();
    const amount: Balance = AmountOrError.getValue();
    const paymentDay: PaymentDay = PaymentDayOrError.getValue();

  
    try {
      if (request.id && typeof this.repo.getById === 'function') {
        const existing = await this.repo.getById(request.id, request.userId);
        if (existing) {
          return right(Result.ok<void>());
        }
      }

      const incomeOrError: Result<Incomes> = Incomes.create({
        userId,
        description,
        amount,
        paymentDay,
      }, request.id ? new UniqueEntityID(request.id) : undefined);

      if (incomeOrError.isFailure) {
        return left(
          Result.fail<Incomes>(incomeOrError.getErrorValue().toString())
        ) as CreateResponse;
      }

      const incomes: Incomes = incomeOrError.getValue();

      await this.repo.create(incomes);

      return right(Result.ok<void>())

    } catch (err) {
      return left(new AppError.UnexpectedError(err)) as CreateResponse;
    }
  }
}