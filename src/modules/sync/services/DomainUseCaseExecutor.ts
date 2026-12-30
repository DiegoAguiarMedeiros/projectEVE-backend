import { DomainEvents } from '../../../shared/domain/events/DomainEvents';
import { creditCardRepo } from '../../credit-cards/repos/implementation';
import { CreateUseCase as CreateCreditCardUseCase } from '../../credit-cards/use-cases/create/CreateUseCase';
import { UpdateUseCase as UpdateCreditCardUseCase } from '../../credit-cards/use-cases/update/UpdateUseCase';
import { DeleteUseCase as DeleteCreditCardUseCase } from '../../credit-cards/use-cases/delete/DeleteUseCase';

import { envelopeRepo } from '../../envelopes/repos/implementation';
import { CreateUseCase as CreateEnvelopeUseCase } from '../../envelopes/use-cases/create/CreateUseCase';
import { UpdateUseCase as UpdateEnvelopeUseCase } from '../../envelopes/use-cases/update/UpdateUseCase';
import { DeleteUseCase as DeleteEnvelopeUseCase } from '../../envelopes/use-cases/delete/DeleteUseCase';

import { incomeRepo } from '../../incomes/repos/implementation';
import { CreateUseCase as CreateIncomeUseCase } from '../../incomes/use-cases/create/CreateUseCase';
import { UpdateUseCase as UpdateIncomeUseCase } from '../../incomes/use-cases/update/UpdateUseCase';
import { DeleteUseCase as DeleteIncomeUseCase } from '../../incomes/use-cases/delete/DeleteUseCase';

import { fixedExpenseRepo } from '../../fixed-expenses/repos/implementation';
import { CreateUseCase as CreateFixedExpenseUseCase } from '../../fixed-expenses/use-cases/create/CreateUseCase';
import { UpdateUseCase as UpdateFixedExpenseUseCase } from '../../fixed-expenses/use-cases/update/UpdateUseCase';
import { DeleteUseCase as DeleteFixedExpenseUseCase } from '../../fixed-expenses/use-cases/delete/DeleteUseCase';

import { goalsRepo } from '../../goals/repos/implementation';
import { CreateUseCase as CreateGoalUseCase } from '../../goals/use-cases/create/CreateUseCase';
import { UpdateUseCase as UpdateGoalUseCase } from '../../goals/use-cases/update/UpdateUseCase';
import { DeleteUseCase as DeleteGoalUseCase } from '../../goals/use-cases/delete/DeleteUseCase';

import { debtRepo } from '../../debts/repos/implementation';
import { CreateUseCase as CreateDebtUseCase } from '../../debts/use-cases/create/CreateUseCase';
import { UpdateUseCase as UpdateDebtUseCase } from '../../debts/use-cases/update/UpdateUseCase';
import { DeleteUseCase as DeleteDebtUseCase } from '../../debts/use-cases/delete/DeleteUseCase';

import { processedIncomesRepo } from '../../processed-incomes/repos/implementation';
import { CreateUseCase as CreateProcessedIncomeUseCase } from '../../processed-incomes/use-cases/create/CreateUseCase';
import { UpdateUseCase as UpdateProcessedIncomeUseCase } from '../../processed-incomes/use-cases/update/UpdateUseCase';
import { DeleteUseCase as DeleteProcessedIncomeUseCase } from '../../processed-incomes/use-cases/delete/DeleteUseCase';

import { transactionRepo } from '../../transactions/repos/implementation';
import { CreateUseCase as CreateTransactionUseCase } from '../../transactions/use-cases/create/CreateUseCase';
import { UpdateUseCase as UpdateTransactionUseCase } from '../../transactions/use-cases/update/UpdateUseCase';
import { UpdateStatusUseCase as UpdateTransactionStatusUseCase } from '../../transactions/use-cases/update-status/UpdateStatusUseCase';
import { DeleteUseCase as DeleteTransactionUseCase } from '../../transactions/use-cases/delete/DeleteUseCase';
import { AddEntryUseCase } from '../../transactions/use-cases/entries/AddEntryUseCase';
import { UpdateEntryUseCase } from '../../transactions/use-cases/entries/UpdateEntryUseCase';
import { UpdateEntryStatusUseCase } from '../../transactions/use-cases/entries/UpdateEntryStatusUseCase';
import { DeleteEntryUseCase } from '../../transactions/use-cases/entries/DeleteEntryUseCase';
import { billSplitService } from '../../transactions/services/BillSplitService';

import { SyncAction, SyncEntityType } from '../dtos';

const createTx = new CreateTransactionUseCase(transactionRepo, envelopeRepo);
const updateTx = new UpdateTransactionUseCase(transactionRepo, DomainEvents, envelopeRepo, billSplitService);
const updateTxStatus = new UpdateTransactionStatusUseCase(transactionRepo, envelopeRepo, debtRepo, billSplitService);
const deleteTx = new DeleteTransactionUseCase(transactionRepo, envelopeRepo, debtRepo, billSplitService);

const addEntry = new AddEntryUseCase(transactionRepo, envelopeRepo);
const updateEntry = new UpdateEntryUseCase(transactionRepo, envelopeRepo);
const updateEntryStatus = new UpdateEntryStatusUseCase(transactionRepo, envelopeRepo);
const deleteEntry = new DeleteEntryUseCase(transactionRepo, envelopeRepo);

const createCard = new CreateCreditCardUseCase(creditCardRepo);
const updateCard = new UpdateCreditCardUseCase(creditCardRepo);
const deleteCard = new DeleteCreditCardUseCase(creditCardRepo);

const createEnvelope = new CreateEnvelopeUseCase(envelopeRepo);
const updateEnvelope = new UpdateEnvelopeUseCase(envelopeRepo, fixedExpenseRepo, incomeRepo);
const deleteEnvelope = new DeleteEnvelopeUseCase(envelopeRepo);

const createIncome = new CreateIncomeUseCase(incomeRepo);
const updateIncome = new UpdateIncomeUseCase(incomeRepo);
const deleteIncome = new DeleteIncomeUseCase(incomeRepo, DomainEvents);

const createFixedExpense = new CreateFixedExpenseUseCase(fixedExpenseRepo, envelopeRepo);
const updateFixedExpense = new UpdateFixedExpenseUseCase(fixedExpenseRepo, envelopeRepo);
const deleteFixedExpense = new DeleteFixedExpenseUseCase(fixedExpenseRepo);

const createGoal = new CreateGoalUseCase(goalsRepo, envelopeRepo);
const updateGoal = new UpdateGoalUseCase(goalsRepo, envelopeRepo);
const deleteGoal = new DeleteGoalUseCase(goalsRepo);

const createDebt = new CreateDebtUseCase(debtRepo, envelopeRepo);
const updateDebt = new UpdateDebtUseCase(debtRepo, DomainEvents);
const deleteDebt = new DeleteDebtUseCase(debtRepo, DomainEvents);

const createProcessedIncome = new CreateProcessedIncomeUseCase(processedIncomesRepo, envelopeRepo);
const updateProcessedIncome = new UpdateProcessedIncomeUseCase(processedIncomesRepo, envelopeRepo, DomainEvents);
const deleteProcessedIncome = new DeleteProcessedIncomeUseCase(processedIncomesRepo, DomainEvents);

export interface DomainExecutionResult {
  ok: boolean;
  errorCode?: string;
}

function extractErrorCode(either: any): string {
  const err = either?.value;
  if (!err) return 'errors.unexpected';
  if (typeof err.getErrorValue === 'function') {
    const val = err.getErrorValue();
    if (typeof val === 'string') return val;
    if (val && typeof val.message === 'string') return val.message;
  }
  if (typeof err.message === 'string') return err.message;
  return 'errors.unexpected';
}

export async function executeDomainOperation(
  userId: string,
  entityType: SyncEntityType,
  entityId: string,
  action: SyncAction,
  payload: Record<string, any> | null | undefined,
  parentEntityId?: string
): Promise<DomainExecutionResult> {
  const data = payload || {};
  let res: any;

  switch (entityType) {
    case 'transactions': {
      if (action === 'CREATE') {
        res = await createTx.execute({
          ...(data as any),
          id: entityId,
          userId,
        });
      } else if (action === 'UPDATE') {
        res = await updateTx.execute({
          request: { id: entityId, userId },
          fieldUpdate: data as any,
        });
      } else if (action === 'PATCH_STATUS') {
        res = await updateTxStatus.execute({
          request: { id: entityId, userId },
          fieldUpdate: { status: data.status } as any,
        });
      } else {
        res = await deleteTx.execute({ id: entityId, userId });
      }
      break;
    }

    case 'transaction-entries': {
      const transactionId = String(parentEntityId || data.transactionId || '');
      if (action === 'CREATE') {
        res = await addEntry.execute({
          id: entityId,
          transactionId,
          userId,
          amount: Number(data.amount),
          date: data.date,
          note: data.note,
          status: data.status,
          paymentMethod: data.paymentMethod,
          creditCardId: data.creditCardId,
        });
      } else if (action === 'UPDATE') {
        res = await updateEntry.execute({
          transactionId,
          entryId: entityId,
          userId,
          amount: data.amount,
          date: data.date,
          note: data.note,
          status: data.status,
          paymentMethod: data.paymentMethod,
          creditCardId: data.creditCardId,
        });
      } else if (action === 'PATCH_STATUS') {
        res = await updateEntryStatus.execute({
          transactionId,
          entryId: entityId,
          userId,
          status: data.status,
        });
      } else {
        res = await deleteEntry.execute({
          transactionId,
          entryId: entityId,
          userId,
        });
      }
      break;
    }

    case 'credit-cards': {
      if (action === 'CREATE') {
        res = await createCard.execute({
          ...(data as any),
          id: entityId,
          userId,
          active: data.active ?? true,
        });
      } else if (action === 'UPDATE') {
        res = await updateCard.execute({
          request: { id: entityId, userId },
          fieldUpdate: { ...(data as any), active: data.active ?? true },
        });
      } else {
        res = await deleteCard.execute({ id: entityId, userId });
      }
      break;
    }

    case 'envelopes': {
      if (action === 'CREATE') {
        res = await createEnvelope.execute({
          ...(data as any),
          id: entityId,
          userId,
          color: data.color || '#1877F2',
          order: data.order ?? 99,
          percentage: data.percentage ?? 0,
          allocationType: data.allocationType === 'fixed' ? 'fixed' : 'percentage',
          fixedAmount: data.fixedAmount ?? null,
        });
      } else if (action === 'UPDATE') {
        res = await updateEnvelope.execute({
          request: { id: entityId, userId },
          fieldUpdate: data as any,
        });
      } else {
        res = await deleteEnvelope.execute({ id: entityId, userId });
      }
      break;
    }

    case 'incomes': {
      if (action === 'CREATE') {
        res = await createIncome.execute({
          ...(data as any),
          id: entityId,
          userId,
        });
      } else if (action === 'UPDATE') {
        res = await updateIncome.execute({
          request: { id: entityId, userId },
          fieldUpdate: data as any,
        });
      } else {
        res = await deleteIncome.execute({ id: entityId, userId });
      }
      break;
    }

    case 'fixed-expenses': {
      if (action === 'CREATE') {
        res = await createFixedExpense.execute({
          ...(data as any),
          id: entityId,
          userId,
        });
      } else if (action === 'UPDATE') {
        res = await updateFixedExpense.execute({
          request: { id: entityId, userId },
          fieldUpdate: data as any,
        });
      } else {
        res = await deleteFixedExpense.execute({ id: entityId, userId });
      }
      break;
    }

    case 'goals': {
      if (action === 'CREATE') {
        res = await createGoal.execute({
          ...(data as any),
          id: entityId,
          userId,
        });
      } else if (action === 'UPDATE') {
        res = await updateGoal.execute({
          request: { id: entityId, userId },
          fieldUpdate: data as any,
        });
      } else {
        res = await deleteGoal.execute({ id: entityId, userId });
      }
      break;
    }

    case 'debts': {
      if (action === 'CREATE') {
        res = await createDebt.execute({
          ...(data as any),
          id: entityId,
          userId,
        });
      } else if (action === 'UPDATE') {
        res = await updateDebt.execute({
          request: { id: entityId, userId },
          fieldUpdate: data as any,
        });
      } else {
        res = await deleteDebt.execute({ id: entityId, userId });
      }
      break;
    }

    case 'processed-incomes': {
      if (action === 'CREATE') {
        res = await createProcessedIncome.execute({
          ...(data as any),
          id: entityId,
          userId,
        });
      } else if (action === 'UPDATE') {
        res = await updateProcessedIncome.execute({
          request: { id: entityId, userId },
          fieldUpdate: data as any,
        });
      } else {
        res = await deleteProcessedIncome.execute({ id: entityId, userId });
      }
      break;
    }

    default:
      return { ok: false, errorCode: `Unsupported entityType: ${entityType}` };
  }

  if (res && typeof res.isLeft === 'function' && res.isLeft()) {
    return { ok: false, errorCode: extractErrorCode(res) };
  }

  return { ok: true };
}
