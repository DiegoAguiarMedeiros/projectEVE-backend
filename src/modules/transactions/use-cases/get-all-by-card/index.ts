import { transactionRepo } from "../../repos/implementation";
import {
  GetAllByCardController,
  GetCardsSummaryController,
} from "./GetAllByCardController";
import { GetAllByCardUseCase } from "./GetAllByCardUseCase";

const getAllByCardUseCase = new GetAllByCardUseCase(transactionRepo);
const getAllByCardController = new GetAllByCardController(getAllByCardUseCase);
const getCardsSummaryController = new GetCardsSummaryController(transactionRepo);

export {
  getAllByCardUseCase,
  getAllByCardController,
  getCardsSummaryController,
};
