import {
  Group,
  GroupMember,
  GroupMemberStatus,
  GroupShare,
  GroupTransfer,
  SharedResourceType,
} from '../domain';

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

  createShare(share: GroupShare): Promise<void>;
  getShareById(shareId: string): Promise<GroupShare | null>;
  getSharesForGroup(groupId: string): Promise<GroupShare[]>;
  getSharesByOwnerAndResource(
    ownerUserId: string,
    resourceType: SharedResourceType,
    resourceId: string
  ): Promise<GroupShare[]>;
  findExistingShare(
    groupId: string,
    ownerUserId: string,
    resourceType: SharedResourceType,
    resourceId: string,
    targetUserId: string | null
  ): Promise<GroupShare | null>;
  deleteSharesForResourceInGroup(
    groupId: string,
    ownerUserId: string,
    resourceType: SharedResourceType,
    resourceId: string
  ): Promise<number>;
  deleteShare(shareId: string): Promise<boolean>;
  deleteSharesForMemberInGroup(groupId: string, userId: string): Promise<number>;

  createTransfer(transfer: GroupTransfer): Promise<void>;
  getTransfersForGroupAndUser(groupId: string, userId: string): Promise<GroupTransfer[]>;
}
