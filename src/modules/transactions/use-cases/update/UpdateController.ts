import { Request, Response } from "express";
import { BaseController } from "../../../../shared/infrastructure/http/models/BaseController";
import { DecodedExpressRequest } from "../../../../shared/infrastructure/http/models/DecodedExpressRequest";
import { UpdateDTO } from "../../dtos";
import { UpdateErrors } from "./UpdateErrors";
import { UpdateUseCase } from "./UpdateUseCase";

export class UpdateController extends BaseController {
    private useCase: UpdateUseCase;

    constructor(useCase: UpdateUseCase) {
        super();
        this.useCase = useCase;
    }
    protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<void | any> {
        const params: any = req.params;
        const { id } = req.decoded;
        const dto: UpdateDTO = {
            request: {
                id: params.id,
                userId: id,
            },
            fieldUpdate: {
                description: req.body.description,
                amount: req.body.amount,
                date: req.body.date,
                referenceYear: req.body.referenceYear,
                referenceMonth: req.body.referenceMonth,
                type: req.body.type,
                status: req.body.status,
                paymentMethod: req.body.paymentMethod,
                creditCardId: req.body.creditCardId,
                entries: req.body.entries,
            }
        }

        try {
            const result = await this.useCase.execute(dto);

            if (result.isLeft()) {
                const error = result.value;

                switch (error.constructor) {
                    case UpdateErrors.AlreadyExist:
                        return this.conflict(res, error.getErrorValue().message)
                    case UpdateErrors.NotFound:
                        return this.conflict(res, error.getErrorValue().message)
                    case UpdateErrors.CanNotBeChanged:
                        return this.conflict(res, error.getErrorValue().message)
                    case UpdateErrors.ExceedsEnvelopeBudget:
                        return this.conflict(res, error.getErrorValue().message)
                    default:
                        return this.fail(res, error.getErrorValue());
                }

            } else {
                return this.ok(res);
            }

        } catch (err) {
            return this.fail(res, err as string | Error)
        }
    }

}