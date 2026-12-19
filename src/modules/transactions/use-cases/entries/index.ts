import { envelopeRepo } from "../../../envelopes/repos/implementation";
import { transactionRepo } from "../../repos/implementation";
import { AddEntryUseCase } from "./AddEntryUseCase";
import { DeleteEntryUseCase } from "./DeleteEntryUseCase";
import {
  AddEntryController,
  DeleteEntryController,
  UpdateEntryController,
  UpdateEntryStatusController,
} from "./EntriesControllers";
import { UpdateEntryStatusUseCase } from "./UpdateEntryStatusUseCase";
import { UpdateEntryUseCase } from "./UpdateEntryUseCase";
import { billSplitService } from "../../services/BillSplitService";

const addEntryUseCase = new AddEntryUseCase(transactionRepo, envelopeRepo);
const updateEntryUseCase = new UpdateEntryUseCase(transactionRepo, envelopeRepo);
const updateEntryStatusUseCase = new UpdateEntryStatusUseCase(transactionRepo, envelopeRepo, billSplitService);
const deleteEntryUseCase = new DeleteEntryUseCase(transactionRepo, envelopeRepo);

const addEntryController = new AddEntryController(addEntryUseCase);
const updateEntryController = new UpdateEntryController(updateEntryUseCase);
const updateEntryStatusController = new UpdateEntryStatusController(updateEntryStatusUseCase);
const deleteEntryController = new DeleteEntryController(deleteEntryUseCase);

export {
  addEntryUseCase,
  updateEntryUseCase,
  updateEntryStatusUseCase,
  deleteEntryUseCase,
  addEntryController,
  updateEntryController,
  updateEntryStatusController,
  deleteEntryController,
};
