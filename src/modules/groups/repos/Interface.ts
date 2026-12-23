import {
  Group,
  GroupMember,
  GroupMemberStatus,
  GroupTransfer,
} from '../domain';
import { GroupSplitTransactionDTO } from '../dtos';

export interface IGroupsRepository {
  createGroup(group: Group): Promise<void>;
  getGroupById(groupId: string): Promise<Group | null>;
  getAcceptedGroupsByUserId(userId: string): Promise<Array<{ group: Group; members: GroupMember[] }>>;
  updateGroup(group: Group): Promise<boolean>;
  deleteGroup(groupId: string): Promise<boolean>;

  getMember(groupId: string, userId: string): Promise<GroupMember | null>;
  getMemberById(memberId: string): Promise<GroupMember | null>;
  getGroupMembers(groupId: string): Promise<GroupMember[]>;
  getPendingInvitationsForUser(userId: string): Promise<GroupMember[]>;
  upsertMemberInvite(groupId: string, userId: string, invitedById: string): Promise<GroupMember>;
  updateMemberStatus(memberId: string, status: GroupMemberStatus): Promise<boolean>;
  removeMember(groupId: string, userId: string): Promise<boolean>;

  getSplitsForGroup(groupId: string): Promise<GroupSplitTransactionDTO[]>;

  createTransfer(transfer: GroupTransfer): Promise<void>;
  getTransfersForGroupAndUser(groupId: string, userId: string): Promise<GroupTransfer[]>;
}
