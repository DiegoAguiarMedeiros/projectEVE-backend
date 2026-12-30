import { CreateErrors } from "./CreateErrors";
import { UniqueEntityID } from "../../../../shared/domain/UniqueEntityID";
import { AppError } from "../../../../shared/core/AppError";
import { UseCase } from "../../../../shared/core/UseCase";
import { CreateResponse } from "./CreateResponse";
import { Interface as ICreditCardRepo } from "../../repos/Interface";
import { Id } from "../../../../shared/domain/Id";
import { Name } from "../../../../shared/domain/Name";
import { Result, left, right } from "../../../../shared/core/Result";
import { CreateDTO } from "../../dtos";
import { Flag, CreditCard, CardType, isValidCardType } from "../../domain";

function parseInvoiceDay(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 31) return NaN;
  return num;
}

export class CreateUseCase implements UseCase<CreateDTO, Promise<CreateResponse>> {
  private creditCardRepo: ICreditCardRepo;

  constructor(creditCardRepo: ICreditCardRepo) {
    this.creditCardRepo = creditCardRepo;
  }

  async execute(request: CreateDTO): Promise<CreateResponse> {
    const nameOrError = Name.create({ name: request.name });
    const flagOrError = Flag.create({ flag: request.flag });
    const userIdOrError = Id.create(new UniqueEntityID(request.userId));

    const dtoResult = Result.combine([
      nameOrError, userIdOrError, flagOrError
    ]);

    if (dtoResult.isFailure) {
      return left(Result.fail<void>(dtoResult.getErrorValue())) as CreateResponse;
    }

    const name: Name = nameOrError.getValue();
    const flag: Flag = flagOrError.getValue();
    const userId: Id = userIdOrError.getValue();

    const cardType: CardType = request.type === undefined ? 'Credit' : (isValidCardType(request.type) ? request.type : ('' as any));
    if (!isValidCardType(cardType)) {
      return left(Result.fail<void>('Invalid card type')) as CreateResponse;
    }

    const supportsCredit = cardType === 'Credit' || cardType === 'Both';
    const closingDay = supportsCredit ? parseInvoiceDay(request.closingDay) : null;
    const dueDay = supportsCredit ? parseInvoiceDay(request.dueDay) : null;
    if (Number.isNaN(closingDay) || Number.isNaN(dueDay)) {
      return left(Result.fail<void>('Closing day and due day must be integers between 1 and 31')) as CreateResponse;
    }

    try {

      if (request.id && typeof this.creditCardRepo.getById === 'function') {
        const existing = await this.creditCardRepo.getById(request.id, request.userId.toString());
        if (existing) {
          return right(Result.ok<void>());
        }
      }

      const checkname = await this.creditCardRepo.checkName(request.name, request.userId.toString());
      if (checkname) {
        return left(
          new CreateErrors.NameTakenError(request.name)
        ) as CreateResponse;
      }

      const creditCardOrError: Result<CreditCard> = CreditCard.create({
        name,
        userId,
        flag,
        type: cardType,
        closingDay,
        dueDay,
        color: request.color ?? null,
        active: request.active,
      }, request.id ? new UniqueEntityID(request.id) : new UniqueEntityID());

      if (creditCardOrError.isFailure) {
        return left(
          Result.fail<CreditCard>(creditCardOrError.getErrorValue().toString())
        ) as CreateResponse;
      }

      const creditCard: CreditCard = creditCardOrError.getValue();

      await this.creditCardRepo.create(creditCard);

      return right(Result.ok<void>())

    } catch (err) {
      return left(new AppError.UnexpectedError(err)) as CreateResponse;
    }
  }
}