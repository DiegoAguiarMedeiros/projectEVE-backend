
import { AfterDebtCreated } from "./afterDebtCreated";
import { AfterDebtUpdated } from "./afterDebtUpdated";
import { AfterDebtDeleted } from "./afterDebtDeleted";
import { create as CreateTransactionsAfterDebt } from "../use-cases/create-after-debt";
import { deleteAllByDebtId } from "../use-cases/delete-all-by-debt-id";
import { envelopeRepo } from "../../envelopes/repos/implementation";
import { AfterProcessedIncomeCreated } from "./afterProcessedIncomesCreated";
import { AfterProcessedIncomeUpdated } from "./afterProcessedIncomesUpdated";
import { AfterProcessedIncomeDeleted } from "./afterProcessedIncomeDeleted";
import { create as CreateTransactionsAfterProcessedIncomes } from "../use-cases/create-after-processed-incomes";
import { resetAll } from "../use-cases/reset-all-by-processed-incomes-id";

// Subscriptions
new AfterDebtCreated(CreateTransactionsAfterDebt);
new AfterDebtUpdated(CreateTransactionsAfterDebt);
new AfterDebtDeleted(deleteAllByDebtId, envelopeRepo);
new AfterProcessedIncomeCreated(CreateTransactionsAfterProcessedIncomes);
new AfterProcessedIncomeUpdated(CreateTransactionsAfterProcessedIncomes);
new AfterProcessedIncomeDeleted(resetAll);