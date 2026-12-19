import { Result, right } from '../../../../shared/core/Result';
import { Balance } from '../../../../shared/domain/Balance';
import { Color } from '../../../../shared/domain/Color';
import { Description } from '../../../../shared/domain/Description';
import { Id } from '../../../../shared/domain/Id';
import { Name } from '../../../../shared/domain/Name';
import { Percentage } from '../../../../shared/domain/Percentage';
import { UniqueEntityID } from '../../../../shared/domain/UniqueEntityID';
import { Envelopes } from '../../../envelopes/domain/Envelopes';
import { Transactions } from '../../../transactions/domain';
import { Group, GroupMember } from '../../domain';
import { IGroupsRepository } from '../../repos/Interface';
import { GroupErrors } from '../GroupErrors';
import { CreateGroupUseCase } from '../create-group';
import { InviteMemberUseCase, RespondInvitationUseCase } from '../members';
import { ResourceResolver, ShareItemUseCase } from '../shares';
import { TransferGroupFundsUseCase } from '../transfers';

const makeGroupsRepo = (): jest.Mocked<IGroupsRepository> => ({
  createGroup: jest.fn().mockResolvedValue(undefined),
  getGroupById: jest.fn(),
  getAcceptedGroupsByUserId: jest.fn().mockResolvedValue([]),
  updateGroup: jest.fn().mockResolvedValue(true),
  deleteGroup: jest.fn().mockResolvedValue(true),
  getMember: jest.fn(),
  getMemberById: jest.fn(),
  getGroupMembers: jest.fn().mockResolvedValue([]),
  getPendingInvitationsForUser: jest.fn().mockResolvedValue([]),
  upsertMemberInvite: jest.fn(),
  updateMemberStatus: jest.fn().mockResolvedValue(true),
  removeMember: jest.fn().mockResolvedValue(true),
  createShare: jest.fn().mockResolvedValue(undefined),
  getShareById: jest.fn(),
  getSharesForGroup: jest.fn().mockResolvedValue([]),
  getSharesByOwnerAndResource: jest.fn().mockResolvedValue([]),
  findExistingShare: jest.fn().mockResolvedValue(null),
  deleteSharesForResourceInGroup: jest.fn().mockResolvedValue(0),
  deleteShare: jest.fn().mockResolvedValue(true),
  deleteSharesForMemberInGroup: jest.fn().mockResolvedValue(0),
  createTransfer: jest.fn().mockResolvedValue(undefined),
  getTransfersForGroupAndUser: jest.fn().mockResolvedValue([]),
});

const makeGroup = (id = 'group-1', ownerId = 'user-a') =>
  Group.create(
    {
      name: 'Família',
      description: 'Despesas da casa',
      ownerId: Id.create(new UniqueEntityID(ownerId)).getValue(),
    },
    new UniqueEntityID(id)
  ).getValue();

const makeMember = (
  id: string,
  groupId: string,
  userId: string,
  status: 'accepted' | 'pending' = 'accepted',
  role: 'owner' | 'member' = 'member',
  userName = 'User'
) =>
  GroupMember.create(
    {
      groupId: Id.create(new UniqueEntityID(groupId)).getValue(),
      userId: Id.create(new UniqueEntityID(userId)).getValue(),
      role,
      status,
      userName,
      userEmail: `${userId}@test.com`,
    },
    new UniqueEntityID(id)
  ).getValue();

const makeFakeUser = (id: string, name: string, email: string) => ({
  id: new UniqueEntityID(id),
  name: { value: name },
  email: { value: email },
});

const makeEnvelope = (id: string, userId: string, name: string) =>
  Envelopes.create(
    {
      name: Name.create({ name }).getValue(),
      userId: Id.create(new UniqueEntityID(userId)).getValue(),
      color: Color.create({ color: '#1877F2' }).getValue(),
      percentage: Percentage.create({ percentage: 50 }).getValue(),
      order: Balance.create({ balance: 1 }).getValue(),
    },
    new UniqueEntityID(id)
  ).getValue();

describe('Groups Module Use Cases', () => {
  describe('CreateGroupUseCase', () => {
    it('creates a group with valid name', async () => {
      const repo = makeGroupsRepo();
      repo.getGroupMembers.mockResolvedValue([
        makeMember('m-1', 'group-1', 'user-a', 'accepted', 'owner', 'Alice'),
      ]);
      const useCase = new CreateGroupUseCase(repo);

      const res = await useCase.execute({
        userId: 'user-a',
        name: 'Família',
        description: 'Grupo familiar',
      });

      expect(res.isRight()).toBe(true);
      expect(repo.createGroup).toHaveBeenCalledTimes(1);
    });

    it('fails when group name is empty', async () => {
      const repo = makeGroupsRepo();
      const useCase = new CreateGroupUseCase(repo);

      const res = await useCase.execute({ userId: 'user-a', name: '   ' });
      expect(res.isLeft()).toBe(true);
      expect(res.value).toBeInstanceOf(GroupErrors.ValidationError);
    });
  });

  describe('InviteMemberUseCase & RespondInvitationUseCase', () => {
    it('invites a registered user by email and sends a notification', async () => {
      const repo = makeGroupsRepo();
      repo.getGroupById.mockResolvedValue(makeGroup('group-1', 'user-a'));
      repo.getMember
        .mockResolvedValueOnce(makeMember('m-1', 'group-1', 'user-a', 'accepted', 'owner', 'Alice'))
        .mockResolvedValueOnce(null);
      repo.upsertMemberInvite.mockResolvedValue(
        makeMember('m-2', 'group-1', 'user-b', 'pending', 'member', 'Bruno')
      );

      const usersRepo: any = {
        exists: jest.fn().mockResolvedValue(true),
        getUserByEmail: jest
          .fn()
          .mockResolvedValue(makeFakeUser('user-b', 'Bruno', 'bruno@test.com')),
        getUserByUserId: jest
          .fn()
          .mockResolvedValue(makeFakeUser('user-a', 'Alice', 'alice@test.com')),
      };
      const notifyUseCase: any = {
        execute: jest.fn().mockResolvedValue(right(Result.ok({}))),
      };

      const useCase = new InviteMemberUseCase(repo, usersRepo, notifyUseCase);
      const res = await useCase.execute({
        groupId: 'group-1',
        inviterUserId: 'user-a',
        email: '  Bruno@Test.com ',
      });

      expect(res.isRight()).toBe(true);
      expect(repo.upsertMemberInvite).toHaveBeenCalledWith('group-1', 'user-b', 'user-a');
      expect(notifyUseCase.execute).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-b',
          type: 'group_invite',
        })
      );
    });

    it('accepts a pending invitation and notifies inviter', async () => {
      const repo = makeGroupsRepo();
      const pending = GroupMember.create(
        {
          groupId: Id.create(new UniqueEntityID('group-1')).getValue(),
          userId: Id.create(new UniqueEntityID('user-b')).getValue(),
          invitedById: Id.create(new UniqueEntityID('user-a')).getValue(),
          role: 'member',
          status: 'pending',
          userName: 'Bruno',
        },
        new UniqueEntityID('m-2')
      ).getValue();

      repo.getMemberById.mockResolvedValue(pending);
      repo.getGroupById.mockResolvedValue(makeGroup('group-1', 'user-a'));
      repo.getGroupMembers.mockResolvedValue([]);

      const notifyUseCase: any = {
        execute: jest.fn().mockResolvedValue(right(Result.ok({}))),
      };

      const useCase = new RespondInvitationUseCase(repo, notifyUseCase);
      const res = await useCase.execute({
        memberId: 'm-2',
        userId: 'user-b',
        accept: true,
      });

      expect(res.isRight()).toBe(true);
      expect(repo.updateMemberStatus).toHaveBeenCalledWith('m-2', 'accepted');
      expect(notifyUseCase.execute).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-a',
          type: 'group_invite_accepted',
        })
      );
    });
  });

  describe('ShareItemUseCase', () => {
    it('shares an envelope with all group members or specific member and sends notifications', async () => {
      const repo = makeGroupsRepo();
      repo.getGroupById.mockResolvedValue(makeGroup('group-1', 'user-a'));
      repo.getGroupMembers.mockResolvedValue([
        makeMember('m-1', 'group-1', 'user-a', 'accepted', 'owner', 'Alice'),
        makeMember('m-2', 'group-1', 'user-b', 'accepted', 'member', 'Bruno'),
        makeMember('m-3', 'group-1', 'user-c', 'accepted', 'member', 'Carla'),
      ]);

      const envelopesRepo: any = {
        getById: jest.fn().mockResolvedValue(makeEnvelope('env-1', 'user-a', 'housing')),
      };
      const resolver = new ResourceResolver(
        envelopesRepo,
        {} as any,
        {} as any,
        {} as any,
        {} as any
      );
      const usersRepo: any = {
        getUserByUserId: jest
          .fn()
          .mockResolvedValue(makeFakeUser('user-a', 'Alice', 'alice@test.com')),
      };
      const notifyUseCase: any = {
        execute: jest.fn().mockResolvedValue(right(Result.ok({}))),
      };

      const useCase = new ShareItemUseCase(repo, usersRepo, resolver, notifyUseCase);

      // 1. Share with ALL members
      const allRes = await useCase.execute({
        groupId: 'group-1',
        ownerUserId: 'user-a',
        resourceType: 'envelope',
        resourceId: 'env-1',
        shareWithAll: true,
      });

      expect(allRes.isRight()).toBe(true);
      expect(notifyUseCase.execute).toHaveBeenCalledTimes(2); // Bruno + Carla

      // 2. Share with specific member only (Bruno)
      notifyUseCase.execute.mockClear();
      const specificRes = await useCase.execute({
        groupId: 'group-1',
        ownerUserId: 'user-a',
        resourceType: 'envelope',
        resourceId: 'env-1',
        shareWithAll: false,
        targetUserIds: ['user-b'],
      });

      expect(specificRes.isRight()).toBe(true);
      expect(notifyUseCase.execute).toHaveBeenCalledTimes(1);
      expect(notifyUseCase.execute).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-b',
          type: 'item_shared',
        })
      );
    });
  });

  describe('TransferGroupFundsUseCase', () => {
    it('creates Debit bill transaction on sender envelope and pending-allocation ProcessedIncome on recipient', async () => {
      const repo = makeGroupsRepo();
      repo.getGroupById.mockResolvedValue(makeGroup('group-1', 'user-a'));
      repo.getMember
        .mockResolvedValueOnce(makeMember('m-1', 'group-1', 'user-a', 'accepted', 'owner', 'Alice'))
        .mockResolvedValueOnce(
          makeMember('m-2', 'group-1', 'user-b', 'accepted', 'member', 'Bruno')
        );

      const usersRepo: any = {
        getUserByUserId: jest.fn().mockImplementation((id: string) =>
          Promise.resolve(
            id === 'user-a'
              ? makeFakeUser('user-a', 'Alice', 'alice@test.com')
              : makeFakeUser('user-b', 'Bruno', 'bruno@test.com')
          )
        ),
      };

      const envelopesRepo: any = {
        getById: jest.fn().mockResolvedValue(makeEnvelope('env-a', 'user-a', 'housing')),
        getAmount: jest.fn().mockResolvedValue(500),
      };

      const fakeTx = Transactions.create(
        {
          envelopeId: Id.create(new UniqueEntityID('env-a')).getValue(),
          description: Description.create({ description: 'Ajuda mercado' }).getValue(),
          amount: Balance.create({ balance: 150 }).getValue(),
          date: new Date(2026, 11, 12),
          referenceYear: 2026,
          referenceMonth: 12,
          type: 'Debit',
          status: 'transaction.status.completed',
          paymentMethod: 'envelope.transaction.payment_method.BankTransfer',
        },
        new UniqueEntityID('tx-123')
      ).getValue();

      const createTxUseCase: any = {
        execute: jest.fn().mockResolvedValue(right(Result.ok(fakeTx))),
      };

      const processedIncomesRepository: any = {
        create: jest.fn().mockResolvedValue(undefined),
      };

      const notifyUseCase: any = {
        execute: jest.fn().mockResolvedValue(right(Result.ok({}))),
      };

      const useCase = new TransferGroupFundsUseCase(
        repo,
        usersRepo,
        envelopesRepo,
        createTxUseCase,
        processedIncomesRepository,
        notifyUseCase
      );

      const res = await useCase.execute({
        groupId: 'group-1',
        fromUserId: 'user-a',
        toUserId: 'user-b',
        fromEnvelopeId: 'env-a',
        amount: 150,
        year: 2026,
        month: 12,
        description: 'Ajuda mercado',
      });

      expect(res.isRight()).toBe(true);

      // Sender Debit bill transaction
      expect(createTxUseCase.execute).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-a',
          envelopeId: 'env-a',
          amount: 150,
          type: 'Debit',
          status: 'transaction.status.completed',
          paymentMethod: 'envelope.transaction.payment_method.BankTransfer',
        })
      );

      // Recipient Pending-Allocation ProcessedIncome
      expect(processedIncomesRepository.create).toHaveBeenCalledTimes(1);
      const createdPI = processedIncomesRepository.create.mock.calls[0][0];
      expect(createdPI.userId.value).toBe('user-b');
      expect(createdPI.totalIncomeProcessed.value).toBe(150);
      expect(createdPI.isPendingAllocation).toBe(true);
      expect(createdPI.isSplitted).toBe(false);
      expect(createdPI.shouldAddFixedExpenses).toBe(false);

      // Group transfer record & notification
      expect(repo.createTransfer).toHaveBeenCalledTimes(1);
      expect(notifyUseCase.execute).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-b',
          type: 'group_transfer_received',
        })
      );
    });

    it('rejects transfer when sender envelope has insufficient funds', async () => {
      const repo = makeGroupsRepo();
      repo.getGroupById.mockResolvedValue(makeGroup('group-1', 'user-a'));
      repo.getMember
        .mockResolvedValueOnce(makeMember('m-1', 'group-1', 'user-a', 'accepted', 'owner', 'Alice'))
        .mockResolvedValueOnce(
          makeMember('m-2', 'group-1', 'user-b', 'accepted', 'member', 'Bruno')
        );

      const envelopesRepo: any = {
        getById: jest.fn().mockResolvedValue(makeEnvelope('env-a', 'user-a', 'housing')),
        getAmount: jest.fn().mockResolvedValue(50),
      };

      const useCase = new TransferGroupFundsUseCase(
        repo,
        {} as any,
        envelopesRepo,
        {} as any,
        {} as any,
        {} as any
      );

      const res = await useCase.execute({
        groupId: 'group-1',
        fromUserId: 'user-a',
        toUserId: 'user-b',
        fromEnvelopeId: 'env-a',
        amount: 150,
        year: 2026,
        month: 12,
      });

      expect(res.isLeft()).toBe(true);
      expect(res.value).toBeInstanceOf(GroupErrors.InsufficientFundsError);
    });
  });
});
