import { ReprocessMonthUseCase } from "./ReprocessMonthUseCase";
import { ReprocessMonthController } from "./ReprocessMonthController";
import { processedIncomesRepo } from "../../repos/implementation";
import { incomeRepo } from "../../../incomes/repos/implementation";
import { deleteAll } from "../../../transactions/use-cases/delete-all-by-processed-incomes-id";
import { transactionRepo } from "../../../transactions/repos/implementation";
import { envelopeRepo } from "../../../envelopes/repos/implementation";

const reprocessMonthUseCase = new ReprocessMonthUseCase(
  processedIncomesRepo,
  incomeRepo,
  deleteAll,
  transactionRepo,
  envelopeRepo,
);
const reprocessMonthController = new ReprocessMonthController(reprocessMonthUseCase);

export { reprocessMonthController };
