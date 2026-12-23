
import { UpdateDTO } from "../../dtos";
import { Percentage } from "../../../../shared/domain/Percentage";
import { Balance } from "../../../../shared/domain/Balance";
import { Money } from "../../../../shared/domain/Money";
import { Interface as IEnvelopeRepo } from "../../repos/Interface";
import { Interface as IFixedExpenseRepo } from "../../../fixed-expenses/repos/Interface";
import { Interface as IIncomeRepo } from "../../../incomes/repos/Interface";
import { Color } from "../../../../shared/domain/Color";
import { AppError } from "../../../../shared/core/AppError";
import { left, Result, right } from "../../../../shared/core/Result";
import { UseCase } from "../../../../shared/core/UseCase";
import { UpdateErrors } from "./UpdateErrors";
import { UpdateResponse } from "./UpdateResponse";



export class UpdateUseCase implements UseCase<UpdateDTO, Promise<UpdateResponse>> {
    private readonly repo: IEnvelopeRepo;
    private readonly fixedExpenseRepo: IFixedExpenseRepo;
    private readonly incomeRepo: IIncomeRepo;

    constructor(repo: IEnvelopeRepo, fixedExpenseRepo: IFixedExpenseRepo, incomeRepo: IIncomeRepo) {
        this.repo = repo;
        this.fixedExpenseRepo = fixedExpenseRepo;
        this.incomeRepo = incomeRepo;
    }
    async execute(data: UpdateDTO): Promise<Promise<UpdateResponse>> {
        try {

            const envelope = await this.repo.getById(data.request.id.toString(), data.request.userId.toString());
            if (!envelope) {
                return left(
                    new UpdateErrors.NotFound(data.request.id.toString())
                ) as UpdateResponse;
            }

            const nextAllocationType =
                data.fieldUpdate.allocationType === 'fixed'
                    ? 'fixed'
                    : data.fieldUpdate.allocationType === 'percentage'
                        ? 'percentage'
                        : envelope.allocationType;

            const colorOrError = Color.create({ color: data.fieldUpdate.color });
            const percentageOrError = Percentage.create({
                percentage: nextAllocationType === 'fixed' ? 0 : (data.fieldUpdate.percentage ?? envelope.percentage.value),
            });
            const fixedAmountOrError =
                nextAllocationType === 'fixed' && envelope.name.value !== 'debts'
                    ? Balance.create({ balance: data.fieldUpdate.fixedAmount ?? envelope.fixedAmount?.value ?? 0 })
                    : null;

            const resultsToCombine: Result<any>[] = [colorOrError, percentageOrError];
            if (fixedAmountOrError) {
                resultsToCombine.push(fixedAmountOrError);
            }

            const dtoResult = Result.combine(resultsToCombine);

            if (dtoResult.isFailure) {
                return left(Result.fail<void>(dtoResult.getErrorValue())) as UpdateResponse;
            }

            const color: Color = colorOrError.getValue();
            const percentage: Percentage = percentageOrError.getValue();

            envelope.updateColor(color);
            if (envelope.name.value !== 'debts') {
                if (nextAllocationType === 'fixed') {
                    envelope.updateAllocationType('fixed');
                    envelope.updateFixedAmount(fixedAmountOrError!.getValue());
                    envelope.updatePercentage(percentage);
                } else {
                    const currentTotal = await this.repo.getTotalPercentage(
                        data.request.userId.toString(),
                        data.request.id.toString()
                    );
                    const totalWithNew = Money.round(Money.addPercentages(currentTotal, percentage.value));
                    if (Money.compare(totalWithNew, 100) > 0) {
                        return left(
                            new UpdateErrors.ExceedsTotalPercentageError(totalWithNew)
                        ) as UpdateResponse;
                    }

                    envelope.updateAllocationType('percentage');
                    envelope.updateFixedAmount(undefined);
                    envelope.updatePercentage(percentage);
                }
            }

            const update = await this.repo.update(data.request.id.toString(), envelope);
            if (update) return right(Result.ok<void>()) as UpdateResponse;

            return left(
                new UpdateErrors.UpdateError(data.request.id.toString())
            ) as UpdateResponse;

        } catch (err) {
            return left(new AppError.UnexpectedError(err)) as UpdateResponse;
        }
    }

}
