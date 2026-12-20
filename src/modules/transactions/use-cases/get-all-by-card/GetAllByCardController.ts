import { Response } from "express";
import { PaginationDTO } from "../../../../shared/infrastructure/http/dto/pagination";
import { BaseController } from "../../../../shared/infrastructure/http/models/BaseController";
import { DecodedExpressRequest } from "../../../../shared/infrastructure/http/models/DecodedExpressRequest";
import { Transactions, TransactionsType } from "../../domain";
import { TransactionsDTO } from "../../dtos";
import { TransactionsMap as Mapper } from "../../mappers";
import { Interface as ITransactionsRepo } from "../../repos/Interface";
import { billSplitService } from "../../services/BillSplitService";
import { GetAllByCardUseCase } from "./GetAllByCardUseCase";

export class GetAllByCardController extends BaseController {
  constructor(private useCase: GetAllByCardUseCase) {
    super();
  }

  protected async executeImpl(
    req: DecodedExpressRequest,
    res: Response
  ): Promise<any> {
    try {
      const { id: userId } = req.decoded;
      const params = req.params as Record<string, string>;
      const year = parseInt(params.year, 10);
      const month = parseInt(params.month, 10);
      const cardId = params.id;
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 0;
      const pageSize = req.query.pageSize
        ? parseInt(req.query.pageSize as string, 10)
        : 10;
      const orderBy = `${req.query.orderBy}`;
      const order = `${req.query.order}`;
      const type = req.query.type as TransactionsType | undefined;

      const result = await this.useCase.execute({
        userId,
        cardId,
        year,
        month,
        page,
        pageSize,
        orderBy,
        order,
        type,
      });

      if (result.isLeft()) {
        const errVal = result.value.getErrorValue();
        const message =
          typeof errVal === "string"
            ? errVal
            : (errVal as any)?.message ?? String(errVal);
        return this.fail(res, message);
      } else {
        const data: PaginationDTO<Transactions> = result.value.getValue();
        const mapped = data.data.map((item: any) => Mapper.toDTO(item));
        const enriched = await billSplitService.enrichTransactionsWithSplitInfo(mapped);
        return this.ok<PaginationDTO<TransactionsDTO>>(res, {
          currentPage: data.currentPage,
          pageSize: data.pageSize,
          totalItems: data.totalItems,
          totalPages: data.totalPages,
          data: enriched,
        });
      }
    } catch (err) {
      return this.fail(res, err as string | Error);
    }
  }
}

export class GetCardsSummaryController extends BaseController {
  constructor(private repo: ITransactionsRepo) {
    super();
  }

  protected async executeImpl(
    req: DecodedExpressRequest,
    res: Response
  ): Promise<any> {
    try {
      const { id: userId } = req.decoded;
      const params = req.params as Record<string, string>;
      const year = parseInt(params.year, 10);
      const month = parseInt(params.month, 10);
      const summary = this.repo.getCardsMonthlySummary
        ? await this.repo.getCardsMonthlySummary(userId, year, month)
        : {};
      return this.ok(res, summary);
    } catch (err) {
      return this.fail(res, err as string | Error);
    }
  }
}
