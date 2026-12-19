import { EnvelopesDTO } from '../../envelopes/dtos';
import { CreditCardDTO } from '../../credit-cards/dtos';
import { TransactionsDTO } from '../../transactions/dtos';
import { FixedExpenseDTO } from '../../fixed-expenses/dtos';
import { DebtDTO } from '../../debts/dtos';
import { GoalsDTO } from '../../goals/dtos';
import { ProcessedIncomesDTO } from '../../processed-incomes/dtos';
import {
  AnalyticsCurrentEnvelopesDTO,
  AnalyticsEnvelopesByYearDTO,
  AnalyticsEnvelopesMonthOverviewDTO,
} from '../../graph/dtos';
import { GroupMemberRole, GroupMemberStatus, SharedResourceType } from '../domain';

export interface GroupMemberDTO {
  id: string;
  groupId: string;
  userId: string;
  name: string;
  email: string;
  role: GroupMemberRole;
  status: GroupMemberStatus;
  invitedById?: string | null;
  invitedByName?: string;
  createdAt: Date;
}

export interface GroupDTO {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  ownerName?: string;
  memberCount: number;
  members: GroupMemberDTO[];
  createdAt: Date;
}

export interface GroupInvitationDTO {
  id: string;
  groupId: string;
  groupName: string;
  groupDescription: string | null;
  invitedById?: string | null;
  invitedByName?: string;
  createdAt: Date;
}

export interface GroupShareDTO {
  id: string;
  groupId: string;
  groupName?: string;
  ownerUserId: string;
  ownerName?: string;
  ownerEmail?: string;
  targetUserId: string | null;
  targetUserName?: string | null;
  targetUserEmail?: string | null;
  shareWithAll: boolean;
  resourceType: SharedResourceType;
  resourceId: string;
  resourceLabel?: string;
  includeTransactions?: boolean;
  createdAt: Date;
}

export interface SharedEnvelopeDataDTO extends EnvelopesDTO {
  transactions: TransactionsDTO[];
  totalIn?: number;
  totalOut?: number;
  includeTransactions?: boolean;
}

export interface SharedTransactionDataDTO extends TransactionsDTO {
  envelopeName?: string;
  envelopeColor?: string;
}

export interface SharedFixedExpenseDataDTO extends FixedExpenseDTO {
  envelopeName?: string;
  envelopeColor?: string;
}

export interface SharedGoalDataDTO extends GoalsDTO {
  savedAmount?: number;
  cumulativeTotal?: number;
}

export interface SharedBudgetDataDTO {
  monthOverview: AnalyticsEnvelopesMonthOverviewDTO[];
  envelopesByYear: AnalyticsEnvelopesByYearDTO;
  currentEnvelopes: AnalyticsCurrentEnvelopesDTO;
  upcomingPending: TransactionsDTO[];
  envelopes: EnvelopesDTO[];
}

export interface SharedIncomeDataDTO {
  items: ProcessedIncomesDTO[];
  total: number;
  envelopes: EnvelopesDTO[];
}

export interface SharedAllEnvelopesDataDTO {
  all: true;
  envelopes: SharedEnvelopeDataDTO[];
}

export interface SharedAllDebtsDataDTO {
  all: true;
  debts: DebtDTO[];
}

export interface SharedAllGoalsDataDTO {
  all: true;
  goals: GoalsDTO[];
  cumulativeTotal: number;
}

export interface SharedCreditCardDataDTO extends CreditCardDTO {
  monthlyTotal: number;
  transactionCount: number;
  includeTransactions: boolean;
  transactions: TransactionsDTO[];
  envelopes?: EnvelopesDTO[];
}

export interface SharedAllCreditCardsDataDTO {
  all: true;
  cards: SharedCreditCardDataDTO[];
  envelopes: EnvelopesDTO[];
}

export interface HydratedGroupShareDTO extends GroupShareDTO {
  data:
    | SharedBudgetDataDTO
    | SharedIncomeDataDTO
    | SharedAllEnvelopesDataDTO
    | SharedAllCreditCardsDataDTO
    | SharedCreditCardDataDTO
    | SharedAllDebtsDataDTO
    | SharedAllGoalsDataDTO
    | SharedEnvelopeDataDTO
    | SharedTransactionDataDTO
    | SharedFixedExpenseDataDTO
    | DebtDTO
    | SharedGoalDataDTO;
}

export interface GroupSharesResponseDTO {
  sharedWithMe: HydratedGroupShareDTO[];
  myShares: GroupShareDTO[];
}

export interface GroupTransferDTO {
  id: string;
  groupId: string;
  fromUserId: string;
  fromUserName?: string;
  toUserId: string;
  toUserName?: string;
  fromEnvelopeId: string | null;
  fromEnvelopeName?: string;
  transactionId: string | null;
  processedIncomeId: string | null;
  amount: number;
  description: string;
  month: number;
  year: number;
  createdAt: Date;
}

export interface CreateGroupDTO {
  userId: string;
  name: string;
  description?: string | null;
}

export interface UpdateGroupDTO {
  groupId: string;
  userId: string;
  name?: string;
  description?: string | null;
}

export interface InviteMemberDTO {
  groupId: string;
  inviterUserId: string;
  email: string;
}

export interface RespondInvitationDTO {
  memberId: string;
  userId: string;
  accept: boolean;
}

export interface ShareItemDTO {
  groupId: string;
  ownerUserId: string;
  resourceType: SharedResourceType;
  resourceId: string;
  shareWithAll?: boolean;
  targetUserIds?: string[] | null;
  includeTransactions?: boolean;
}

export interface TransferGroupFundsDTO {
  groupId: string;
  fromUserId: string;
  toUserId: string;
  fromEnvelopeId: string;
  amount: number;
  year: number;
  month: number;
  description?: string;
}
