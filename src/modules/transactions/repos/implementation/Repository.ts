import { Op, Sequelize } from "sequelize";
import { Interface } from "../Interface";
import { TransactionsMap as Mapper } from "../../mappers";
import { PaymentMethod, TransactionEntryProps, Transactions, TransactionsStatus, parseDateOnly, isCardPaymentMethod } from "../../domain";
import dayjs from "dayjs"; // ou use Date diretamente se preferir não adicionar uma dependência
export class Repository implements Interface {

    private models: any;
    private model: any;
    private entryModel: any;

    constructor(models: any) {
        this.models = models;
        this.model = this.models.Transactions;
        this.entryModel = this.models.TransactionEntries;
    }

    private notReallocationCondition() {
        return {
            [Op.or]: [
                { [Op.ne]: 'envelope.transaction.payment_method.Reallocation' },
                { [Op.is]: null },
            ],
        };
    }

    private getEntryCreditCardInclude() {
        if (!this.models.CreditCards) return [];
        return [
            {
                model: this.models.CreditCards,
                as: 'CreditCard',
                attributes: ['name', 'due_day', 'closing_day'],
                required: false,
            },
        ];
    }

    private mapEntryPlain(plain: any): TransactionEntryProps {
        return {
            id: plain.id,
            transactionId: plain.transaction_id,
            amount: Number(plain.amount),
            date: parseDateOnly(plain.date),
            note: plain.note ?? undefined,
            status: plain.status,
            paymentMethod: plain.payment_method ?? undefined,
            creditCardId: plain.credit_card_id ?? undefined,
            creditCardName: plain.CreditCard?.name ?? undefined,
            creditCardDueDay: plain.CreditCard?.due_day ?? null,
            creditCardClosingDay: plain.CreditCard?.closing_day ?? null,
        };
    }

    private getEntriesInclude() {
        if (!this.entryModel) return [];
        return [
            {
                model: this.entryModel,
                as: 'Entries',
                separate: true,
                order: [['date', 'DESC'], ['created_at', 'DESC']],
                include: this.getEntryCreditCardInclude(),
            },
        ];
    }

    async updateStatus(id: string, status: TransactionsStatus): Promise<boolean> {
        const [updatedRows] = await this.model.update(
            { status },
            {
                where: {
                    id,
                },
            },
        );
        if (updatedRows > 0 && this.entryModel) {
            await this.entryModel.update(
                { status },
                {
                    where: {
                        transaction_id: id,
                    },
                },
            );
        }
        return updatedRows > 0;
    }


    async update(id: string, data: Transactions): Promise<boolean> {

        const rawData = await Mapper.toPersistence(data);
        const [updatedRows] = await this.model.update(
            {
                ...rawData,
                payment_method: rawData.payment_method === undefined ? null : rawData.payment_method,
                credit_card_id: rawData.credit_card_id === undefined ? null : rawData.credit_card_id,
            },
            {
                where: {
                    id,
                },
            },
        );
        if (updatedRows === 0) {
            return false;
        }
        return true;
    }



    async getAll(id: string, page?: number, pageSize?: number, orderBy?: string, order?: string): Promise<Transactions[]> {

        const limit = pageSize || undefined;
        const offset = page ? (page) * (pageSize || 10) : 0;
        const allowedColumns = ["description", "amount", "date", "payment_method", "type", "status", "created_at"];
        const allowedOrders = ["asc", "desc"];

        const safeOrderBy = allowedColumns.includes(orderBy || "") ? orderBy : "created_at";
        const safeOrder = allowedOrders.includes(order || "") ? order : "desc";

        const data = await this.model.findAll({
            limit: limit,
            offset: offset,
            order: [[safeOrderBy, safeOrder]],
            include: [
                {
                    model: this.models.Envelopes,
                    as: 'Envelope',
                    where: {
                        user_id: id,
                    },
                    required: true,
                },
                ...this.getEntriesInclude(),
            ],
        });
        return data.map((e: any) => Mapper.toDomain(e.get ? e.get({ plain: true }) : e));
    }

    async countAll(id: string): Promise<number> {
        return await this.model.count({
            include: [
                {
                    model: this.models.Envelopes,
                    as: 'Envelope',
                    where: {
                        user_id: id,
                    },
                    required: true,
                },
            ],
        });
    }

    async getAllByEnvelope(
        id: string,
        envelope: string,
        year: number,
        month: number,
        page?: number,
        pageSize?: number,
        orderBy?: string,
        order?: string,
        type?: string
    ): Promise<Transactions[]> {
        const limit = pageSize || undefined;
        const offset = page ? (page) * (pageSize || 10) : 0;
        const allowedColumns = ["description", "amount", "date", "payment_method", "type", "status", "created_at"];
        const allowedOrders = ["asc", "desc"];

        const safeOrderBy = allowedColumns.includes(orderBy || "") ? orderBy : "created_at";
        const safeOrder = allowedOrders.includes(order || "") ? order : "desc";

        // Build where clause for transactions
        // Show Debit transactions (all) + Credit transactions without processedIncomesId (manual)
        // Excludes salary credit transactions (Credit with processedIncomesId)
        // Excludes reallocation transactions
        const whereClause: any = {
            reference_year: year,
            reference_month: month,
            payment_method: this.notReallocationCondition(),
            [Op.or]: [
                { type: 'Debit' },
                { processed_incomes_id: null },
            ],
        };

        // Add type filter if provided
        if (type && (type === "Debit" || type === "Credit")) {
            whereClause.type = type;
        }

        const data = await this.model.findAll({
            limit,
            offset,
            order: [[safeOrderBy, safeOrder]],
            where: whereClause,
            include: [
                {
                    model: this.models.Envelopes,
                    as: 'Envelope',
                    where: {
                        id: envelope,
                        user_id: id,
                    },
                    required: true,
                },
                {
                    model: this.models.CreditCards,
                    as: 'CreditCard',
                    attributes: ['name', 'due_day', 'closing_day'],
                    required: false,
                },
                ...this.getEntriesInclude(),
            ],
        });

        return data.map((e: any) => {
            const raw = e.get({ plain: true });
            return Mapper.toDomain({
                ...raw,
                credit_card_name: raw.CreditCard?.name ?? null,
                credit_card_due_day: raw.CreditCard?.due_day ?? null,
                credit_card_closing_day: raw.CreditCard?.closing_day ?? null,
            });
        });
    }

    async countAllByEnvelope(
        id: string,
        envelope: string,
        year: number,
        month: number,
        type?: string
    ): Promise<number> {
        const whereClause: any = {
            reference_year: year,
            reference_month: month,
            payment_method: this.notReallocationCondition(),
            [Op.or]: [
                { type: 'Debit' },
                { processed_incomes_id: null },
            ],
        };

        if (type && (type === "Debit" || type === "Credit")) {
            whereClause.type = type;
        }

        return await this.model.count({
            where: whereClause,
            include: [
                {
                    model: this.models.Envelopes,
                    as: 'Envelope',
                    where: {
                        id: envelope,
                        user_id: id,
                    },
                    required: true,
                },
            ],
        });
    }

    private buildCardWhereClause(cardId: string, year: number, month: number, type?: string): any {
        const safeCardId = this.models.sequelize.escape(cardId);
        const creditCardMethod = "envelope.transaction.payment_method.CreditCard";
        const safeCreditCardMethod = this.models.sequelize.escape(creditCardMethod);
        const whereClause: any = {
            reference_year: year,
            reference_month: month,
            payment_method: this.notReallocationCondition(),
            [Op.and]: [
                {
                    [Op.or]: [
                        { type: 'Debit' },
                        { processed_incomes_id: null },
                    ],
                },
                {
                    [Op.or]: [
                        {
                            credit_card_id: cardId,
                            payment_method: creditCardMethod,
                        },
                        Sequelize.literal(`EXISTS (SELECT 1 FROM transaction_entries te WHERE te.transaction_id = "Transactions"."id" AND (te.credit_card_id = ${safeCardId} OR (te.credit_card_id IS NULL AND te.payment_method IS NULL AND "Transactions"."credit_card_id" = ${safeCardId})) AND (te.payment_method = ${safeCreditCardMethod} OR (te.payment_method IS NULL AND "Transactions"."payment_method" = ${safeCreditCardMethod})))`),
                    ],
                },
            ],
        };

        if (type && (type === "Debit" || type === "Credit")) {
            whereClause.type = type;
        }

        return whereClause;
    }

    async getAllByCard(
        userId: string,
        cardId: string,
        year: number,
        month: number,
        page?: number,
        pageSize?: number,
        orderBy?: string,
        order?: string,
        type?: string
    ): Promise<Transactions[]> {
        const limit = pageSize || undefined;
        const offset = page ? page * (pageSize || 10) : 0;
        const allowedColumns = ["description", "amount", "date", "payment_method", "type", "status", "created_at"];
        const allowedOrders = ["asc", "desc"];

        const safeOrderBy = allowedColumns.includes(orderBy || "") ? orderBy : "date";
        const safeOrder = allowedOrders.includes(order || "") ? order : "desc";

        const whereClause = this.buildCardWhereClause(cardId, year, month, type);

        const data = await this.model.findAll({
            limit,
            offset,
            order: [[safeOrderBy, safeOrder]],
            where: whereClause,
            include: [
                {
                    model: this.models.Envelopes,
                    as: 'Envelope',
                    where: { user_id: userId },
                    required: true,
                },
                {
                    model: this.models.CreditCards,
                    as: 'CreditCard',
                    attributes: ['name', 'due_day', 'closing_day'],
                    required: false,
                },
                ...this.getEntriesInclude(),
            ],
        });

        return data.map((e: any) => {
            const raw = e.get({ plain: true });
            return Mapper.toDomain({
                ...raw,
                credit_card_name: raw.CreditCard?.name ?? null,
                credit_card_due_day: raw.CreditCard?.due_day ?? null,
                credit_card_closing_day: raw.CreditCard?.closing_day ?? null,
            });
        });
    }

    async countAllByCard(
        userId: string,
        cardId: string,
        year: number,
        month: number,
        type?: string
    ): Promise<number> {
        const whereClause = this.buildCardWhereClause(cardId, year, month, type);

        return await this.model.count({
            where: whereClause,
            include: [
                {
                    model: this.models.Envelopes,
                    as: 'Envelope',
                    where: { user_id: userId },
                    required: true,
                },
            ],
        });
    }

    async getCardsMonthlySummary(
        userId: string,
        year: number,
        month: number
    ): Promise<Record<string, { total: number; count: number }>> {
        const txs = await this.model.findAll({
            where: {
                reference_year: year,
                reference_month: month,
                payment_method: this.notReallocationCondition(),
                [Op.or]: [
                    { type: 'Debit' },
                    { processed_incomes_id: null },
                ],
            },
            include: [
                {
                    model: this.models.Envelopes,
                    as: 'Envelope',
                    attributes: ['id'],
                    where: { user_id: userId },
                    required: true,
                },
                ...this.getEntriesInclude(),
            ],
        });

        const summary: Record<string, { total: number; count: number }> = {};
        const creditCardMethod = "envelope.transaction.payment_method.CreditCard";

        for (const row of txs) {
            const raw = row.get({ plain: true });
            const sign = raw.type === 'Credit' ? -1 : 1;
            const entries: any[] = Array.isArray(raw.Entries) ? raw.Entries : [];

            if (entries.length > 0) {
                const seenCardsForTx = new Set<string>();
                for (const entry of entries) {
                    const entryMethod = entry.payment_method ?? raw.payment_method;
                    const cId =
                        entry.credit_card_id ??
                        (!entry.payment_method ? raw.credit_card_id : null);
                    if (!cId || entryMethod !== creditCardMethod) continue;
                    if (!summary[cId]) summary[cId] = { total: 0, count: 0 };
                    summary[cId].total += sign * Number(entry.amount ?? 0);
                    if (!seenCardsForTx.has(cId)) {
                        summary[cId].count += 1;
                        seenCardsForTx.add(cId);
                    }
                }
            } else if (raw.credit_card_id && raw.payment_method === creditCardMethod) {
                const cId = raw.credit_card_id;
                if (!summary[cId]) summary[cId] = { total: 0, count: 0 };
                summary[cId].total += sign * Number(raw.amount ?? 0);
                summary[cId].count += 1;
            }
        }

        for (const cId of Object.keys(summary)) {
            summary[cId].total = Math.round(summary[cId].total * 100) / 100;
        }

        return summary;
    }
    async getAllByProcessedIncomesId(
        processedIncomesId: string,
    ): Promise<Transactions[]> {

        const data = await this.model.findAll({
            where: {
                processed_incomes_id: processedIncomesId,
            }
        });

        return data.map((e: any) => Mapper.toDomain(e));
    }

    async deleteOrphanedByUserAndMonth(userId: string, year: number, month: number): Promise<void> {
        const envelopes = await this.models.Envelopes.findAll({
            attributes: ['id'],
            where: { user_id: userId },
        });
        const envelopeIds = envelopes.map((e: any) => e.id);

        if (envelopeIds.length === 0) return;

        // Delete transactions with stale processed_incomes_id references (the referenced record no longer exists)
        const validProcessedIncomes = await this.models.ProcessedIncome.findAll({
            attributes: ['id'],
            where: { user_id: userId },
        });
        const validIds = validProcessedIncomes.map((e: any) => e.id);

        await this.model.destroy({
            where: {
                processed_incomes_id: validIds.length > 0
                    ? { [Op.not]: null, [Op.notIn]: validIds }
                    : { [Op.not]: null },
                envelope_id: { [Op.in]: envelopeIds },
                reference_year: year,
                reference_month: month,
            },
        });
    }

    async deleteNonDebtByUserAndMonth(userId: string, year: number, month: number): Promise<void> {
        const envelopes = await this.models.Envelopes.findAll({
            attributes: ['id'],
            where: { user_id: userId },
        });
        const envelopeIds = envelopes.map((e: any) => e.id);

        if (envelopeIds.length === 0) return;

        await this.model.destroy({
            where: {
                envelope_id: { [Op.in]: envelopeIds },
                reference_year: year,
                reference_month: month,
                debt_id: { [Op.is]: null },
            },
        });
    }

    async getAllByDebtId(debtId: string): Promise<Transactions[]> {
        const data = await this.model.findAll({
            where: {
                debt_id: debtId,
            }
        });

        return data.map((e: any) => Mapper.toDomain(e));
    }


    async getById(id: string, userId: string): Promise<Transactions | null> {
        const include: any[] = [];
        if (userId) {
            include.push({
                model: this.models.Envelopes,
                as: 'Envelope',
                where: {
                    user_id: userId,
                },
                required: true,
            });
        }
        include.push(...this.getEntriesInclude());
        const queryOptions: any = {
            where: {
                id,
            },
            include,
        };
        const data = await this.model.findOne(queryOptions);
        if (!data) return null;
        return Mapper.toDomain(data.get ? data.get({ plain: true }) : data);
    }


    async getIncomesMonthOverview(year: number, month: number, userId: string): Promise<number> {
        return await this.model.sum('amount', {
            include: [
                {
                    model: this.models.Envelopes,
                    attributes: [],
                    as: "Envelope",
                    where: {
                        user_id: userId,
                    }
                }
            ],
            where: {
                type: "Credit",
                status: "transaction.status.completed",
                payment_method: this.notReallocationCondition(),
                reference_year: year,
                reference_month: month,
            },
        });
    }


    async getGoalsMonthOverview(year: number, month: number, userId: string): Promise<number> {
        const goalsInclude = [
            {
                model: this.models.Envelopes,
                attributes: [],
                as: "Envelope",
                where: { user_id: userId, name: "goals" }
            }
        ];

        const creditSum = await this.model.sum('amount', {
            include: goalsInclude,
            where: {
                type: "Credit",
                status: "transaction.status.completed",
                payment_method: this.notReallocationCondition(),
                reference_year: year,
                reference_month: month,
            },
        });

        const debitReallocSum = await this.model.sum('amount', {
            include: goalsInclude,
            where: {
                type: "Debit",
                status: "transaction.status.completed",
                payment_method: 'envelope.transaction.payment_method.Reallocation',
                reference_year: year,
                reference_month: month,
            },
        });

        return (creditSum || 0) - (debitReallocSum || 0);
    }
    async getGoalsCumulativeAmount(year: number, month: number, userId: string): Promise<number> {
        const goalsInclude = [
            {
                model: this.models.Envelopes,
                attributes: [],
                as: "Envelope",
                where: { user_id: userId, name: "goals" }
            }
        ];
        const cumulativeWhere = {
            [Op.or]: [
                { reference_year: { [Op.lt]: year } },
                { reference_year: year, reference_month: { [Op.lte]: month } },
            ],
        };

        const creditSum = await this.model.sum('amount', {
            include: goalsInclude,
            where: {
                type: "Credit",
                status: "transaction.status.completed",
                payment_method: this.notReallocationCondition(),
                ...cumulativeWhere,
            },
        });

        const debitReallocSum = await this.model.sum('amount', {
            include: goalsInclude,
            where: {
                type: "Debit",
                status: "transaction.status.completed",
                payment_method: 'envelope.transaction.payment_method.Reallocation',
                ...cumulativeWhere,
            },
        });

        return (creditSum || 0) - (debitReallocSum || 0);
    }

    async getExpensesMonthOverview(year: number, month: number, userId: string): Promise<number> {
        const { literal } = this.model.sequelize;
        const completedAmountExpr = `COALESCE((SELECT SUM(te.amount) FROM transaction_entries te WHERE te.transaction_id = "Transactions"."id" AND te.status = 'transaction.status.completed'), CASE WHEN "Transactions"."status" = 'transaction.status.completed' THEN "Transactions"."amount" ELSE 0 END)`;
        const result = await this.model.findOne({
            attributes: [[literal(`COALESCE(SUM(${completedAmountExpr}), 0)`), 'total']],
            include: [
                {
                    model: this.models.Envelopes,
                    attributes: [],
                    as: "Envelope",
                    where: {
                        user_id: userId,
                        name: { [Op.ne]: "goals" },
                    }
                }
            ],
            where: {
                type: "Debit",
                payment_method: this.notReallocationCondition(),
                reference_year: year,
                reference_month: month,
            },
            raw: true,
        });
        return parseFloat(result?.total ?? '0');
    }
    async getIncomesByYear(year: number, userId: string): Promise<number[]> {
        const { fn, col } = this.model.sequelize;

        const data = await this.model.findAll({
            attributes: [
                [col("reference_month"), "month"],
                [fn("SUM", col("amount")), "amount"]
            ],
            include: [
                {
                    model: this.models.Envelopes,
                    attributes: [],
                    as: "Envelope",
                    where: {
                        user_id: userId,
                    }
                }
            ],
            where: {
                type: "Credit",
                status: "transaction.status.completed",
                payment_method: this.notReallocationCondition(),
                reference_year: year
            },
            group: [col("reference_month")],
            raw: true,
            order: [[col("reference_month"), "ASC"]]
        });
        return Mapper.toAnalyticsEnvelopesByYear(data);
    }


    async getGoalsByYear(year: number, userId: string): Promise<number[]> {
        const { col, literal } = this.model.sequelize;

        const data = await this.model.findAll({
            attributes: [
                [col("reference_month"), "month"],
                [literal(`SUM(CASE WHEN "Transactions"."type" = 'Credit' AND "Transactions"."payment_method" IS DISTINCT FROM 'envelope.transaction.payment_method.Reallocation' THEN "Transactions"."amount" WHEN "Transactions"."type" = 'Debit' AND "Transactions"."payment_method" = 'envelope.transaction.payment_method.Reallocation' THEN -"Transactions"."amount" ELSE 0 END)`), "amount"]
            ],
            include: [
                {
                    model: this.models.Envelopes,
                    attributes: [],
                    as: "Envelope",
                    where: {
                        user_id: userId,
                        name: "goals"
                    }
                }
            ],
            where: {
                status: "transaction.status.completed",
                reference_year: year
            },
            group: [col("reference_month")],
            raw: true,
            order: [[col("reference_month"), "ASC"]]
        });

        return Mapper.toAnalyticsEnvelopesByYear(data);
    }
    async getExpensesByYear(year: number, userId: string): Promise<number[]> {
        const { col, literal } = this.model.sequelize;
        const completedAmountExpr = `COALESCE((SELECT SUM(te.amount) FROM transaction_entries te WHERE te.transaction_id = "Transactions"."id" AND te.status = 'transaction.status.completed'), CASE WHEN "Transactions"."status" = 'transaction.status.completed' THEN "Transactions"."amount" ELSE 0 END)`;

        const data = await this.model.findAll({
            attributes: [
                [col("reference_month"), "month"],
                [literal(`SUM(${completedAmountExpr})`), "amount"]
            ],
            include: [
                {
                    model: this.models.Envelopes,
                    attributes: [],
                    as: "Envelope",
                    where: {
                        user_id: userId,
                        name: { [Op.ne]: "goals" },
                    }
                }
            ],
            where: {
                type: "Debit",
                payment_method: this.notReallocationCondition(),
                reference_year: year
            },
            group: [col("reference_month")],
            raw: true,
            order: [[col("reference_month"), "ASC"]]
        });
        return Mapper.toAnalyticsEnvelopesByYear(data);
    }



    async getUpcomingPendingTransaction(id: string, page?: number, pageSize?: number, orderBy?: string, order?: string, year?: number, month?: number): Promise<Transactions[]> {

        const limit = pageSize || undefined;
        const offset = page ? (page) * (pageSize || 10) : 0;
        const allowedColumns = ["description", "amount", "date", "payment_method", "type", "status", "created_at"];
        const allowedOrders = ["asc", "desc"];

        const safeOrderBy = allowedColumns.includes(orderBy || "") ? orderBy : "date";
        const safeOrder = allowedOrders.includes(order || "") ? order : "asc";

        const today = dayjs().startOf("day").toDate();
        const in7Days = dayjs().add(15, "day").endOf("day").toDate();

        const dateFilter = (year && month)
            ? { reference_year: year, reference_month: month }
            : { [Op.or]: [{ date: { [Op.lte]: today } }, { date: { [Op.between]: [today, in7Days] } }] };

        const data = await this.model.findAll({
            where: {
                status: {
                    [Op.in]: ["transaction.status.pending", "transaction.status.overdue"],
                },
                ...dateFilter,
            },
            limit: limit,
            offset: offset,
            order: [[safeOrderBy, safeOrder]],
            include: [
                {
                    model: this.models.Envelopes,
                    as: 'Envelope',
                    where: {
                        user_id: id,
                    },
                    required: true,
                },
                {
                    model: this.models.CreditCards,
                    as: 'CreditCard',
                    attributes: ['name', 'due_day', 'closing_day'],
                    required: false,
                },
            ],
        });
        return data.map((e: any) => {
            const raw = e.get({ plain: true });
            return Mapper.toDomain({
                ...raw,
                credit_card_name: raw.CreditCard?.name ?? null,
                credit_card_due_day: raw.CreditCard?.due_day ?? null,
                credit_card_closing_day: raw.CreditCard?.closing_day ?? null,
            });
        });
    }

    async countUpcomingPendingTransaction(id: string, year?: number, month?: number): Promise<number> {
        const today = dayjs().startOf("day").toDate();
        const in7Days = dayjs().add(15, "day").endOf("day").toDate();

        const dateFilter = (year && month)
            ? { reference_year: year, reference_month: month }
            : { [Op.or]: [{ date: { [Op.lte]: today } }, { date: { [Op.between]: [today, in7Days] } }] };

        return await this.model.count({
            where: {
                status: {
                    [Op.in]: ["transaction.status.pending", "transaction.status.overdue"],
                },
                ...dateFilter,
            },
            include: [
                {
                    model: this.models.Envelopes,
                    as: 'Envelope',
                    where: {
                        user_id: id,
                    },
                    required: true,
                },
            ],
        });
    }

    async existsByDescriptionAndMonth(userId: string, description: string, year: number, month: number): Promise<boolean> {
        const count = await this.model.count({
            where: {
                description,
                type: "Debit",
                processed_incomes_id: { [Op.is]: null },
                reference_year: year,
                reference_month: month,
            },
            include: [
                {
                    model: this.models.Envelopes,
                    as: 'Envelope',
                    where: { user_id: userId },
                    required: true,
                },
            ],
        });

        return count > 0;
    }

    async existsByEnvelopeDescriptionAndMonth(
        envelopeId: string,
        description: string,
        year: number,
        month: number
    ): Promise<boolean> {
        const count = await this.model.count({
            where: {
                envelope_id: envelopeId,
                description,
                type: "Debit",
                reference_year: year,
                reference_month: month,
            },
        });

        return count > 0;
    }

    async detachProcessedIncomes(processedIncomesId: string): Promise<void> {
        await this.model.update(
            {
                processed_incomes_id: null,
            },
            {
                where: { processed_incomes_id: processedIncomesId },
            },
        );
    }

    async getTotalPendingDebitsByEnvelope(envelopeId: string, year: number, month: number): Promise<number> {
        const result = await this.model.findOne({
            attributes: [
                [Sequelize.fn('COALESCE', Sequelize.fn('SUM', Sequelize.col('amount')), 0), 'total'],
            ],
            where: {
                envelope_id: envelopeId,
                type: 'Debit',
                status: 'transaction.status.pending',
                reference_year: year,
                reference_month: month,
            },
            raw: true,
        });
        return parseFloat(result?.total ?? '0');
    }

    async resetToUnprocessed(processedIncomesId: string): Promise<void> {
        await this.model.update(
            {
                status: 'transaction.status.pending',
                processed_incomes_id: null,
            },
            {
                where: { processed_incomes_id: processedIncomesId },
            },
        );
    }

    async getDebtTransactionsByMonth(userId: string, year: number, month: number): Promise<Transactions[]> {
        const envelopes = await this.models.Envelopes.findAll({
            attributes: ['id'],
            where: { user_id: userId },
        });
        const envelopeIds = envelopes.map((e: any) => e.id);

        if (envelopeIds.length === 0) return [];

        const data = await this.model.findAll({
            where: {
                debt_id: { [Op.not]: null },
                processed_incomes_id: { [Op.is]: null },
                envelope_id: { [Op.in]: envelopeIds },
                reference_year: year,
                reference_month: month,
            },
        });

        return data.map((e: any) => Mapper.toDomain(e));
    }

    async getMonthlyProcessedCreditsByEnvelope(envelopeId: string, year: number, month: number): Promise<number> {
        const total = await this.model.sum('amount', {
            where: {
                envelope_id: envelopeId,
                type: 'Credit',
                processed_incomes_id: { [Op.not]: null },
                reference_year: year,
                reference_month: month,
            },
        });
        return Number(total) || 0;
    }

    async getOrphanedTransactionsByMonth(userId: string, year: number, month: number): Promise<Transactions[]> {
        const envelopes = await this.models.Envelopes.findAll({
            attributes: ['id'],
            where: { user_id: userId },
        });
        const envelopeIds = envelopes.map((e: any) => e.id);

        if (envelopeIds.length === 0) return [];

        const validProcessedIncomes = await this.models.ProcessedIncome.findAll({
            attributes: ['id'],
            where: { user_id: userId },
        });
        const validIds = validProcessedIncomes.map((e: any) => e.id);

        const data = await this.model.findAll({
            where: {
                processed_incomes_id: validIds.length > 0
                    ? { [Op.not]: null, [Op.notIn]: validIds }
                    : { [Op.not]: null },
                envelope_id: { [Op.in]: envelopeIds },
                reference_year: year,
                reference_month: month,
            },
        });

        return data.map((e: any) => Mapper.toDomain(e));
    }

    async resetDebtsByMonth(userId: string, year: number, month: number): Promise<void> {
        const envelopes = await this.models.Envelopes.findAll({
            attributes: ['id'],
            where: { user_id: userId },
        });
        const envelopeIds = envelopes.map((e: any) => e.id);

        if (envelopeIds.length === 0) return;

        await this.model.update(
            { status: 'transaction.status.pending' },
            {
                where: {
                    debt_id: { [Op.not]: null },
                    processed_incomes_id: { [Op.is]: null },
                    envelope_id: { [Op.in]: envelopeIds },
                    reference_year: year,
                    reference_month: month,
                },
            },
        );
    }

    async create(transaction: Transactions): Promise<void> {

        const rawData = await Mapper.toPersistence(transaction);
        await this.model.create(rawData);

        if (this.entryModel && transaction.entries && transaction.entries.length > 0) {
            await this.entryModel.bulkCreate(
                transaction.entries.map((entry) => ({
                    ...(entry.id ? { id: entry.id } : {}),
                    transaction_id: transaction.id.toString(),
                    amount: Number(entry.amount),
                    date: entry.date,
                    note: entry.note ?? null,
                    status: entry.status ?? transaction.status,
                    payment_method: entry.paymentMethod ?? transaction.paymentMethod ?? null,
                    credit_card_id: isCardPaymentMethod(entry.paymentMethod ?? transaction.paymentMethod)
                        ? (entry.creditCardId ?? transaction.creditCardId?.value ?? null)
                        : null,
                }))
            );
        }
    }

    async delete(id: string): Promise<boolean> {
        const deletedCount = await this.model.destroy({
            where: { id },
        });

        return deletedCount > 0;
    }

    async createEntry(
        transactionId: string,
        entry: Omit<TransactionEntryProps, 'id' | 'transactionId'> & { id?: string }
    ): Promise<TransactionEntryProps> {
        const created = await this.entryModel.create({
            ...(entry.id ? { id: entry.id } : {}),
            transaction_id: transactionId,
            amount: Number(entry.amount),
            date: entry.date,
            note: entry.note ?? null,
            status: entry.status ?? 'transaction.status.pending',
            payment_method: entry.paymentMethod ?? null,
            credit_card_id: isCardPaymentMethod(entry.paymentMethod)
                ? (entry.creditCardId ?? null)
                : null,
        });
        const plain = created.get ? created.get({ plain: true }) : created;
        return this.mapEntryPlain(plain);
    }

    async updateEntry(
        entryId: string,
        entry: Partial<Omit<TransactionEntryProps, 'id' | 'transactionId'>>
    ): Promise<boolean> {
        const payload: any = {};
        if (entry.amount !== undefined) payload.amount = Number(entry.amount);
        if (entry.date !== undefined) payload.date = entry.date;
        if (entry.note !== undefined) payload.note = entry.note ?? null;
        if (entry.status !== undefined) payload.status = entry.status;
        if (entry.paymentMethod !== undefined) {
            payload.payment_method = entry.paymentMethod ?? null;
            if (!isCardPaymentMethod(entry.paymentMethod)) {
                payload.credit_card_id = null;
            }
        }
        if (entry.creditCardId !== undefined) {
            payload.credit_card_id = entry.creditCardId ?? null;
        }

        const [updatedRows] = await this.entryModel.update(payload, {
            where: { id: entryId },
        });
        return updatedRows > 0;
    }

    async updateEntryStatus(entryId: string, status: TransactionsStatus): Promise<boolean> {
        const [updatedRows] = await this.entryModel.update(
            { status },
            { where: { id: entryId } }
        );
        return updatedRows > 0;
    }

    async deleteEntry(entryId: string): Promise<boolean> {
        const deletedCount = await this.entryModel.destroy({
            where: { id: entryId },
        });
        return deletedCount > 0;
    }

    async getEntryById(entryId: string): Promise<TransactionEntryProps | null> {
        const found = await this.entryModel.findOne({
            where: { id: entryId },
            include: this.getEntryCreditCardInclude(),
        });
        if (!found) return null;
        const plain = found.get ? found.get({ plain: true }) : found;
        return this.mapEntryPlain(plain);
    }

    async getEntriesByTransactionId(transactionId: string): Promise<TransactionEntryProps[]> {
        if (!this.entryModel) return [];
        const rows = await this.entryModel.findAll({
            where: { transaction_id: transactionId },
            order: [['date', 'DESC'], ['created_at', 'DESC']],
            include: this.getEntryCreditCardInclude(),
        });
        return rows.map((r: any) => {
            const plain = r.get ? r.get({ plain: true }) : r;
            return this.mapEntryPlain(plain);
        });
    }

    async replaceEntries(
        transactionId: string,
        entries: Omit<TransactionEntryProps, 'transactionId'>[]
    ): Promise<TransactionEntryProps[]> {
        if (!this.entryModel) return [];
        await this.entryModel.destroy({
            where: { transaction_id: transactionId },
        });
        if (entries.length === 0) return [];
        const created = await this.entryModel.bulkCreate(
            entries.map((entry) => ({
                ...(entry.id ? { id: entry.id } : {}),
                transaction_id: transactionId,
                amount: Number(entry.amount),
                date: entry.date,
                note: entry.note ?? null,
                status: entry.status ?? 'transaction.status.pending',
                payment_method: entry.paymentMethod ?? null,
                credit_card_id: isCardPaymentMethod(entry.paymentMethod)
                    ? (entry.creditCardId ?? null)
                    : null,
            }))
        );
        return created.map((r: any) => {
            const plain = r.get ? r.get({ plain: true }) : r;
            return this.mapEntryPlain(plain);
        });
    }

    async syncTransactionAggregates(
        transactionId: string,
        amount: number,
        date: Date,
        status: TransactionsStatus,
        paymentMethod?: PaymentMethod | null,
        creditCardId?: string | null
    ): Promise<void> {
        const payload: any = {
            amount: Number(amount),
            date,
            status,
        };
        if (paymentMethod !== undefined) {
            payload.payment_method = paymentMethod;
        }
        if (creditCardId !== undefined) {
            payload.credit_card_id = creditCardId;
        }
        await this.model.update(payload, {
            where: { id: transactionId },
        });
    }

}