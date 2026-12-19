import { PaymentMethod, TransactionEntryProps, TransactionsStatus, aggregateEntries, parseDateOnly, isCardPaymentMethod } from "../../domain";
import { Interface as ITransactionsRepo } from "../../repos/Interface";
import { Interface as IEnvelopeRepo } from "../../../envelopes/repos/Interface";
import { Balance } from "../../../../shared/domain/Balance";
import { Money } from "../../../../shared/domain/Money";
import { left, Result, right } from "../../../../shared/core/Result";
import { UseCase } from "../../../../shared/core/UseCase";
import { Description } from "../../../../shared/domain/Description";
import { Id } from "../../../../shared/domain/Id";
import { UniqueEntityID } from "../../../../shared/domain/UniqueEntityID";
import { AppError } from "../../../../shared/core/AppError";
import { TransactionsMap } from "../../mappers";
import { UpdateErrors } from "./UpdateErrors";
import { UpdateResponse } from "./UpdateResponse";
import { UpdateDTO } from "../../dtos";
import { DomainEvents } from "../../../../shared/domain/events/DomainEvents";
import { BillSplitService } from "../../services/BillSplitService";


export class UpdateUseCase implements UseCase<UpdateDTO, Promise<UpdateResponse>> {
    private repo: ITransactionsRepo;
    private domainEvents: any;
    private envelopeRepo: IEnvelopeRepo;
    private billSplitService?: BillSplitService;

    constructor(
        repo: ITransactionsRepo,
        domainEvents: DomainEvents,
        envelopeRepo: IEnvelopeRepo,
        billSplitService?: BillSplitService
    ) {
        this.repo = repo;
        this.domainEvents = domainEvents;
        this.envelopeRepo = envelopeRepo;
        this.billSplitService = billSplitService;
    }
    async execute(data: UpdateDTO): Promise<Promise<UpdateResponse>> {
        try {

            const transaction = await this.repo.getById(data.request.id.toString(), data.request.userId.toString());
            if (!transaction) {
                return left(
                    new UpdateErrors.NotFound(data.request.id.toString())
                ) as UpdateResponse;
            }

            const DescriptionOrError = Description.create({ description: data.fieldUpdate.description ? data.fieldUpdate.description : transaction.description.value });
            DescriptionOrError.isFailure ? console.error(DescriptionOrError.getErrorValue()) : '';

            const envelope = typeof this.envelopeRepo.getById === 'function'
                ? await this.envelopeRepo.getById(transaction.envelopeId.value, data.request.userId.toString())
                : null;
            const envelopeName = envelope?.name?.value;
            const isLegacyEnvelope = envelopeName === 'debts' || envelopeName === 'goals';

            const hasEntriesUpdate = !isLegacyEnvelope && Array.isArray(data.fieldUpdate.entries) && data.fieldUpdate.entries.length > 0;
            const referenceYear: number = data.fieldUpdate.referenceYear != null
                ? Number(data.fieldUpdate.referenceYear)
                : transaction.referenceYear;
            const referenceMonth: number = data.fieldUpdate.referenceMonth != null
                ? Number(data.fieldUpdate.referenceMonth)
                : transaction.referenceMonth;

            if (hasEntriesUpdate) {
                if (DescriptionOrError.isFailure) {
                    return left(Result.fail<void>(String(DescriptionOrError.getErrorValue()))) as UpdateResponse;
                }

                const normalizedEntries: TransactionEntryProps[] = data.fieldUpdate.entries!.map((entry) => {
                    const entryPaymentMethod = entry.paymentMethod ?? data.fieldUpdate.paymentMethod;
                    const entryCreditCardId = isCardPaymentMethod(entryPaymentMethod)
                        ? (entry.creditCardId ?? (entry.paymentMethod ? undefined : data.fieldUpdate.creditCardId))
                        : undefined;
                    return {
                        id: entry.id,
                        transactionId: transaction.id.toString(),
                        amount: Number(entry.amount),
                        date: parseDateOnly(entry.date),
                        note: entry.note,
                        status: entry.status ?? transaction.status,
                        paymentMethod: entryPaymentMethod,
                        creditCardId: entryCreditCardId,
                    };
                });

                const newAgg = aggregateEntries(normalizedEntries);
                const AmountOrError = Balance.create({ balance: newAgg.totalAmount });
                if (AmountOrError.isFailure) {
                    return left(Result.fail<void>(String(AmountOrError.getErrorValue()))) as UpdateResponse;
                }

                const existingEntries = transaction.entries ?? [];
                const oldCompletedAmount = existingEntries.length > 0
                    ? aggregateEntries(existingEntries).completedAmount
                    : (transaction.status === 'transaction.status.completed' ? Number(transaction.amount.value) : 0);

                const completedDelta = Money.subtract(newAgg.completedAmount, oldCompletedAmount);

                if (transaction.type === 'Debit' && Money.toCents(completedDelta) > 0) {
                    const currentBalance = await this.envelopeRepo.getAmount(transaction.envelopeId.value, referenceYear, referenceMonth);
                    const available = currentBalance !== null ? Money.round(currentBalance) : 0;

                    if (Money.compare(completedDelta, available) > 0) {
                        return left(new UpdateErrors.ExceedsEnvelopeBudget()) as UpdateResponse;
                    }
                }

                if (data.fieldUpdate.description) transaction.updateDescription(DescriptionOrError.getValue());
                transaction.updateAmount(AmountOrError.getValue());
                transaction.updateDate(newAgg.latestDate);
                transaction.updateStatus(newAgg.status);
                if (data.fieldUpdate.referenceYear != null) transaction.updateReferenceYear(referenceYear);
                if (data.fieldUpdate.referenceMonth != null) transaction.updateReferenceMonth(referenceMonth);
                transaction.updatePaymentMethod(newAgg.paymentMethod);
                transaction.updateCreditCardId(
                    newAgg.creditCardId
                        ? Id.create(new UniqueEntityID(newAgg.creditCardId)).getValue()
                        : undefined
                );

                const updateData = await this.repo.update(transaction.id.toString(), transaction);
                if (!updateData) {
                    return left(new UpdateErrors.UpdateError(transaction.id.toString())) as UpdateResponse;
                }

                if (this.repo.replaceEntries) {
                    await this.repo.replaceEntries(transaction.id.toString(), normalizedEntries);
                }

                if (completedDelta !== 0) {
                    const envelopeDelta = transaction.type === 'Debit' ? -completedDelta : completedDelta;
                    await this.envelopeRepo.adjustAmount(
                        transaction.envelopeId.value,
                        envelopeDelta,
                        referenceYear,
                        referenceMonth
                    );
                }

                if (this.billSplitService) {
                    await this.billSplitService.handleParticipantTransactionStatusChange(
                        transaction.id.toString(),
                        newAgg.status
                    );
                }

                return right(Result.ok<void>()) as UpdateResponse;
            }

            const AmountOrError = Balance.create({ balance: data.fieldUpdate.amount ? data.fieldUpdate.amount : transaction.amount.value });
            AmountOrError.isFailure ? console.error(AmountOrError.getErrorValue()) : '';

            const dtoResult = Result.combine([
                DescriptionOrError, AmountOrError
            ]);

            if (dtoResult.isFailure) {
                return left(Result.fail<void>(dtoResult.getErrorValue())) as UpdateResponse;
            }

            const description: Description = DescriptionOrError.getValue();
            const amount: Balance = AmountOrError.getValue();
            const date: Date = data.fieldUpdate.date
                ? (typeof data.fieldUpdate.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.fieldUpdate.date)
                    ? new Date(`${data.fieldUpdate.date}T12:00:00`)
                    : new Date(data.fieldUpdate.date))
                : transaction.date;
            const status: TransactionsStatus = data.fieldUpdate.status ? data.fieldUpdate.status : transaction.status;

            const oldAmount = transaction.amount;
            const oldStatus = transaction.status;

            if (transaction.type === 'Debit' && status === 'transaction.status.completed') {
                const wasCompleted = oldStatus === 'transaction.status.completed';
                const additionalDeduction = wasCompleted
                    ? Money.subtract(amount.value, oldAmount.value)
                    : amount.value;

                if (Money.toCents(additionalDeduction) > 0) {
                    const currentBalance = await this.envelopeRepo.getAmount(transaction.envelopeId.value, referenceYear, referenceMonth);
                    const available = currentBalance !== null ? Money.round(currentBalance) : 0;

                    if (Money.compare(additionalDeduction, available) > 0) {
                        return left(new UpdateErrors.ExceedsEnvelopeBudget()) as UpdateResponse;
                    }
                }
            }

            if (data.fieldUpdate.description) transaction.updateDescription(description)
            if (data.fieldUpdate.amount) transaction.updateAmount(amount)
            if (data.fieldUpdate.date) transaction.updateDate(date)
            if (data.fieldUpdate.referenceYear != null) transaction.updateReferenceYear(referenceYear)
            if (data.fieldUpdate.referenceMonth != null) transaction.updateReferenceMonth(referenceMonth)
            if (data.fieldUpdate.status) transaction.updateStatus(status)
            if (data.fieldUpdate.paymentMethod) transaction.updatePaymentMethod(data.fieldUpdate.paymentMethod)
            if (data.fieldUpdate.creditCardId !== undefined) {
                const creditCardId = data.fieldUpdate.creditCardId
                    ? Id.create(new UniqueEntityID(data.fieldUpdate.creditCardId)).getValue()
                    : undefined;
                transaction.updateCreditCardId(creditCardId);
            }

            transaction.update(transaction, oldAmount, transaction.amount, oldStatus, new UniqueEntityID(data.request.userId))


            const updateData = await this.repo.update(transaction.id.toString(), transaction);
            const currentEntries = transaction.entries ?? [];
            if (updateData && currentEntries.length === 1 && currentEntries[0].id && this.repo.updateEntry) {
                await this.repo.updateEntry(currentEntries[0].id, {
                    amount: Number(transaction.amount.value),
                    date: transaction.date,
                    status: transaction.status,
                    paymentMethod: transaction.paymentMethod,
                    creditCardId: transaction.creditCardId?.value,
                });
            }
            this.domainEvents.dispatchEventsForAggregate(transaction.id);
            if (updateData) {
                if (oldStatus !== transaction.status && this.billSplitService) {
                    await this.billSplitService.handleParticipantTransactionStatusChange(
                        transaction.id.toString(),
                        transaction.status
                    );
                }
                return right(Result.ok<void>()) as UpdateResponse;
            }

            return left(
                new UpdateErrors.UpdateError(transaction.id.toString())
            ) as UpdateResponse;


        } catch (err) {
            return left(new AppError.UnexpectedError(err)) as UpdateResponse;
        }
    }

}