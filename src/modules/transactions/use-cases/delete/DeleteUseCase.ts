import { DeleteDTO } from "../../dtos";
import { aggregateEntries } from "../../domain";
import { Interface as ITransactionRepo} from "../../repos/Interface";
import { Repository as IEnvelopeRepo } from "../../../envelopes/repos/implementation/Repository";
import { Interface as IDebtRepo } from "../../../debts/repos/Interface";
import { AppError } from "../../../../shared/core/AppError";
import { left, Result, right } from "../../../../shared/core/Result";
import { UseCase } from "../../../../shared/core/UseCase";
import { DeleteErrors } from "./DeleteErrors";
import { DeleteResponse } from "./DeleteResponse";
import { BillSplitService } from "../../services/BillSplitService";



export class DeleteUseCase implements UseCase<DeleteDTO, Promise<DeleteResponse>> {
    private repo: ITransactionRepo;
    private envelopeRepo: IEnvelopeRepo;
    private debtRepo?: IDebtRepo;
    private billSplitService?: BillSplitService;

    constructor(
        repo: ITransactionRepo,
        envelopeRepo: IEnvelopeRepo,
        debtRepo?: IDebtRepo,
        billSplitService?: BillSplitService
    ) {
        this.repo = repo;
        this.envelopeRepo = envelopeRepo;
        this.debtRepo = debtRepo;
        this.billSplitService = billSplitService;
    }
    async execute(request: DeleteDTO): Promise<DeleteResponse> {

        try {
            const transaction = await this.repo.getById(request.id.toString(), request.userId.toString());

            if (!transaction) {
                return left(
                    new DeleteErrors.NotFound(request.id.toString())
                ) as DeleteResponse;
            }

            const entries = transaction.entries ?? [];
            const completedAmount = entries.length > 0
                ? aggregateEntries(entries).completedAmount
                : (transaction.status === 'transaction.status.completed' ? Number(transaction.amount.value) : 0);

            if (completedAmount > 0) {
                const year = transaction.referenceYear;
                const month = transaction.referenceMonth;
                const delta = transaction.type === "Debit" ? completedAmount : -completedAmount;
                await this.envelopeRepo.adjustAmount(
                    transaction.envelopeId.value, delta, year, month
                );
            }

            if (transaction.status === 'transaction.status.completed' && transaction.debtId?.value && this.debtRepo) {
                await this.debtRepo.updateInstallmentsPaid(transaction.debtId.value, -1);
            }

            if (this.billSplitService) {
                await this.billSplitService.handleTransactionDeleted(request.id.toString());
            }

            await this.repo.delete(request.id.toString());
            return right(Result.ok<void>()) as DeleteResponse;

        } catch (err) {
            return left(new AppError.UnexpectedError(err)) as DeleteResponse;
        }
    }

}