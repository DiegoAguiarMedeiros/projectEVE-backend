
import { Balance } from "../../../../shared/domain/Balance";
import { Money } from "../../../../shared/domain/Money";
import { Description } from "../../../../shared/domain/Description";
import { CreateResponse } from "./CreateResponse";
import { UseCase } from "../../../../shared/core/UseCase";
import { left, Result, right } from "../../../../shared/core/Result";
import { AppError } from "../../../../shared/core/AppError";
import { Interface as ITransactionsRepo } from "../../repos/Interface";
import { Interface as IenvelopeRepo } from "../../../envelopes/repos/Interface";
import { CreateDTO } from "../../dtos";
import { Transactions, PaymentMethod, TransactionsStatus, TransactionEntryProps, aggregateEntries, parseDateOnly, isCardPaymentMethod } from "../../domain";
import { TransactionsType } from "../../domain/TransactionsType";
import { UniqueEntityID } from "../../../../shared/domain/UniqueEntityID";
import { Id } from "../../../../shared/domain/Id";
import { deriveDeterministicUuid } from "../../../../shared/utils/UuidUtils";
import { CreateErrors } from "./CreateErrors";

export class CreateUseCase implements UseCase<CreateDTO, Promise<CreateResponse>> {
  private repo: ITransactionsRepo;
  private envelopeRepo: IenvelopeRepo;
  constructor(repo: ITransactionsRepo, envelopeRepo: IenvelopeRepo) {
    this.repo = repo;
    this.envelopeRepo = envelopeRepo;
  }

  async execute(request: CreateDTO): Promise<CreateResponse> {

    // Idempotency check for client-generated UUIDs (safe retry after offline drop)
    if (request.id && typeof this.repo.getById === 'function') {
      const existing = request.userId
        ? await this.repo.getById(request.id, request.userId)
        : null;
      if (existing) {
        return right(Result.ok<Transactions>(existing));
      }
    }

    const hasCustomEntries = Array.isArray(request.entries) && request.entries.length > 0;
    const defaultStatus: TransactionsStatus = request.status ?? 'transaction.status.pending';

    let normalizedEntries: TransactionEntryProps[] = [];
    let resolvedAmount: number = Number(request.amount);
    let resolvedDate: Date;
    let resolvedStatus: TransactionsStatus = defaultStatus;
    let completedAmount: number = 0;
    let resolvedPaymentMethod: PaymentMethod | undefined = request.paymentMethod;
    let resolvedCreditCardId: string | undefined = request.creditCardId;

    if (hasCustomEntries) {
      normalizedEntries = request.entries!.map((entry, idx) => {
        const entryPaymentMethod = entry.paymentMethod ?? request.paymentMethod;
        const entryCreditCardId = isCardPaymentMethod(entryPaymentMethod)
          ? (entry.creditCardId ?? (entry.paymentMethod ? undefined : request.creditCardId))
          : undefined;
        return {
          id: entry.id || (request.id ? deriveDeterministicUuid(`${request.id}:entry:${idx}`) : undefined),
          amount: Number(entry.amount),
          date: parseDateOnly(entry.date),
          note: entry.note,
          status: entry.status ?? defaultStatus,
          paymentMethod: entryPaymentMethod,
          creditCardId: entryCreditCardId,
        };
      });
      const agg = aggregateEntries(normalizedEntries);
      resolvedAmount = agg.totalAmount;
      resolvedDate = agg.latestDate;
      resolvedStatus = agg.status;
      completedAmount = agg.completedAmount;
      resolvedPaymentMethod = agg.paymentMethod;
      resolvedCreditCardId = agg.creditCardId;
    } else {
      resolvedDate = parseDateOnly(request.date);
      resolvedAmount = Number(request.amount);
      resolvedStatus = defaultStatus;
      completedAmount = resolvedStatus === 'transaction.status.completed' ? resolvedAmount : 0;
      const singleCreditCardId = isCardPaymentMethod(request.paymentMethod)
        ? request.creditCardId
        : undefined;
      resolvedCreditCardId = singleCreditCardId;
      normalizedEntries = [
        {
          id: request.entryId || (request.id ? deriveDeterministicUuid(`${request.id}:entry:0`) : undefined),
          amount: resolvedAmount,
          date: resolvedDate,
          status: resolvedStatus,
          paymentMethod: request.paymentMethod,
          creditCardId: singleCreditCardId,
        },
      ];
    }

    const ProcessedIncomesIdOrError = Id.create(new UniqueEntityID(request.processedIncomesId ? request.processedIncomesId : undefined));
    const EnvelopeIdOrError = Id.create(new UniqueEntityID(request.envelopeId));
    const CreditCardIdOrError = resolvedCreditCardId ? Id.create(new UniqueEntityID(resolvedCreditCardId)) : null;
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
    const paymentMethod: PaymentMethod | undefined = resolvedPaymentMethod;

    try {

      const envelope = request.userId
        ? await this.envelopeRepo.getById(request.envelopeId, request.userId)
        : await this.envelopeRepo.getOnlyById(request.envelopeId);

      if (!envelope) {
        return left(new CreateErrors.EnvelopeNotFound(request.envelopeId));
      }

      const envelopeName = envelope.name?.value;
      const isLegacyEnvelope = envelopeName === 'debts' || envelopeName === 'goals';

      const creditCardId = CreditCardIdOrError ? CreditCardIdOrError.getValue() : undefined;

      const debtId = DebtIdOrError ? DebtIdOrError.getValue() : undefined;

      let finalAmount = amount;
      let finalDate = date;
      let finalStatus = status;
      let finalPaymentMethod = paymentMethod;
      let finalCreditCardId = resolvedCreditCardId ? creditCardId : undefined;
      let finalCompletedAmount = completedAmount;
      let finalEntries: TransactionEntryProps[] = normalizedEntries;

      if (isLegacyEnvelope) {
        const legacyAmountOrError = Balance.create({ balance: Number(request.amount) });
        if (legacyAmountOrError.isFailure) {
          return left(Result.fail<void>(String(legacyAmountOrError.getErrorValue()))) as CreateResponse;
        }
        finalAmount = legacyAmountOrError.getValue();
        finalDate = parseDateOnly(request.date);
        finalStatus = defaultStatus;
        finalPaymentMethod = request.paymentMethod;
        const legacyCardId =
          isCardPaymentMethod(request.paymentMethod) && request.creditCardId
            ? Id.create(new UniqueEntityID(request.creditCardId)).getValue()
            : undefined;
        finalCreditCardId = legacyCardId;
        finalCompletedAmount = finalStatus === 'transaction.status.completed' ? Number(finalAmount.value) : 0;
        finalEntries = [];
      }

      const transactionOrError: Result<Transactions> = Transactions.create({
        processedIncomesId: request.processedIncomesId ? processedIncomesId : undefined,
        creditCardId: finalCreditCardId,
        debtId: request.debtId ? debtId : undefined,
        envelopeId,
        description,
        amount: finalAmount,
        date: finalDate,
        referenceYear,
        referenceMonth,
        type,
        status: finalStatus,
        paymentMethod: finalPaymentMethod,
        isTranslatable: request.isTranslatable ?? false,
        entries: finalEntries,
      }, request.id ? new UniqueEntityID(request.id) : undefined);

      if (transactionOrError.isFailure) {
        return left(
          Result.fail<Transactions>(transactionOrError.getErrorValue().toString())
        ) as CreateResponse;
      }

      const transaction: Transactions = transactionOrError.getValue();

      if (request.type === 'Debit' && Money.toCents(finalCompletedAmount) > 0) {
        const currentBalance = await this.envelopeRepo.getAmount(request.envelopeId, referenceYear, referenceMonth);
        const available = currentBalance !== null ? Money.round(currentBalance) : 0;

        if (Money.compare(finalCompletedAmount, available) > 0) {
          return left(new CreateErrors.ExceedsEnvelopeBudget());
        }
      }

      await this.repo.create(transaction);
      if (finalCompletedAmount > 0) {
        const delta = request.type === "Debit" ? -finalCompletedAmount : finalCompletedAmount;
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