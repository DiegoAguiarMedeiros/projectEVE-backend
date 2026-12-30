import { AppError } from "../../../../shared/core/AppError";
import { Either, left, right } from "../../../../shared/core/Result";
import { Money } from "../../../../shared/domain/Money";
import { Interface as IEnvelopesRepository } from "../../repos/Interface";
import { CreateUseCase } from "../../../transactions/use-cases/create/CreateUseCase";
import { deriveDeterministicUuid } from "../../../../shared/utils/UuidUtils";
import { TransferEnvelopeBalanceErrors } from "./TransferEnvelopeBalanceErrors";

interface Request {
    id?: string;
    debitTransactionId?: string;
    creditTransactionId?: string;
    userId: string;
    fromEnvelopeId: string;
    toEnvelopeId: string;
    amount: number;
    year: number;
    month: number;
}

type Response = Either<
    AppError.UnexpectedError |
    TransferEnvelopeBalanceErrors.EnvelopeNotFoundError |
    TransferEnvelopeBalanceErrors.InvalidTransferError |
    TransferEnvelopeBalanceErrors.InsufficientFundsError,
    null
>;

export class TransferEnvelopeBalanceUseCase {
    constructor(
        private envelopesRepository: IEnvelopesRepository,
        private createTransactionUseCase: CreateUseCase
    ) { }

    async execute({
        id,
        debitTransactionId,
        creditTransactionId,
        userId,
        fromEnvelopeId,
        toEnvelopeId,
        amount,
        year,
        month,
    }: Request): Promise<Response> {
        const normalizedAmount = Money.round(amount);
        if (Money.toCents(normalizedAmount) <= 0) {
            return left(new TransferEnvelopeBalanceErrors.InvalidTransferError("Amount must be greater than zero"));
        }

        if (fromEnvelopeId === toEnvelopeId) {
            return left(new TransferEnvelopeBalanceErrors.InvalidTransferError("Cannot transfer to the same envelope"));
        }

        const fromEnvelope = await this.envelopesRepository.getById(fromEnvelopeId, userId);
        if (!fromEnvelope) {
            return left(new TransferEnvelopeBalanceErrors.EnvelopeNotFoundError("Source envelope not found"));
        }

        const toEnvelope = await this.envelopesRepository.getById(toEnvelopeId, userId);
        if (!toEnvelope) {
            return left(new TransferEnvelopeBalanceErrors.EnvelopeNotFoundError("Destination envelope not found"));
        }

        // Get current amounts for the specific month/year to validate sufficient funds
        const fromAmount = await this.envelopesRepository.getAmount(fromEnvelopeId, year, month);
        const currentFromAmount = fromAmount !== null ? Money.round(fromAmount) : 0;

        if (Money.compare(currentFromAmount, normalizedAmount) < 0) {
            return left(new TransferEnvelopeBalanceErrors.InsufficientFundsError("Insufficient funds in source envelope"));
        }

        // Create transfer date (clamped to valid day of target month)
        const maxDay = new Date(year, month, 0).getDate();
        const transferDate = new Date(year, month - 1, Math.min(new Date().getDate(), maxDay));

        try {
            const resolvedDebitId = debitTransactionId || (id ? deriveDeterministicUuid(`${id}:debit`) : undefined);
            const resolvedCreditId = creditTransactionId || (id ? deriveDeterministicUuid(`${id}:credit`) : undefined);

            // Create debit transaction for source envelope
            const debitResult = await this.createTransactionUseCase.execute({
                id: resolvedDebitId,
                userId: userId,
                envelopeId: fromEnvelopeId,
                description: `transfer.sent_to|${toEnvelope.name.value}`,
                amount: normalizedAmount,
                date: transferDate,
                referenceYear: year,
                referenceMonth: month,
                type: "Debit",
                status: "transaction.status.completed",
                paymentMethod: "envelope.transaction.payment_method.Reallocation",
                isTranslatable: true
            });

            if (debitResult.isLeft()) {
                const error = debitResult.value;
                console.error("Debit transaction creation failed:", error);
                return left(new AppError.UnexpectedError(`Failed to create debit transaction: ${error.getErrorValue ? error.getErrorValue() : error}`));
            }

            // Create credit transaction for destination envelope
            const creditResult = await this.createTransactionUseCase.execute({
                id: resolvedCreditId,
                userId: userId,
                envelopeId: toEnvelopeId,
                description: `transfer.received_from|${fromEnvelope.name.value}`,
                amount: normalizedAmount,
                date: transferDate,
                referenceYear: year,
                referenceMonth: month,
                type: "Credit",
                status: "transaction.status.completed",
                paymentMethod: "envelope.transaction.payment_method.Reallocation",
                isTranslatable: true
            });

            if (creditResult.isLeft()) {
                const error = creditResult.value;
                console.error("Credit transaction creation failed:", error);
                // TODO: Consider rollback of debit transaction if credit fails
                return left(new AppError.UnexpectedError(`Failed to create credit transaction: ${error.getErrorValue ? error.getErrorValue() : error}`));
            }

            return right(null);
        } catch (err) {
            return left(new AppError.UnexpectedError(err));
        }
    }
}
