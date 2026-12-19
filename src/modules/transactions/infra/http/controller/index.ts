import { createController } from "../../../use-cases/create";
import { deleteController } from "../../../use-cases/delete";
import { deleteAllByEnvelopeController } from "../../../use-cases/delete-all-by-envelope";
import { getAllController } from "../../../use-cases/get-all";
import { getAllByEnvelopeController } from "../../../use-cases/get-all-by-envelope";
import { getAllByCardController, getCardsSummaryController } from "../../../use-cases/get-all-by-card";
import { getByIdController } from "../../../use-cases/get-by-id";
import { getUpcomingPendingTransactionController } from "../../../use-cases/get-upcoming-pending-transactions";
import { updateController } from "../../../use-cases/update";
import { updateStatusController } from "../../../use-cases/update-status";
import {
    addEntryController,
    updateEntryController,
    updateEntryStatusController,
    deleteEntryController,
} from "../../../use-cases/entries";

const transactionController = {
    create:createController,
    getAll:getAllController,
    getAllByEnvelope:getAllByEnvelopeController,
    getAllByCard:getAllByCardController,
    getCardsSummary:getCardsSummaryController,
    get:getByIdController,
    delete:deleteController,
    deleteAllByEnvelope:deleteAllByEnvelopeController,
    update:updateController,
    updateStatus:updateStatusController,
    getUpcomingPendingTransaction:getUpcomingPendingTransactionController,
    addEntry:addEntryController,
    updateEntry:updateEntryController,
    updateEntryStatus:updateEntryStatusController,
    deleteEntry:deleteEntryController,
}

export default transactionController;