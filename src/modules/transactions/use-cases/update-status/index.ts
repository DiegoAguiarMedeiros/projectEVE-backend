import { UpdateStatusUseCase } from './UpdateStatusUseCase';
import { UpdateStatusController } from './UpdateStatusController';
import { envelopeRepo } from '../../../envelopes/repos/implementation';
import { transactionRepo } from '../../repos/implementation';
import { debtRepo } from '../../../debts/repos/implementation';
import { billSplitService } from '../../services/BillSplitService';

const updateStatusUseCase = new UpdateStatusUseCase(transactionRepo, envelopeRepo, debtRepo, billSplitService);
const updateStatusController = new UpdateStatusController(updateStatusUseCase);

export { updateStatusController }