import { randomUUID } from 'crypto';
import { Op } from 'sequelize';
import {
  Group,
  GroupMember,
  GroupMemberStatus,
  GroupShare,
  GroupTransfer,
  SharedResourceType,
} from '../../domain';
import {
  GroupMap,
  GroupMemberMap,
  GroupShareMap,
  GroupTransferMap,
} from '../../mappers';
import { IGroupsRepository } from '../Interface';

export class Repository implements IGroupsRepository {
  private models: any;

  constructor(models: any) {
    this.models = models;
  }

  async createGroup(group: Group): Promise<void> {
    const rawGroup = GroupMap.toPersistence(group);
    await this.models.sequelize.transaction(async (tx: any) => {
      await this.models.Groups.create(rawGroup, { transaction: tx });
      await this.models.GroupMembers.create(
        {
          id: randomUUID(),
          group_id: group.id.toString(),
          user_id: group.ownerId.value,
          invited_by_id: group.ownerId.value,
          role: 'owner',
          status: 'accepted',
        },
        { transaction: tx }
      );
    });
  }

  async getGroupById(groupId: string): Promise<Group | null> {
    const row = await this.models.Groups.findOne({
      where: { id: groupId },
      raw: true,
    });
    return row ? GroupMap.toDomain(row) : null;
  }

  async getAcceptedGroupsByUserId(
    userId: string
  ): Promise<Array<{ group: Group; members: GroupMember[] }>> {
    const myMemberships = await this.models.GroupMembers.findAll({
      where: { user_id: userId, status: 'accepted' },
      attributes: ['group_id'],
      raw: true,
    });

    const groupIds = myMemberships.map((m: any) => m.group_id);
    if (groupIds.length === 0) return [];

    const groups = await this.models.Groups.findAll({
      where: { id: { [Op.in]: groupIds } },
      order: [['created_at', 'DESC']],
      raw: true,
    });

    const allMembersRows = await this.models.GroupMembers.findAll({
      where: {
        group_id: { [Op.in]: groupIds },
        status: { [Op.in]: ['accepted', 'pending'] },
      },
      include: [
        { model: this.models.Users, as: 'User', attributes: ['id', 'name', 'email'] },
        { model: this.models.Users, as: 'InvitedBy', attributes: ['id', 'name'] },
      ],
      order: [
        ['role', 'ASC'],
        ['created_at', 'ASC'],
      ],
    });

    const membersByGroup = new Map<string, GroupMember[]>();
    for (const row of allMembersRows) {
      const plain = typeof row.get === 'function' ? row.get({ plain: true }) : row;
      const domainMember = GroupMemberMap.toDomain(plain);
      const list = membersByGroup.get(plain.group_id) ?? [];
      list.push(domainMember);
      membersByGroup.set(plain.group_id, list);
    }

    return groups.map((gRow: any) => ({
      group: GroupMap.toDomain(gRow),
      members: membersByGroup.get(gRow.id) ?? [],
    }));
  }

  async updateGroup(group: Group): Promise<boolean> {
    const [updated] = await this.models.Groups.update(
      {
        name: group.name,
        description: group.description,
      },
      { where: { id: group.id.toString() } }
    );
    return updated > 0;
  }

  async deleteGroup(groupId: string): Promise<boolean> {
    const deleted = await this.models.Groups.destroy({
      where: { id: groupId },
    });
    return deleted > 0;
  }

  async getMember(groupId: string, userId: string): Promise<GroupMember | null> {
    const row = await this.models.GroupMembers.findOne({
      where: { group_id: groupId, user_id: userId },
      include: [
        { model: this.models.Users, as: 'User', attributes: ['id', 'name', 'email'] },
        { model: this.models.Users, as: 'InvitedBy', attributes: ['id', 'name'] },
        { model: this.models.Groups, as: 'Group', attributes: ['id', 'name', 'description'] },
      ],
    });
    if (!row) return null;
    const plain = typeof row.get === 'function' ? row.get({ plain: true }) : row;
    return GroupMemberMap.toDomain(plain);
  }

  async getMemberById(memberId: string): Promise<GroupMember | null> {
    const row = await this.models.GroupMembers.findOne({
      where: { id: memberId },
      include: [
        { model: this.models.Users, as: 'User', attributes: ['id', 'name', 'email'] },
        { model: this.models.Users, as: 'InvitedBy', attributes: ['id', 'name'] },
        { model: this.models.Groups, as: 'Group', attributes: ['id', 'name', 'description'] },
      ],
    });
    if (!row) return null;
    const plain = typeof row.get === 'function' ? row.get({ plain: true }) : row;
    return GroupMemberMap.toDomain(plain);
  }

  async getGroupMembers(groupId: string): Promise<GroupMember[]> {
    const rows = await this.models.GroupMembers.findAll({
      where: {
        group_id: groupId,
        status: { [Op.in]: ['accepted', 'pending'] },
      },
      include: [
        { model: this.models.Users, as: 'User', attributes: ['id', 'name', 'email'] },
        { model: this.models.Users, as: 'InvitedBy', attributes: ['id', 'name'] },
      ],
      order: [
        ['role', 'ASC'],
        ['created_at', 'ASC'],
      ],
    });
    return rows.map((r: any) =>
      GroupMemberMap.toDomain(typeof r.get === 'function' ? r.get({ plain: true }) : r)
    );
  }

  async getPendingInvitationsForUser(userId: string): Promise<GroupMember[]> {
    const rows = await this.models.GroupMembers.findAll({
      where: { user_id: userId, status: 'pending' },
      include: [
        { model: this.models.Users, as: 'User', attributes: ['id', 'name', 'email'] },
        { model: this.models.Users, as: 'InvitedBy', attributes: ['id', 'name'] },
        { model: this.models.Groups, as: 'Group', attributes: ['id', 'name', 'description'] },
      ],
      order: [['created_at', 'DESC']],
    });
    return rows.map((r: any) =>
      GroupMemberMap.toDomain(typeof r.get === 'function' ? r.get({ plain: true }) : r)
    );
  }

  async upsertMemberInvite(
    groupId: string,
    userId: string,
    invitedById: string
  ): Promise<GroupMember> {
    const existing = await this.models.GroupMembers.findOne({
      where: { group_id: groupId, user_id: userId },
      raw: true,
    });

    let memberId: string;
    if (existing) {
      memberId = existing.id;
      await this.models.GroupMembers.update(
        {
          status: 'pending',
          invited_by_id: invitedById,
          role: 'member',
        },
        { where: { id: memberId } }
      );
    } else {
      memberId = randomUUID();
      await this.models.GroupMembers.create({
        id: memberId,
        group_id: groupId,
        user_id: userId,
        invited_by_id: invitedById,
        role: 'member',
        status: 'pending',
      });
    }

    const loaded = await this.getMemberById(memberId);
    return loaded!;
  }

  async updateMemberStatus(memberId: string, status: GroupMemberStatus): Promise<boolean> {
    const [updated] = await this.models.GroupMembers.update(
      { status },
      { where: { id: memberId } }
    );
    return updated > 0;
  }

  async removeMember(groupId: string, userId: string): Promise<boolean> {
    const deleted = await this.models.GroupMembers.destroy({
      where: { group_id: groupId, user_id: userId },
    });
    return deleted > 0;
  }

  async createShare(share: GroupShare): Promise<void> {
    const rawData = GroupShareMap.toPersistence(share);
    await this.models.GroupShares.create(rawData);
  }

  async getShareById(shareId: string): Promise<GroupShare | null> {
    const row = await this.models.GroupShares.findOne({
      where: { id: shareId },
      include: [
        { model: this.models.Users, as: 'OwnerUser', attributes: ['id', 'name', 'email'] },
        { model: this.models.Users, as: 'TargetUser', attributes: ['id', 'name', 'email'] },
        { model: this.models.Groups, as: 'Group', attributes: ['id', 'name'] },
      ],
    });
    if (!row) return null;
    const plain = typeof row.get === 'function' ? row.get({ plain: true }) : row;
    return GroupShareMap.toDomain(plain);
  }

  async getSharesForGroup(groupId: string): Promise<GroupShare[]> {
    const rows = await this.models.GroupShares.findAll({
      where: { group_id: groupId },
      include: [
        { model: this.models.Users, as: 'OwnerUser', attributes: ['id', 'name', 'email'] },
        { model: this.models.Users, as: 'TargetUser', attributes: ['id', 'name', 'email'] },
        { model: this.models.Groups, as: 'Group', attributes: ['id', 'name'] },
      ],
      order: [['created_at', 'DESC']],
    });
    return rows.map((r: any) =>
      GroupShareMap.toDomain(typeof r.get === 'function' ? r.get({ plain: true }) : r)
    );
  }

  async getSharesByOwnerAndResource(
    ownerUserId: string,
    resourceType: SharedResourceType,
    resourceId: string
  ): Promise<GroupShare[]> {
    const rows = await this.models.GroupShares.findAll({
      where: {
        owner_user_id: ownerUserId,
        resource_type: resourceType,
        resource_id: resourceId,
      },
      include: [
        { model: this.models.Users, as: 'OwnerUser', attributes: ['id', 'name', 'email'] },
        { model: this.models.Users, as: 'TargetUser', attributes: ['id', 'name', 'email'] },
        { model: this.models.Groups, as: 'Group', attributes: ['id', 'name'] },
      ],
      order: [['created_at', 'DESC']],
    });
    return rows.map((r: any) =>
      GroupShareMap.toDomain(typeof r.get === 'function' ? r.get({ plain: true }) : r)
    );
  }

  async findExistingShare(
    groupId: string,
    ownerUserId: string,
    resourceType: SharedResourceType,
    resourceId: string,
    targetUserId: string | null
  ): Promise<GroupShare | null> {
    const row = await this.models.GroupShares.findOne({
      where: {
        group_id: groupId,
        owner_user_id: ownerUserId,
        resource_type: resourceType,
        resource_id: resourceId,
        target_user_id: targetUserId,
      },
      raw: true,
    });
    return row ? GroupShareMap.toDomain(row) : null;
  }

  async deleteSharesForResourceInGroup(
    groupId: string,
    ownerUserId: string,
    resourceType: SharedResourceType,
    resourceId: string
  ): Promise<number> {
    return this.models.GroupShares.destroy({
      where: {
        group_id: groupId,
        owner_user_id: ownerUserId,
        resource_type: resourceType,
        resource_id: resourceId,
      },
    });
  }

  async deleteShare(shareId: string): Promise<boolean> {
    const deleted = await this.models.GroupShares.destroy({
      where: { id: shareId },
    });
    return deleted > 0;
  }

  async deleteSharesForMemberInGroup(groupId: string, userId: string): Promise<number> {
    return this.models.GroupShares.destroy({
      where: {
        group_id: groupId,
        [Op.or]: [{ owner_user_id: userId }, { target_user_id: userId }],
      },
    });
  }

  async createTransfer(transfer: GroupTransfer): Promise<void> {
    const rawData = GroupTransferMap.toPersistence(transfer);
    await this.models.GroupTransfers.create(rawData);
  }

  async getTransfersForGroupAndUser(groupId: string, userId: string): Promise<GroupTransfer[]> {
    const rows = await this.models.GroupTransfers.findAll({
      where: {
        group_id: groupId,
        [Op.or]: [{ from_user_id: userId }, { to_user_id: userId }],
      },
      include: [
        { model: this.models.Users, as: 'FromUser', attributes: ['id', 'name', 'email'] },
        { model: this.models.Users, as: 'ToUser', attributes: ['id', 'name', 'email'] },
        { model: this.models.Envelopes, as: 'FromEnvelope', attributes: ['id', 'name'] },
      ],
      order: [['created_at', 'DESC']],
    });
    return rows.map((r: any) =>
      GroupTransferMap.toDomain(typeof r.get === 'function' ? r.get({ plain: true }) : r)
    );
  }
}
