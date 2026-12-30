
import { TransactionsType } from "../domain/TransactionsType";
import { PaymentMethod, TransactionsStatus } from "../domain";


export interface TransactionEntryDTO {
  id?: string;
  transactionId?: string;
  amount: number;
  date: Date | string;
  note?: string;
  status?: TransactionsStatus;
  paymentMethod?: PaymentMethod;
  creditCardId?: string;
  creditCardName?: string;
  creditCardDueDay?: number | null;
  creditCardClosingDay?: number | null;
}

export interface TransactionSplitInputDTO {
  groupId: string;
  participantUserId: string;
  amount: number;
  percentage?: number;
}

export interface TransactionSplitParticipantDTO {
  id: string;
  participantUserId: string;
  participantName: string;
  amount: number;
  percentage?: number | null;
  status: 'pending' | 'paid';
  paidAt?: Date | string | null;
}

export interface TransactionSplitInfoDTO {
  role: 'owner' | 'participant';
  ownerName?: string;
  participants?: TransactionSplitParticipantDTO[];
}

export interface TransactionsDTO {
  id: string;
  envelopeId: string;
  creditCardId?: string;
  creditCardName?: string;
  creditCardDueDay?: number | null;
  creditCardClosingDay?: number | null;
  processedIncomesId?: string;
  debtId?: string;
  description: string;
  amount: number;
  date: Date;
  referenceYear?: number;
  referenceMonth?: number;
  paymentMethod?: PaymentMethod;
  type: TransactionsType;
  status: TransactionsStatus;
  isTranslatable?: boolean;
  entries?: TransactionEntryDTO[];
  splitInfo?: TransactionSplitInfoDTO;
  version?: number;
}



export interface TransactionsUpdateFiledDTO extends Omit<
  TransactionsDTO, 'id' | 'envelopeId' | 'processedIncomesId' | 'creditCardId'
> {
  creditCardId?: string;
}
export interface TransactionsUpdateStatusDTO extends Omit<
  TransactionsDTO, 'id' | 'description' | 'amount' | 'date' | 'type' | 'paymentMethod' | 'envelopeId' | 'processedIncomesId'
> { }

export interface TransactionsIdDTO extends Omit<
  TransactionsDTO, 'description' | 'amount' | 'date' | 'type' | 'status' | 'paymentMethod' | 'envelopeId' | 'processedIncomesId'
> { }

export interface CreateDTO extends Omit<TransactionsDTO, 'id'> {
  id?: string;
  entryId?: string;
  userId: string;
  splits?: TransactionSplitInputDTO[];
}
export interface DeleteDTO extends TransactionsIdDTO { userId: string; }

export interface GetByIdDTO extends TransactionsIdDTO { userId: string; }

export interface UpdateDTO {
  request: GetByIdDTO;
  fieldUpdate: TransactionsUpdateFiledDTO;
}

export interface UpdateStatusDTO {
  request: GetByIdDTO;
  fieldUpdate: TransactionsUpdateStatusDTO;
}