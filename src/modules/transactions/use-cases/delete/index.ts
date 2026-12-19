import { transactionRepo } from '../../repos/implementation';
import { envelopeRepo } from '../../../envelopes/repos/implementation';
import { debtRepo } from '../../../debts/repos/implementation';
import { DeleteController } from './DeleteController'
import { DeleteUseCase } from "./DeleteUseCase";
import { billSplitService } from '../../services/BillSplitService';

const deleteUseCase = new DeleteUseCase(transactionRepo, envelopeRepo, debtRepo, billSplitService);
const deleteController = new DeleteController(deleteUseCase);

export { deleteController, deleteUseCase }