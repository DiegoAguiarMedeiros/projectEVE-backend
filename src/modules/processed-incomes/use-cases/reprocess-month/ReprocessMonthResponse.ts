import { AppError } from "../../../../shared/core/AppError";
import { Either, Result } from "../../../../shared/core/Result";
import { ReprocessMonthErrors } from "./ReprocessMonthErrors";

export type ReprocessMonthResponse = Either<
  ReprocessMonthErrors.NoIncomesFound |
  ReprocessMonthErrors.EnvelopesNotDistributed |
  AppError.UnexpectedError |
  Result<any>,
  Result<void>
>;
