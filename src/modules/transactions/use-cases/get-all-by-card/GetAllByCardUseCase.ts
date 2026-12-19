import { AppError } from "../../../../shared/core/AppError";
import { Either, Result, left, right } from "../../../../shared/core/Result";
import { UseCase } from "../../../../shared/core/UseCase";
import { Pagination } from "../../../../shared/domain/Pagination";
import { Transactions, TransactionsType } from "../../domain";
import { Interface as ITransactionsRepo } from "../../repos/Interface";

export type GetAllByCardResponse = Either<
  AppError.UnexpectedError | Result<string>,
  Result<Pagination<Transactions>>
>;

export class GetAllByCardUseCase
  implements
    UseCase<
      {
        userId: string;
        cardId: string;
        year: number;
        month: number;
        page: number;
        pageSize: number;
        orderBy: string;
        order: string;
        type?: TransactionsType;
      },
      Promise<GetAllByCardResponse>
    >
{
  constructor(private repo: ITransactionsRepo) {}

  async execute({
    userId,
    cardId,
    year,
    month,
    page,
    pageSize,
    orderBy,
    order,
    type,
  }: {
    userId: string;
    cardId: string;
    year: number;
    month: number;
    page: number;
    pageSize: number;
    orderBy: string;
    order: string;
    type?: TransactionsType;
  }): Promise<GetAllByCardResponse> {
    const data = this.repo.getAllByCard
      ? await this.repo.getAllByCard(
          userId,
          cardId,
          year,
          month,
          page,
          pageSize,
          orderBy,
          order,
          type
        )
      : [];
    const totalItems = this.repo.countAllByCard
      ? await this.repo.countAllByCard(userId, cardId, year, month, type)
      : data.length;

    const totalPages = Math.ceil(totalItems / pageSize);

    const paginationResult = Pagination.create<Transactions>({
      currentPage: page,
      pageSize,
      totalPages,
      totalItems,
      data,
    });

    if (paginationResult.isFailure) {
      return left(
        Result.fail<Pagination<Transactions>>(
          paginationResult.getErrorValue().toString()
        )
      ) as GetAllByCardResponse;
    }

    return right(Result.ok<Pagination<Transactions>>(paginationResult.getValue()));
  }
}
