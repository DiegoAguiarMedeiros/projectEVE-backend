
import { Balance } from "../../../../shared/domain/Balance";
import { Description } from "../../../../shared/domain/Description";
import { CreateResponse } from "./CreateResponse";
import { UseCase } from "../../../../shared/core/UseCase";
import { left, Result, right } from "../../../../shared/core/Result";
import { AppError } from "../../../../shared/core/AppError";
import { Interface as ITransactionsRepo } from "../../repos/Interface";
import { Interface as IenvelopeRepo } from "../../../envelopes/repos/Interface";
import { CreateDTO } from "../../dtos";
import { Transactions, PaymentMethod, TransactionsStatus, TransactionEntryProps, aggregateEntries, parseDateOnly } from "../../domain";
import { TransactionsType } from "../../domain/TransactionsType";
import { UniqueEntityID } from "../../../../shared/domain/UniqueEntityID";
import { Id } from "../../../../shared/domain/Id";
import { CreateErrors } from "./CreateErrors";

export class CreateUseCase implements UseCase<CreateDTO, Promise<CreateResponse>> {
  private repo: ITransactionsRepo;
  private envelopeRepo: IenvelopeRepo;
  constructor(repo: ITransactionsRepo, envelopeRepo: IenvelopeRepo) {
    this.repo = repo;
    this.envelopeRepo = envelopeRepo;
  }

  async execute(request: CreateDTO): Promise<CreateResponse> {

    const hasCustomEntries = Array.isArray(request.entries) && request.entries.length > 0;
    const defaultStatus: TransactionsStatus = request.status ?? 'transaction.status.pending';

    let normalizedEntries: TransactionEntryProps[] = [];
    let resolvedAmount: number = Number(request.amount);
    let resolvedDate: Date;
    let resolvedStatus: TransactionsStatus = defaultStatus;
    let completedAmount: number = 0;

    if (hasCustomEntries) {
      normalizedEntries = request.entries!.map((entry) => ({
        amount: Number(entry.amount),
        date: parseDateOnly(entry.date),
        note: entry.note,
        status: entry.status ?? defaultStatus,
      }));
      const agg = aggregateEntries(normalizedEntries);
      resolvedAmount = agg.totalAmount;
      resolvedDate = agg.latestDate;
      resolvedStatus = agg.status;
      completedAmount = agg.completedAmount;
    } else {
      resolvedDate = parseDateOnly(request.date);
      resolvedAmount = Number(request.amount);
      resolvedStatus = defaultStatus;
      completedAmount = resolvedStatus === 'transaction.status.completed' ? resolvedAmount : 0;
      normalizedEntries = [
        {
          amount: resolvedAmount,
          date: resolvedDate,
          status: resolvedStatus,
        },
      ];
    }

    const ProcessedIncomesIdOrError = Id.create(new UniqueEntityID(request.processedIncomesId ? request.processedIncomesId : undefined));
    const EnvelopeIdOrError = Id.create(new UniqueEntityID(request.envelopeId));
    const CreditCardIdOrError = request.creditCardId ? Id.create(new UniqueEntityID(request.creditCardId)) : null;
    const DebtIdOrError = request.debtId ? Id.create(new UniqueEntityID(request.debtId)) : null;
    const DescriptionOrError = Description.create({ description: request.description });
    const AmountOrError = Balance.create({ balance: resolvedAmount });

    const dtoResult = Result.combine([
      EnvelopeIdOrError, DescriptionOrError, AmountOrError, ProcessedIncomesIdOrError
    ]);

    if (dtoResult.isFailure) {
      return left(Result.fail<void>(dtoResult.getErrorValue())) as CreateResponse;
    }

    const processedIncomesId: Id = ProcessedIncomesIdOrError.getValue();
    const envelopeId: Id = EnvelopeIdOrError.getValue();
    const description: Description = DescriptionOrError.getValue();
    const amount: Balance = AmountOrError.getValue();
    const date: Date = resolvedDate;
    const referenceYear: number = request.referenceYear != null ? Number(request.referenceYear) : resolvedDate.getFullYear();
    const referenceMonth: number = request.referenceMonth != null ? Number(request.referenceMonth) : resolvedDate.getMonth() + 1;
    const type: TransactionsType = request.type;
    const status: TransactionsStatus = resolvedStatus;
    const paymentMethod: PaymentMethod = request.paymentMethod;

    try {

      const envelope = request.userId
        ? await this.envelopeRepo.getById(request.envelopeId, request.userId)
        : await this.envelopeRepo.getOnlyById(request.envelopeId);

      if (!envelope) {
        return left(new CreateErrors.EnvelopeNotFound(request.envelopeId));
      }

      const creditCardId = CreditCardIdOrError ? CreditCardIdOrError.getValue() : undefined;

      const debtId = DebtIdOrError ? DebtIdOrError.getValue() : undefined;

      const transactionOrError: Result<Transactions> = Transactions.create({
        processedIncomesId: request.processedIncomesId ? processedIncomesId : undefined,
        creditCardId: request.creditCardId ? creditCardId : undefined,
        debtId: request.debtId ? debtId : undefined,
        envelopeId,
        description,
        amount,
        date,
        referenceYear,
        referenceMonth,
        type,
        status,
        paymentMethod,
        isTranslatable: request.isTranslatable ?? false,
        entries: normalizedEntries,
      });

      if (transactionOrError.isFailure) {
        return left(
          Result.fail<Transactions>(transactionOrError.getErrorValue().toString())
        ) as CreateResponse;
      }

      const transaction: Transactions = transactionOrError.getValue();

      if (request.type === 'Debit' && completedAmount > 0) {
        const currentBalance = await this.envelopeRepo.getAmount(request.envelopeId, referenceYear, referenceMonth);
        const available = currentBalance !== null ? Number(currentBalance) : 0;

        if (completedAmount > available) {
          return left(new CreateErrors.ExceedsEnvelopeBudget());
        }
      }

      await this.repo.create(transaction);
      if (completedAmount > 0) {
        const delta = request.type === "Debit" ? -completedAmount : completedAmount;
        await this.envelopeRepo.adjustAmount(
          request.envelopeId,
          delta,
          referenceYear,
          referenceMonth
        );
      }


      return right(Result.ok<Transactions>(transaction))

    } catch (err) {
      return left(new AppError.UnexpectedError(err)) as CreateResponse;
    }
  }
}