import { Balance } from '../../../shared/domain/Balance';
import { Id } from '../../../shared/domain/Id';
import { UniqueEntityID } from '../../../shared/domain/UniqueEntityID';
import {
  Group,
  GroupMember,
  GroupMemberRole,
  GroupMemberStatus,
  GroupTransfer,
} from '../domain';
import {
  GroupDTO,
  GroupInvitationDTO,
  GroupMemberDTO,
  GroupTransferDTO,
} from '../dtos';

export class GroupMemberMap {
  public static toDomain(raw: any): GroupMember {
    const userObj = raw.User || raw['User'] || undefined;
    const invitedByObj = raw.InvitedBy || raw['InvitedBy'] || undefined;
    const groupObj = raw.Group || raw['Group'] || undefined;

    return GroupMember.create(
      {
        groupId: Id.create(new UniqueEntityID(raw.group_id)).getValue(),
        userId: Id.create(new UniqueEntityID(raw.user_id)).getValue(),
        invitedById: raw.invited_by_id
          ? Id.create(new UniqueEntityID(raw.invited_by_id)).getValue()
          : null,
        role: raw.role as GroupMemberRole,
        status: raw.status as GroupMemberStatus,
        userName: userObj?.name ?? raw['User.name'],
        userEmail: userObj?.email ?? raw['User.email'],
        userAvatar: userObj?.avatar ?? raw['User.avatar'] ?? null,
        invitedByName: invitedByObj?.name ?? raw['InvitedBy.name'],
        groupName: groupObj?.name ?? raw['Group.name'],
        groupDescription: groupObj?.description ?? raw['Group.description'] ?? null,
        createdAt: raw.created_at ? new Date(raw.created_at) : new Date(),
      },
      new UniqueEntityID(raw.id)
    ).getValue();
  }

  public static toDTO(member: GroupMember): GroupMemberDTO {
    return {
      id: member.id.toString(),
      groupId: member.groupId.value,
      userId: member.userId.value,
      name: member.userName ?? '',
      email: member.userEmail ?? '',
      avatar: member.userAvatar ?? null,
      role: member.role,
      status: member.status,
      invitedById: member.invitedById?.value ?? null,
      invitedByName: member.invitedByName,
      createdAt: member.createdAt,
    };
  }

  public static toInvitationDTO(member: GroupMember): GroupInvitationDTO {
    return {
      id: member.id.toString(),
      groupId: member.groupId.value,
      groupName: member.groupName ?? '',
      groupDescription: member.groupDescription ?? null,
      invitedById: member.invitedById?.value ?? null,
      invitedByName: member.invitedByName,
      createdAt: member.createdAt,
    };
  }
}

export class GroupMap {
  public static toDomain(raw: any): Group {
    return Group.create(
      {
        name: raw.name,
        description: raw.description ?? null,
        ownerId: Id.create(new UniqueEntityID(raw.owner_id)).getValue(),
        createdAt: raw.created_at ? new Date(raw.created_at) : new Date(),
      },
      new UniqueEntityID(raw.id)
    ).getValue();
  }

  public static toPersistence(group: Group): any {
    return {
      id: group.id.toString(),
      name: group.name,
      description: group.description,
      owner_id: group.ownerId.value,
    };
  }

  public static toDTO(group: Group, members: GroupMember[] = [], ownerName?: string): GroupDTO {
    const memberDTOs = members.map((m) => GroupMemberMap.toDTO(m));
    const acceptedCount = memberDTOs.filter((m) => m.status === 'accepted').length;
    const resolvedOwnerName =
      ownerName ?? memberDTOs.find((m) => m.userId === group.ownerId.value)?.name;

    return {
      id: group.id.toString(),
      name: group.name,
      description: group.description,
      ownerId: group.ownerId.value,
      ownerName: resolvedOwnerName,
      memberCount: acceptedCount || memberDTOs.length,
      members: memberDTOs,
      createdAt: group.createdAt,
    };
  }
}

export class GroupTransferMap {
  public static toDomain(raw: any): GroupTransfer {
    const fromUserObj = raw.FromUser || undefined;
    const toUserObj = raw.ToUser || undefined;
    const fromEnvelopeObj = raw.FromEnvelope || undefined;

    return GroupTransfer.create(
      {
        groupId: Id.create(new UniqueEntityID(raw.group_id)).getValue(),
        fromUserId: Id.create(new UniqueEntityID(raw.from_user_id)).getValue(),
        toUserId: Id.create(new UniqueEntityID(raw.to_user_id)).getValue(),
        fromEnvelopeId: raw.from_envelope_id
          ? Id.create(new UniqueEntityID(raw.from_envelope_id)).getValue()
          : null,
        transactionId: raw.transaction_id
          ? Id.create(new UniqueEntityID(raw.transaction_id)).getValue()
          : null,
        processedIncomeId: raw.processed_income_id
          ? Id.create(new UniqueEntityID(raw.processed_income_id)).getValue()
          : null,
        amount: Balance.create({ balance: Number(raw.amount) }).getValue(),
        description: raw.description,
        month: Number(raw.month),
        year: Number(raw.year),
        fromUserName: fromUserObj?.name,
        toUserName: toUserObj?.name,
        fromEnvelopeName: fromEnvelopeObj?.name,
        createdAt: raw.created_at ? new Date(raw.created_at) : new Date(),
      },
      new UniqueEntityID(raw.id)
    ).getValue();
  }

  public static toPersistence(transfer: GroupTransfer): any {
    return {
      id: transfer.id.toString(),
      group_id: transfer.groupId.value,
      from_user_id: transfer.fromUserId.value,
      to_user_id: transfer.toUserId.value,
      from_envelope_id: transfer.fromEnvelopeId?.value ?? null,
      transaction_id: transfer.transactionId?.value ?? null,
      processed_income_id: transfer.processedIncomeId?.value ?? null,
      amount: transfer.amount.value,
      description: transfer.description,
      month: transfer.month,
      year: transfer.year,
    };
  }

  public static toDTO(transfer: GroupTransfer): GroupTransferDTO {
    return {
      id: transfer.id.toString(),
      groupId: transfer.groupId.value,
      fromUserId: transfer.fromUserId.value,
      fromUserName: transfer.fromUserName,
      toUserId: transfer.toUserId.value,
      toUserName: transfer.toUserName,
      fromEnvelopeId: transfer.fromEnvelopeId?.value ?? null,
      fromEnvelopeName: transfer.fromEnvelopeName,
      transactionId: transfer.transactionId?.value ?? null,
      processedIncomeId: transfer.processedIncomeId?.value ?? null,
      amount: transfer.amount.value,
      description: transfer.description,
      month: transfer.month,
      year: transfer.year,
      createdAt: transfer.createdAt,
    };
  }
}
