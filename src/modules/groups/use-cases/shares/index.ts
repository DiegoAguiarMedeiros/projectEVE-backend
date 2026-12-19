import { Response } from 'express';
import { AppError } from '../../../../shared/core/AppError';
import { Either, Result, left, right } from '../../../../shared/core/Result';
import { UseCase } from '../../../../shared/core/UseCase';
import { Id } from '../../../../shared/domain/Id';
import { UniqueEntityID } from '../../../../shared/domain/UniqueEntityID';
import { BaseController } from '../../../../shared/infrastructure/http/models/BaseController';
import { DecodedExpressRequest } from '../../../../shared/infrastructure/http/models/DecodedExpressRequest';
import { socketService } from '../../../../shared/infrastructure/services/SocketService';
import { DebtMap } from '../../../debts/mappers';
import { Interface as IDebtsRepo } from '../../../debts/repos/Interface';
import { debtRepo } from '../../../debts/repos/implementation';
import { CreditCardMap } from '../../../credit-cards/mappers';
import { Interface as ICreditCardsRepo } from '../../../credit-cards/repos/Interface';
import { creditCardRepo } from '../../../credit-cards/repos/implementation';
import { EnvelopesMap } from '../../../envelopes/mappers';
import { Interface as IEnvelopesRepo } from '../../../envelopes/repos/Interface';
import { envelopeRepo } from '../../../envelopes/repos/implementation';
import { FixedExpenseMap } from '../../../fixed-expenses/mappers';
import { Interface as IFixedExpensesRepo } from '../../../fixed-expenses/repos/Interface';
import { fixedExpenseRepo } from '../../../fixed-expenses/repos/implementation';
import { GoalsMap } from '../../../goals/mappers';
import { Interface as IGoalsRepo } from '../../../goals/repos/Interface';
import { goalsRepo } from '../../../goals/repos/implementation';
import {
  CreateNotificationUseCase,
  createNotificationUseCase,
} from '../../../notifications/use-cases/create';
import { TransactionsMap } from '../../../transactions/mappers';
import { Interface as ITransactionsRepo } from '../../../transactions/repos/Interface';
import { transactionRepo } from '../../../transactions/repos/implementation';
import { ProcessedIncomesMap } from '../../../processed-incomes/mappers';
import { Interface as IProcessedIncomesRepo } from '../../../processed-incomes/repos/Interface';
import { processedIncomesRepo } from '../../../processed-incomes/repos/implementation';
import { MONTHS } from '../../../../shared/constants/months';
import { Interface as IUserRepo } from '../../../users/repos/Interface';
import { userRepo } from '../../../users/repos/implementation';
import {
  GroupShare,
  SharedResourceType,
  VALID_SHARED_RESOURCE_TYPES,
} from '../../domain';
import {
  GroupShareDTO,
  GroupSharesResponseDTO,
  HydratedGroupShareDTO,
  ShareItemDTO,
} from '../../dtos';
import { GroupShareMap } from '../../mappers';
import { IGroupsRepository } from '../../repos/Interface';
import { groupsRepo } from '../../repos/implementation';
import { GroupErrors } from '../GroupErrors';

export class ResourceResolver {
  constructor(
    private envelopesRepo: IEnvelopesRepo,
    private transactionsRepo: ITransactionsRepo,
    private fixedExpensesRepo: IFixedExpensesRepo,
    private debtsRepo: IDebtsRepo,
    private goalsRepository: IGoalsRepo,
    private processedIncomeRepo?: IProcessedIncomesRepo,
    private creditCardsRepo?: ICreditCardsRepo
  ) {}

  async verifyOwnershipAndGetLabel(
    ownerUserId: string,
    resourceType: SharedResourceType,
    resourceId: string
  ): Promise<string | null> {
    switch (resourceType) {
      case 'budget':
        return resourceId === ownerUserId ? 'nav.budget' : null;
      case 'income':
        return resourceId === ownerUserId ? 'nav.incomes' : null;
      case 'envelope': {
        if (resourceId === ownerUserId) return 'nav.envelopes';
        const env = await this.envelopesRepo.getById(resourceId, ownerUserId);
        return env ? env.name.value : null;
      }
      case 'credit_card': {
        if (resourceId === ownerUserId) return 'nav.cards';
        if (!this.creditCardsRepo) return null;
        const card = await this.creditCardsRepo.getById(resourceId, ownerUserId);
        return card ? card.name.value : null;
      }
      case 'transaction': {
        const tx = await this.transactionsRepo.getById(resourceId, ownerUserId);
        return tx ? tx.description.value : null;
      }
      case 'fixed_expense': {
        const fe = await this.fixedExpensesRepo.getById(resourceId, ownerUserId);
        return fe ? fe.description.value : null;
      }
      case 'debt': {
        if (resourceId === ownerUserId) return 'nav.debts';
        const debt = await this.debtsRepo.getById(resourceId, ownerUserId);
        return debt ? debt.description.value : null;
      }
      case 'goal': {
        if (resourceId === ownerUserId) return 'nav.goals';
        const goal = await this.goalsRepository.getById(resourceId, ownerUserId);
        return goal ? goal.description.value : null;
      }
      default:
        return null;
    }
  }

  async hydrateResource(
    ownerUserId: string,
    resourceType: SharedResourceType,
    resourceId: string,
    year: number,
    month: number,
    includeTransactions = true
  ): Promise<{ label: string; data: HydratedGroupShareDTO['data'] } | null> {
    switch (resourceType) {
      case 'budget': {
        if (resourceId !== ownerUserId) return null;
        const [
          incomeMonth,
          goalsMonth,
          expensesMonth,
          incomeYear,
          goalsYear,
          expensesYear,
          currentEnvelopes,
          upcomingTxs,
          allEnvelopes,
        ] = await Promise.all([
          this.transactionsRepo.getIncomesMonthOverview(year, month, ownerUserId),
          this.transactionsRepo.getGoalsMonthOverview(year, month, ownerUserId),
          this.transactionsRepo.getExpensesMonthOverview(year, month, ownerUserId),
          this.transactionsRepo.getIncomesByYear(year, ownerUserId),
          this.transactionsRepo.getGoalsByYear(year, ownerUserId),
          this.transactionsRepo.getExpensesByYear(year, ownerUserId),
          this.envelopesRepo.getAnalyticsCurrentEnvelopes(ownerUserId, year, month),
          this.transactionsRepo.getUpcomingPendingTransaction(
            ownerUserId,
            0,
            25,
            undefined,
            undefined,
            year,
            month
          ),
          this.envelopesRepo.getAll(ownerUserId),
        ]);

        const incM = incomeMonth ?? 0;
        const goalM = goalsMonth ?? 0;
        const expM = expensesMonth ?? 0;
        const incY = incomeYear ?? Array(12).fill(0);
        const goalY = goalsYear ?? Array(12).fill(0);
        const expY = expensesYear ?? Array(12).fill(0);

        return {
          label: 'nav.budget',
          data: {
            monthOverview: [
              { title: 'incomes', total: incM, icon: 'CallMadeIcon', color: 'primary' },
              { title: 'goals', total: goalM, icon: 'SavingsIcon', color: 'info' },
              { title: 'expenses', total: expM, icon: 'SouthEastIcon', color: 'error' },
              {
                title: 'balance',
                total: incM - expM - goalM,
                icon: 'AttachMoneyIcon',
                color: 'success',
              },
            ],
            envelopesByYear: {
              categories: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Out', 'Nov', 'Dez'],
              series: [
                { name: 'incomes', data: incY },
                { name: 'goals', data: goalY },
                { name: 'expenses', data: expY },
                {
                  name: 'balance',
                  data: MONTHS.map((_, idx) => (incY[idx] ?? 0) - (expY[idx] ?? 0) - (goalY[idx] ?? 0)),
                },
              ],
            },
            currentEnvelopes,
            upcomingPending: upcomingTxs.map((t) => TransactionsMap.toDTO(t)),
            envelopes: allEnvelopes.map((e) => EnvelopesMap.toDTO(e)),
          },
        };
      }
      case 'income': {
        if (resourceId !== ownerUserId || !this.processedIncomeRepo) return null;
        const [items, total, allEnvelopes] = await Promise.all([
          this.processedIncomeRepo.getAllByYearMonth(ownerUserId, year, month, 0, 100),
          this.processedIncomeRepo.getTotalbyMonth(year, month, ownerUserId),
          this.envelopesRepo.getAll(ownerUserId),
        ]);
        return {
          label: 'nav.incomes',
          data: {
            items: items.map((pi) => ProcessedIncomesMap.toDTO(pi)),
            total: total?.total ?? 0,
            envelopes: allEnvelopes.map((e) => EnvelopesMap.toDTO(e)),
          },
        };
      }
      case 'envelope': {
        if (resourceId === ownerUserId) {
          const monthlyEnvs = await this.envelopesRepo.getAllMonthly(ownerUserId, year, month);
          const hydratedEnvs = await Promise.all(
            monthlyEnvs.map(async (env) => {
              const envId = env.id.toString();
              const [used, txs] = await Promise.all([
                this.envelopesRepo.getUsedByEnvelopeID(envId, year, month),
                this.transactionsRepo.getAllByEnvelope(ownerUserId, envId, year, month, 0, 100),
              ]);
              const txDTOs = txs.map((t) => TransactionsMap.toDTO(t));
              const totalIn = txDTOs
                .filter((t) => t.type === 'Credit')
                .reduce((acc, t) => acc + Number(t.amount ?? 0), 0);
              const totalOut = txDTOs
                .filter((t) => t.type === 'Debit')
                .reduce((acc, t) => acc + Number(t.amount ?? 0), 0);
              const envDTO = EnvelopesMap.toDTO(env);
              return {
                ...envDTO,
                used: used ?? 0,
                totalIn,
                totalOut,
                includeTransactions,
                transactions: includeTransactions ? txDTOs : [],
              };
            })
          );
          return {
            label: 'nav.envelopes',
            data: { all: true as const, envelopes: hydratedEnvs },
          };
        }
        const monthlyEnvs = await this.envelopesRepo.getAllMonthly(ownerUserId, year, month);
        const env = monthlyEnvs.find((e) => e.id.toString() === resourceId);
        if (!env) return null;
        const [used, txs] = await Promise.all([
          this.envelopesRepo.getUsedByEnvelopeID(resourceId, year, month),
          this.transactionsRepo.getAllByEnvelope(ownerUserId, resourceId, year, month, 0, 100),
        ]);
        const envDTO = EnvelopesMap.toDTO(env);
        const txDTOs = txs.map((t) => TransactionsMap.toDTO(t));
        const totalIn = txDTOs
          .filter((t) => t.type === 'Credit')
          .reduce((acc, t) => acc + Number(t.amount ?? 0), 0);
        const totalOut = txDTOs
          .filter((t) => t.type === 'Debit')
          .reduce((acc, t) => acc + Number(t.amount ?? 0), 0);
        return {
          label: env.name.value,
          data: {
            ...envDTO,
            used: used ?? 0,
            totalIn,
            totalOut,
            includeTransactions,
            transactions: includeTransactions ? txDTOs : [],
          },
        };
      }
      case 'credit_card': {
        if (!this.creditCardsRepo) return null;
        const [summaryMap, allEnvs] = await Promise.all([
          this.transactionsRepo.getCardsMonthlySummary
            ? this.transactionsRepo.getCardsMonthlySummary(ownerUserId, year, month)
            : Promise.resolve({} as Record<string, { total: number; count: number }>),
          this.envelopesRepo.getAll(ownerUserId),
        ]);
        const envDTOs = allEnvs.map((e) => EnvelopesMap.toDTO(e));

        if (resourceId === ownerUserId) {
          const allCards = await this.creditCardsRepo.getAll(ownerUserId, 0, 100);
          const hydratedCards = await Promise.all(
            allCards.map(async (card) => {
              const cId = card.id.toString();
              const txs =
                includeTransactions && this.transactionsRepo.getAllByCard
                  ? await this.transactionsRepo.getAllByCard(ownerUserId, cId, year, month, 0, 100)
                  : [];
              const s = summaryMap[cId];
              return {
                ...CreditCardMap.toDTO(card),
                monthlyTotal: s?.total ?? 0,
                transactionCount: s?.count ?? 0,
                includeTransactions,
                transactions: includeTransactions ? txs.map((t) => TransactionsMap.toDTO(t)) : [],
              };
            })
          );
          return {
            label: 'nav.cards',
            data: { all: true as const, cards: hydratedCards, envelopes: envDTOs },
          };
        }

        const card = await this.creditCardsRepo.getById(resourceId, ownerUserId);
        if (!card) return null;
        const txs =
          includeTransactions && this.transactionsRepo.getAllByCard
            ? await this.transactionsRepo.getAllByCard(ownerUserId, resourceId, year, month, 0, 100)
            : [];
        const s = summaryMap[resourceId];
        return {
          label: card.name.value,
          data: {
            ...CreditCardMap.toDTO(card),
            monthlyTotal: s?.total ?? 0,
            transactionCount: s?.count ?? 0,
            includeTransactions,
            transactions: includeTransactions ? txs.map((t) => TransactionsMap.toDTO(t)) : [],
            envelopes: envDTOs,
          },
        };
      }
      case 'transaction': {
        const tx = await this.transactionsRepo.getById(resourceId, ownerUserId);
        if (!tx) return null;
        const txDTO = TransactionsMap.toDTO(tx);
        const env = tx.envelopeId
          ? await this.envelopesRepo.getById(tx.envelopeId.value, ownerUserId)
          : null;
        return {
          label: tx.description.value,
          data: {
            ...txDTO,
            envelopeName: env?.name.value,
            envelopeColor: env?.color.value,
          },
        };
      }
      case 'fixed_expense': {
        const fe = await this.fixedExpensesRepo.getById(resourceId, ownerUserId);
        if (!fe) return null;
        const feDTO = FixedExpenseMap.toDTO(fe);
        const env = await this.envelopesRepo.getById(fe.envelopeId.value, ownerUserId);
        return {
          label: fe.description.value,
          data: {
            ...feDTO,
            envelopeName: env?.name.value,
            envelopeColor: env?.color.value,
          },
        };
      }
      case 'debt': {
        if (resourceId === ownerUserId) {
          const allDebts = await this.debtsRepo.getAll(ownerUserId, 0, 100);
          return {
            label: 'nav.debts',
            data: { all: true as const, debts: allDebts.map((d) => DebtMap.toDTO(d)) },
          };
        }
        const debt = await this.debtsRepo.getById(resourceId, ownerUserId);
        if (!debt) return null;
        return {
          label: debt.description.value,
          data: DebtMap.toDTO(debt),
        };
      }
      case 'goal': {
        const cumulativeTotal = await this.transactionsRepo.getGoalsCumulativeAmount(
          year,
          month,
          ownerUserId
        );
        if (resourceId === ownerUserId) {
          const allGoals = await this.goalsRepository.getAll(ownerUserId, 0, 100);
          return {
            label: 'nav.goals',
            data: {
              all: true as const,
              goals: allGoals.map((g) => GoalsMap.toDTO(g)),
              cumulativeTotal: cumulativeTotal ?? 0,
            },
          };
        }
        const goal = await this.goalsRepository.getById(resourceId, ownerUserId);
        if (!goal) return null;
        const goalDTO = GoalsMap.toDTO(goal);
        return {
          label: goal.description.value,
          data: {
            ...goalDTO,
            savedAmount: goalDTO.amount,
            cumulativeTotal: cumulativeTotal ?? 0,
          },
        };
      }
      default:
        return null;
    }
  }
}

export type ShareItemResponse = Either<
  | AppError.UnexpectedError
  | GroupErrors.GroupNotFoundError
  | GroupErrors.NotGroupMemberError
  | GroupErrors.ResourceNotFoundError
  | GroupErrors.ValidationError,
  Result<GroupShareDTO[]>
>;

export class ShareItemUseCase implements UseCase<ShareItemDTO, Promise<ShareItemResponse>> {
  constructor(
    private repo: IGroupsRepository,
    private usersRepo: IUserRepo,
    private resolver: ResourceResolver,
    private notifyUseCase: CreateNotificationUseCase
  ) {}

  async execute(request: ShareItemDTO): Promise<ShareItemResponse> {
    try {
      if (!VALID_SHARED_RESOURCE_TYPES.includes(request.resourceType)) {
        return left(new GroupErrors.ValidationError('errors.groups.invalid_resource_type'));
      }

      const group = await this.repo.getGroupById(request.groupId);
      if (!group) {
        return left(new GroupErrors.GroupNotFoundError());
      }

      const members = await this.repo.getGroupMembers(request.groupId);
      const acceptedMembers = members.filter((m) => m.status === 'accepted');
      const ownerMembership = acceptedMembers.find((m) => m.userId.value === request.ownerUserId);
      if (!ownerMembership) {
        return left(new GroupErrors.NotGroupMemberError());
      }

      const resourceLabel = await this.resolver.verifyOwnershipAndGetLabel(
        request.ownerUserId,
        request.resourceType,
        request.resourceId
      );
      if (resourceLabel === null) {
        return left(new GroupErrors.ResourceNotFoundError());
      }

      const isAll =
        request.shareWithAll === true ||
        !request.targetUserIds ||
        request.targetUserIds.length === 0;

      const uniqueTargetIds = isAll
        ? []
        : Array.from(new Set(request.targetUserIds!.filter(Boolean)));

      if (!isAll) {
        for (const targetId of uniqueTargetIds) {
          if (targetId === request.ownerUserId) {
            return left(new GroupErrors.ValidationError('errors.groups.cannot_share_with_self'));
          }
          const targetMember = acceptedMembers.find((m) => m.userId.value === targetId);
          if (!targetMember) {
            return left(new GroupErrors.ValidationError('errors.groups.target_not_member'));
          }
        }
      }

      // Replace previous shares of this same resource in this group so target selection stays clean
      await this.repo.deleteSharesForResourceInGroup(
        request.groupId,
        request.ownerUserId,
        request.resourceType,
        request.resourceId
      );

      const createdShares: GroupShareDTO[] = [];
      const groupIdVO = Id.create(new UniqueEntityID(request.groupId)).getValue();
      const ownerIdVO = Id.create(new UniqueEntityID(request.ownerUserId)).getValue();
      const resourceIdVO = Id.create(new UniqueEntityID(request.resourceId)).getValue();

      const includeTransactions = request.includeTransactions !== false;

      if (isAll) {
        const share = GroupShare.create({
          groupId: groupIdVO,
          ownerUserId: ownerIdVO,
          targetUserId: null,
          resourceType: request.resourceType,
          resourceId: resourceIdVO,
          includeTransactions,
          groupName: group.name,
        }).getValue();
        await this.repo.createShare(share);
        createdShares.push(GroupShareMap.toDTO(share, resourceLabel));
      } else {
        for (const targetId of uniqueTargetIds) {
          const targetMember = acceptedMembers.find((m) => m.userId.value === targetId);
          const share = GroupShare.create({
            groupId: groupIdVO,
            ownerUserId: ownerIdVO,
            targetUserId: Id.create(new UniqueEntityID(targetId)).getValue(),
            resourceType: request.resourceType,
            resourceId: resourceIdVO,
            includeTransactions,
            targetUserName: targetMember?.userName ?? null,
            groupName: group.name,
          }).getValue();
          await this.repo.createShare(share);
          createdShares.push(GroupShareMap.toDTO(share, resourceLabel));
        }
      }

      const ownerUser = await this.usersRepo.getUserByUserId(request.ownerUserId);
      const notifyRecipients = isAll
        ? acceptedMembers
            .filter((m) => m.userId.value !== request.ownerUserId)
            .map((m) => m.userId.value)
        : uniqueTargetIds;

      for (const recipientId of notifyRecipients) {
        await this.notifyUseCase.execute({
          userId: recipientId,
          type: 'item_shared',
          title: 'groups.notifications.item_shared_title',
          message: `${ownerUser.name.value}|${request.resourceType}|${resourceLabel}|${group.name}`,
          metadata: {
            groupId: request.groupId,
            groupName: group.name,
            resourceType: request.resourceType,
            resourceId: request.resourceId,
            resourceLabel,
            senderId: request.ownerUserId,
            senderName: ownerUser.name.value,
            shareWithAll: isAll,
          },
        });

        socketService.emitToUser(recipientId, 'sync:invalidate', {
          resource: 'groups',
          method: 'POST',
          keys: [['group-shares'], ['groups'], ['notifications'], ['notifications-unread-count']],
          timestamp: Date.now(),
        });
      }

      return right(Result.ok<GroupShareDTO[]>(createdShares));
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class ShareItemController extends BaseController {
  constructor(private useCase: ShareItemUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: ownerUserId } = req.decoded;
    const { groupId } = req.params as Record<string, string>;
    const result = await this.useCase.execute({
      groupId,
      ownerUserId,
      resourceType: req.body.resourceType,
      resourceId: req.body.resourceId,
      shareWithAll: req.body.shareWithAll,
      targetUserIds: req.body.targetUserIds,
      includeTransactions: req.body.includeTransactions,
    });

    if (result.isLeft()) {
      const error = result.value;
      if (
        error instanceof GroupErrors.GroupNotFoundError ||
        error instanceof GroupErrors.ResourceNotFoundError
      ) {
        return this.notFound(res, error.getErrorValue().message);
      }
      if (error instanceof GroupErrors.NotGroupMemberError) {
        return this.forbidden(res, error.getErrorValue().message);
      }
      if (error instanceof GroupErrors.ValidationError) {
        return this.clientError(res, error.getErrorValue().message);
      }
      return this.fail(res, error.getErrorValue());
    }

    return this.ok(res, result.value.getValue());
  }
}

export class GetGroupSharesUseCase
  implements
    UseCase<
      { groupId: string; userId: string; year: number; month: number },
      Promise<
        Either<
          AppError.UnexpectedError | GroupErrors.GroupNotFoundError | GroupErrors.NotGroupMemberError,
          Result<GroupSharesResponseDTO>
        >
      >
    >
{
  constructor(
    private repo: IGroupsRepository,
    private resolver: ResourceResolver
  ) {}

  async execute(request: {
    groupId: string;
    userId: string;
    year: number;
    month: number;
  }): Promise<
    Either<
      AppError.UnexpectedError | GroupErrors.GroupNotFoundError | GroupErrors.NotGroupMemberError,
      Result<GroupSharesResponseDTO>
    >
  > {
    try {
      const group = await this.repo.getGroupById(request.groupId);
      if (!group) {
        return left(new GroupErrors.GroupNotFoundError());
      }

      const membership = await this.repo.getMember(request.groupId, request.userId);
      if (!membership || membership.status !== 'accepted') {
        return left(new GroupErrors.NotGroupMemberError());
      }

      const allShares = await this.repo.getSharesForGroup(request.groupId);

      const visibleToMe = allShares.filter(
        (s) =>
          s.ownerUserId.value !== request.userId &&
          (s.targetUserId === null || s.targetUserId.value === request.userId)
      );

      const ownedByMe = allShares.filter((s) => s.ownerUserId.value === request.userId);

      const sharedWithMe: HydratedGroupShareDTO[] = [];
      for (const share of visibleToMe) {
        const hydrated = await this.resolver.hydrateResource(
          share.ownerUserId.value,
          share.resourceType,
          share.resourceId.value,
          request.year,
          request.month,
          share.includeTransactions
        );
        if (hydrated) {
          sharedWithMe.push({
            ...GroupShareMap.toDTO(share, hydrated.label),
            data: hydrated.data,
          });
        }
      }

      const myShares: GroupShareDTO[] = [];
      for (const share of ownedByMe) {
        const label = await this.resolver.verifyOwnershipAndGetLabel(
          share.ownerUserId.value,
          share.resourceType,
          share.resourceId.value
        );
        if (label !== null) {
          myShares.push(GroupShareMap.toDTO(share, label));
        }
      }

      return right(Result.ok<GroupSharesResponseDTO>({ sharedWithMe, myShares }));
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class GetGroupSharesController extends BaseController {
  constructor(private useCase: GetGroupSharesUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: userId } = req.decoded;
    const { groupId } = req.params as Record<string, string>;
    const now = new Date();
    const year = req.query.year ? Number(req.query.year) : now.getFullYear();
    const month = req.query.month ? Number(req.query.month) : now.getMonth() + 1;

    const result = await this.useCase.execute({ groupId, userId, year, month });
    if (result.isLeft()) {
      const error = result.value;
      if (error instanceof GroupErrors.GroupNotFoundError) {
        return this.notFound(res, error.getErrorValue().message);
      }
      if (error instanceof GroupErrors.NotGroupMemberError) {
        return this.forbidden(res, error.getErrorValue().message);
      }
      return this.fail(res, error.getErrorValue());
    }
    return this.ok(res, result.value.getValue());
  }
}

export class GetResourceSharesUseCase
  implements
    UseCase<
      { ownerUserId: string; resourceType: SharedResourceType; resourceId: string },
      Promise<Either<AppError.UnexpectedError, Result<GroupShareDTO[]>>>
    >
{
  constructor(private repo: IGroupsRepository) {}

  async execute(request: {
    ownerUserId: string;
    resourceType: SharedResourceType;
    resourceId: string;
  }): Promise<Either<AppError.UnexpectedError, Result<GroupShareDTO[]>>> {
    try {
      const shares = await this.repo.getSharesByOwnerAndResource(
        request.ownerUserId,
        request.resourceType,
        request.resourceId
      );
      return right(Result.ok<GroupShareDTO[]>(shares.map((s) => GroupShareMap.toDTO(s))));
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class GetResourceSharesController extends BaseController {
  constructor(private useCase: GetResourceSharesUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: ownerUserId } = req.decoded;
    const resourceType = String(req.query.resourceType ?? '') as SharedResourceType;
    const resourceId = String(req.query.resourceId ?? '');

    if (!VALID_SHARED_RESOURCE_TYPES.includes(resourceType) || !resourceId) {
      return this.clientError(res, 'errors.groups.invalid_resource_type');
    }

    const result = await this.useCase.execute({ ownerUserId, resourceType, resourceId });
    if (result.isLeft()) {
      return this.fail(res, result.value.getErrorValue());
    }
    return this.ok(res, result.value.getValue());
  }
}

export class UnshareItemUseCase
  implements
    UseCase<
      { groupId: string; shareId: string; requesterUserId: string },
      Promise<
        Either<
          | AppError.UnexpectedError
          | GroupErrors.GroupNotFoundError
          | GroupErrors.ShareNotFoundError
          | GroupErrors.NotGroupOwnerError,
          Result<void>
        >
      >
    >
{
  constructor(private repo: IGroupsRepository) {}

  async execute(request: {
    groupId: string;
    shareId: string;
    requesterUserId: string;
  }): Promise<
    Either<
      | AppError.UnexpectedError
      | GroupErrors.GroupNotFoundError
      | GroupErrors.ShareNotFoundError
      | GroupErrors.NotGroupOwnerError,
      Result<void>
    >
  > {
    try {
      const group = await this.repo.getGroupById(request.groupId);
      if (!group) {
        return left(new GroupErrors.GroupNotFoundError());
      }

      const share = await this.repo.getShareById(request.shareId);
      if (!share || share.groupId.value !== request.groupId) {
        return left(new GroupErrors.ShareNotFoundError());
      }

      if (
        share.ownerUserId.value !== request.requesterUserId &&
        group.ownerId.value !== request.requesterUserId
      ) {
        return left(new GroupErrors.NotGroupOwnerError());
      }

      await this.repo.deleteShare(request.shareId);

      const members = await this.repo.getGroupMembers(request.groupId);
      for (const m of members) {
        if (m.userId.value !== request.requesterUserId) {
          socketService.emitToUser(m.userId.value, 'sync:invalidate', {
            resource: 'groups',
            method: 'DELETE',
            keys: [['group-shares'], ['groups']],
            timestamp: Date.now(),
          });
        }
      }

      return right(Result.ok<void>());
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class UnshareItemController extends BaseController {
  constructor(private useCase: UnshareItemUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: requesterUserId } = req.decoded;
    const { groupId, shareId } = req.params as Record<string, string>;
    const result = await this.useCase.execute({ groupId, shareId, requesterUserId });

    if (result.isLeft()) {
      const error = result.value;
      if (
        error instanceof GroupErrors.GroupNotFoundError ||
        error instanceof GroupErrors.ShareNotFoundError
      ) {
        return this.notFound(res, error.getErrorValue().message);
      }
      if (error instanceof GroupErrors.NotGroupOwnerError) {
        return this.forbidden(res, error.getErrorValue().message);
      }
      return this.fail(res, error.getErrorValue());
    }
    return this.ok(res);
  }
}

const resourceResolver = new ResourceResolver(
  envelopeRepo,
  transactionRepo,
  fixedExpenseRepo,
  debtRepo,
  goalsRepo,
  processedIncomesRepo,
  creditCardRepo
);

const shareItemUseCase = new ShareItemUseCase(
  groupsRepo,
  userRepo,
  resourceResolver,
  createNotificationUseCase
);
const shareItemController = new ShareItemController(shareItemUseCase);

const getGroupSharesUseCase = new GetGroupSharesUseCase(groupsRepo, resourceResolver);
const getGroupSharesController = new GetGroupSharesController(getGroupSharesUseCase);

const getResourceSharesUseCase = new GetResourceSharesUseCase(groupsRepo);
const getResourceSharesController = new GetResourceSharesController(getResourceSharesUseCase);

const unshareItemUseCase = new UnshareItemUseCase(groupsRepo);
const unshareItemController = new UnshareItemController(unshareItemUseCase);

export {
  shareItemUseCase,
  shareItemController,
  getGroupSharesUseCase,
  getGroupSharesController,
  getResourceSharesUseCase,
  getResourceSharesController,
  unshareItemUseCase,
  unshareItemController,
};
