import { TransactionsStatus, aggregateEntries } from "../../domain";
import { Money } from "../../../../shared/domain/Money";
import { Interface as ITransactionsRepo } from "../../repos/Interface";
import { Interface as IEnvelopeRepo } from "../../../envelopes/repos/Interface";
import { Interface as IDebtRepo } from "../../../debts/repos/Interface";
import { left, Result, right } from "../../../../shared/core/Result";
import { UseCase } from "../../../../shared/core/UseCase";
import { AppError } from "../../../../shared/core/AppError";
import { UpdateStatusErrors } from "./UpdateStatusErrors";
import { UpdateStatusResponse } from "./UpdateStatusResponse";
import { UpdateStatusDTO } from "../../dtos";
import { BillSplitService } from "../../services/BillSplitService";


export class UpdateStatusUseCase implements UseCase<UpdateStatusDTO, Promise<UpdateStatusResponse>> {
    private repo: ITransactionsRepo;
    private envelopeRepo: IEnvelopeRepo;
    private debtRepo: IDebtRepo;
    private billSplitService?: BillSplitService;

    constructor(
        repo: ITransactionsRepo,
        envelopeRepo: IEnvelopeRepo,
        debtRepo: IDebtRepo,
        billSplitService?: BillSplitService
    ) {
        this.repo = repo;
        this.envelopeRepo = envelopeRepo;
        this.debtRepo = debtRepo;
        this.billSplitService = billSplitService;
    }

    async execute(data: UpdateStatusDTO): Promise<Promise<UpdateStatusResponse>> {

        try {

            const transaction = await this.repo.getById(data.request.id, data.request.userId);
            if (!transaction) {
                return left(
                    new UpdateStatusErrors.NotFound(data.request.id)
                ) as UpdateStatusResponse;
            }

            const oldStatus: TransactionsStatus = transaction.status;
            const newStatus: TransactionsStatus = data.fieldUpdate.status ? data.fieldUpdate.status : transaction.status;

            const entries = transaction.entries ?? [];
            const oldCompletedAmount = entries.length > 0
                ? aggregateEntries(entries).completedAmount
                : (oldStatus === 'transaction.status.completed' ? Number(transaction.amount.value) : 0);
            const newCompletedAmount = newStatus === 'transaction.status.completed'
                ? Number(transaction.amount.value)
                : 0;
            const completedDelta = Money.subtract(newCompletedAmount, oldCompletedAmount);

            if (
                Money.toCents(completedDelta) > 0 &&
                transaction.type === 'Debit'
            ) {
                const year = transaction.referenceYear;
                const month = transaction.referenceMonth;
                const currentBalance = await this.envelopeRepo.getAmount(transaction.envelopeId.value, year, month);
                const available = currentBalance !== null ? Money.round(currentBalance) : 0;

                if (Money.compare(completedDelta, available) > 0) {
                    return left(new UpdateStatusErrors.ExceedsEnvelopeBudget()) as UpdateStatusResponse;
                }
            }

            await this.repo.updateStatus(transaction.id.toString(), newStatus);

            if (completedDelta !== 0) {
                const year = transaction.referenceYear;
                const month = transaction.referenceMonth;
                const isDebit = transaction.type === 'Debit';
                const delta = isDebit ? -completedDelta : completedDelta;
                await this.envelopeRepo.adjustAmount(transaction.envelopeId.value, delta, year, month);
            }

            if (oldStatus !== newStatus && transaction.debtId) {
                const becomingCompleted = newStatus === 'transaction.status.completed';
                const wasCompleted = oldStatus === 'transaction.status.completed';

                if (becomingCompleted) {
                    await this.debtRepo.updateInstallmentsPaid(transaction.debtId.value, 1);
                } else if (wasCompleted) {
                    await this.debtRepo.updateInstallmentsPaid(transaction.debtId.value, -1);
                }
            }

            if (oldStatus !== newStatus && this.billSplitService) {
                await this.billSplitService.handleParticipantTransactionStatusChange(
                    transaction.id.toString(),
                    newStatus
                );
            }

            return right(Result.ok<void>()) as UpdateStatusResponse;

        } catch (err) {
            return left(new AppError.UnexpectedError(err)) as UpdateStatusResponse;
        }
    }

}