import { randomUUID } from 'crypto';
import { Op } from 'sequelize';
import {
  Group,
  GroupMember,
  GroupMemberStatus,
  GroupTransfer,
} from '../../domain';
import { GroupSplitTransactionDTO } from '../../dtos';
import {
  GroupMap,
  GroupMemberMap,
  GroupTransferMap,
} from '../../mappers';
import { Money } from '../../../../shared/domain/Money';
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
        { model: this.models.Users, as: 'User', attributes: ['id', 'name', 'email', 'avatar'] },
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
        { model: this.models.Users, as: 'User', attributes: ['id', 'name', 'email', 'avatar'] },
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
        { model: this.models.Users, as: 'User', attributes: ['id', 'name', 'email', 'avatar'] },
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
        { model: this.models.Users, as: 'User', attributes: ['id', 'name', 'email', 'avatar'] },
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
        { model: this.models.Users, as: 'User', attributes: ['id', 'name', 'email', 'avatar'] },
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

  async getSplitsForGroup(groupId: string): Promise<GroupSplitTransactionDTO[]> {
    const rows = await this.models.TransactionSplits.findAll({
      where: { group_id: groupId },
      include: [
        { model: this.models.Users, as: 'OwnerUser', attributes: ['id', 'name', 'email', 'avatar'] },
        { model: this.models.Users, as: 'ParticipantUser', attributes: ['id', 'name', 'email', 'avatar'] },
        {
          model: this.models.Transactions,
          as: 'OwnerTransaction',
          attributes: ['id', 'description', 'amount', 'date', 'reference_year', 'reference_month', 'created_at'],
        },
        { model: this.models.Envelopes, as: 'OwnerEnvelope', attributes: ['id', 'name', 'color'] },
      ],
      order: [['created_at', 'DESC']],
    });

    const grouped = new Map<string, GroupSplitTransactionDTO>();

    for (const row of rows) {
      const plain = typeof row.get === 'function' ? row.get({ plain: true }) : row;
      const ownerTxId = plain.owner_transaction_id;
      const ownerTx = plain.OwnerTransaction;
      const ownerUser = plain.OwnerUser;
      const participantUser = plain.ParticipantUser;
      const ownerEnvelope = plain.OwnerEnvelope;

      if (!grouped.has(ownerTxId)) {
        const txDate = ownerTx?.date ? new Date(ownerTx.date) : new Date(plain.created_at);
        grouped.set(ownerTxId, {
          ownerTransactionId: ownerTxId,
          groupId: plain.group_id,
          description: ownerTx?.description ?? '',
          totalAmount: Money.round(Number(ownerTx?.amount ?? 0)),
          date: txDate,
          referenceYear: ownerTx?.reference_year ?? txDate.getFullYear(),
          referenceMonth: ownerTx?.reference_month ?? txDate.getMonth() + 1,
          envelopeName: ownerEnvelope?.name,
          envelopeColor: ownerEnvelope?.color,
          ownerUserId: plain.owner_user_id,
          ownerName: ownerUser?.name ?? '',
          ownerEmail: ownerUser?.email,
          ownerAvatar: ownerUser?.avatar ?? null,
          participants: [],
          createdAt: ownerTx?.created_at ? new Date(ownerTx.created_at) : new Date(plain.created_at),
        });
      }

      grouped.get(ownerTxId)!.participants.push({
        id: plain.id,
        participantUserId: plain.participant_user_id,
        participantName: participantUser?.name ?? '',
        participantEmail: participantUser?.email,
        participantAvatar: participantUser?.avatar ?? null,
        amount: Money.round(Number(plain.amount)),
        percentage: plain.percentage != null ? Number(plain.percentage) : null,
        status: plain.status,
        paidAt: plain.paid_at ? new Date(plain.paid_at) : null,
      });
    }

    return Array.from(grouped.values()).sort(
      (a, b) => b.date.getTime() - a.date.getTime() || b.createdAt.getTime() - a.createdAt.getTime()
    );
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
        { model: this.models.Users, as: 'FromUser', attributes: ['id', 'name', 'email', 'avatar'] },
        { model: this.models.Users, as: 'ToUser', attributes: ['id', 'name', 'email', 'avatar'] },
        { model: this.models.Envelopes, as: 'FromEnvelope', attributes: ['id', 'name'] },
      ],
      order: [['created_at', 'DESC']],
    });
    return rows.map((r: any) =>
      GroupTransferMap.toDomain(typeof r.get === 'function' ? r.get({ plain: true }) : r)
    );
  }
}
