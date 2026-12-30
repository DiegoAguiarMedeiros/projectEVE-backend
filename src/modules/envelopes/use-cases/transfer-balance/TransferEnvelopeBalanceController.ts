import { Response } from "express";
import { TransferEnvelopeBalanceUseCase } from "./TransferEnvelopeBalanceUseCase";
import { DecodedExpressRequest } from "../../../../shared/infrastructure/http/models/DecodedExpressRequest";
import { BaseController } from "../../../../shared/infrastructure/http/models/BaseController";
import { TextUtils } from "../../../../shared/utils/TextUtils";
import { isValidUuid } from "../../../../shared/utils/UuidUtils";

import { TransferEnvelopeBalanceErrors } from "./TransferEnvelopeBalanceErrors";

export class TransferEnvelopeBalanceController extends BaseController {
    constructor(private useCase: TransferEnvelopeBalanceUseCase) {
        super();
    }

    async executeImpl(req: DecodedExpressRequest, res: Response): Promise<void | any> {
        const { id: transferId, debitTransactionId, creditTransactionId, fromEnvelopeId, toEnvelopeId, amount, year, month } = req.body;
        const { id: userId } = req.decoded;

        if (transferId !== undefined && transferId !== null && !isValidUuid(transferId)) {
            return this.clientError(res, "Invalid UUID provided for transfer id");
        }
        if (debitTransactionId !== undefined && debitTransactionId !== null && !isValidUuid(debitTransactionId)) {
            return this.clientError(res, "Invalid UUID provided for debitTransactionId");
        }
        if (creditTransactionId !== undefined && creditTransactionId !== null && !isValidUuid(creditTransactionId)) {
            return this.clientError(res, "Invalid UUID provided for creditTransactionId");
        }

        try {
            const result = await this.useCase.execute({
                id: transferId || undefined,
                debitTransactionId: debitTransactionId || undefined,
                creditTransactionId: creditTransactionId || undefined,
                userId,
                fromEnvelopeId: TextUtils.sanitize(fromEnvelopeId),
                toEnvelopeId: TextUtils.sanitize(toEnvelopeId),
                amount: Number(amount),
                year: Number(year),
                month: Number(month),
            });

            if (result.isLeft()) {
                const error = result.value;


                switch (error.constructor) {
                    case TransferEnvelopeBalanceErrors.EnvelopeNotFoundError:
                        return this.notFound(res, error.getErrorValue().message);
                    case TransferEnvelopeBalanceErrors.InvalidTransferError:
                    case TransferEnvelopeBalanceErrors.InsufficientFundsError:
                        return this.clientError(res, error.getErrorValue().message);
                    default:
                        return this.fail(res, error.getErrorValue().message);
                }
            }

            return this.ok(res);
        } catch (err) {
            return this.fail(res, err as string | Error)
        }
    }
}
