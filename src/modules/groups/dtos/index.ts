import { GroupMemberRole, GroupMemberStatus } from '../domain';

export interface GroupMemberDTO {
  id: string;
  groupId: string;
  userId: string;
  name: string;
  email: string;
  avatar?: string | null;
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

export interface GroupSplitParticipantDTO {
  id: string;
  participantUserId: string;
  participantName: string;
  participantEmail?: string;
  participantAvatar?: string | null;
  amount: number;
  percentage: number | null;
  status: 'pending' | 'paid';
  paidAt: Date | null;
}

export interface GroupSplitTransactionDTO {
  ownerTransactionId: string;
  groupId: string;
  description: string;
  totalAmount: number;
  date: Date;
  referenceYear: number;
  referenceMonth: number;
  envelopeName?: string;
  envelopeColor?: string;
  ownerUserId: string;
  ownerName: string;
  ownerEmail?: string;
  ownerAvatar?: string | null;
  participants: GroupSplitParticipantDTO[];
  createdAt: Date;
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
  id?: string;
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

export interface TransferGroupFundsDTO {
  id?: string;
  groupId: string;
  fromUserId: string;
  toUserId: string;
  fromEnvelopeId: string;
  amount: number;
  year: number;
  month: number;
  description?: string;
}
