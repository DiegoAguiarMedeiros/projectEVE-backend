import { SyncConflictDTO, SyncEntityType } from '../dtos';

function formatDateOnly(val: any): string | null {
  if (!val) return null;
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return null;
    return val.toISOString().slice(0, 10);
  }
  const s = String(val);
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : s;
}

export async function loadRemoteSnapshot(
  models: any,
  userId: string,
  entityType: SyncEntityType,
  entityId: string
): Promise<{ snapshot: Record<string, any> | null; version: number | null }> {
  try {
    switch (entityType) {
      case 'transactions': {
        const row = await models.Transactions.findOne({
          where: { id: entityId },
          include: [
            {
              model: models.Envelopes,
              as: 'Envelope',
              where: { user_id: userId },
              attributes: ['id', 'user_id'],
              required: true,
            },
          ],
        });
        if (!row) return { snapshot: null, version: null };
        const p = row.get ? row.get({ plain: true }) : row;
        const version = Number(p.version ?? 1);
        return {
          version,
          snapshot: {
            id: p.id,
            envelopeId: p.envelope_id,
            creditCardId: p.credit_card_id ?? null,
            processedIncomesId: p.processed_incomes_id ?? null,
            debtId: p.debt_id ?? null,
            description: p.description,
            amount: Number(p.amount),
            date: formatDateOnly(p.date),
            referenceYear: p.reference_year != null ? Number(p.reference_year) : null,
            referenceMonth: p.reference_month != null ? Number(p.reference_month) : null,
            type: p.type,
            status: p.status,
            paymentMethod: p.payment_method ?? null,
            isTranslatable: Boolean(p.is_translatable),
            version,
          },
        };
      }

      case 'transaction-entries': {
        const row = await models.TransactionEntries.findOne({
          where: { id: entityId },
          include: [
            {
              model: models.Transactions,
              as: 'Transaction',
              required: true,
              include: [
                {
                  model: models.Envelopes,
                  as: 'Envelope',
                  where: { user_id: userId },
                  attributes: ['id', 'user_id'],
                  required: true,
                },
              ],
            },
          ],
        });
        if (!row) return { snapshot: null, version: null };
        const p = row.get ? row.get({ plain: true }) : row;
        const version = Number(p.version ?? 1);
        return {
          version,
          snapshot: {
            id: p.id,
            transactionId: p.transaction_id,
            amount: Number(p.amount),
            date: formatDateOnly(p.date),
            note: p.note ?? null,
            status: p.status,
            paymentMethod: p.payment_method ?? null,
            creditCardId: p.credit_card_id ?? null,
            version,
          },
        };
      }

      case 'credit-cards': {
        const row = await models.CreditCards.findOne({
          where: { id: entityId, user_id: userId },
        });
        if (!row) return { snapshot: null, version: null };
        const p = row.get ? row.get({ plain: true }) : row;
        const version = Number(p.version ?? 1);
        return {
          version,
          snapshot: {
            id: p.id,
            name: p.name,
            flag: p.flag,
            type: p.type,
            closingDay: p.closing_day != null ? Number(p.closing_day) : null,
            dueDay: p.due_day != null ? Number(p.due_day) : null,
            color: p.color ?? null,
            version,
          },
        };
      }

      case 'envelopes': {
        const row = await models.Envelopes.findOne({
          where: { id: entityId, user_id: userId },
        });
        if (!row) return { snapshot: null, version: null };
        const p = row.get ? row.get({ plain: true }) : row;
        const version = Number(p.version ?? 1);
        return {
          version,
          snapshot: {
            id: p.id,
            name: p.name,
            color: p.color,
            order: p.order != null ? Number(p.order) : 99,
            percentage: p.percentage != null ? Number(p.percentage) : 0,
            allocationType: p.allocation_type ?? 'percentage',
            fixedAmount: p.fixed_amount != null ? Number(p.fixed_amount) : null,
            version,
          },
        };
      }

      case 'debts': {
        const row = await models.Debts.findOne({ where: { id: entityId } });
        if (!row) return { snapshot: null, version: null };
        const p = row.get ? row.get({ plain: true }) : row;
        const env = await models.Envelopes.findOne({
          where: { id: p.envelope_id, user_id: userId },
          attributes: ['id'],
        });
        if (!env) return { snapshot: null, version: null };
        const version = Number(p.version ?? 1);
        return {
          version,
          snapshot: {
            id: p.id,
            envelopeId: p.envelope_id,
            description: p.description,
            amount: Number(p.amount),
            installmentsTotal: p.installments_total != null ? Number(p.installments_total) : 0,
            installmentsPaid: p.installments_paid != null ? Number(p.installments_paid) : 0,
            paymentDay: p.payment_day != null ? Number(p.payment_day) : null,
            status: p.status,
            debtType: p.debt_type,
            creditCardId: p.credit_card_id ?? null,
            startDate: formatDateOnly(p.start_date),
            version,
          },
        };
      }

      case 'fixed-expenses': {
        const row = await models.FixedExpenses.findOne({ where: { id: entityId } });
        if (!row) return { snapshot: null, version: null };
        const p = row.get ? row.get({ plain: true }) : row;
        const env = await models.Envelopes.findOne({
          where: { id: p.envelope_id, user_id: userId },
          attributes: ['id'],
        });
        if (!env) return { snapshot: null, version: null };
        const version = Number(p.version ?? 1);
        return {
          version,
          snapshot: {
            id: p.id,
            envelopeId: p.envelope_id,
            description: p.description,
            amount: Number(p.amount),
            paymentDay: p.payment_day != null ? Number(p.payment_day) : null,
            paymentMethod: p.payment_method,
            creditCardId: p.credit_card_id ?? null,
            version,
          },
        };
      }

      case 'goals': {
        const row = await models.Goals.findOne({ where: { id: entityId } });
        if (!row) return { snapshot: null, version: null };
        const p = row.get ? row.get({ plain: true }) : row;
        const env = await models.Envelopes.findOne({
          where: { id: p.envelope_id, user_id: userId },
          attributes: ['id'],
        });
        if (!env) return { snapshot: null, version: null };
        const version = Number(p.version ?? 1);
        return {
          version,
          snapshot: {
            id: p.id,
            envelopeId: p.envelope_id,
            description: p.description,
            amount: Number(p.amount),
            amountTotal: Number(p.amount_total),
            percentage: p.percentage != null ? Number(p.percentage) : 0,
            deadline: Number(p.deadline),
            monthYear: Boolean(p.month_year),
            version,
          },
        };
      }

      case 'incomes': {
        const row = await models.Incomes.findOne({
          where: { id: entityId, user_id: userId },
        });
        if (!row) return { snapshot: null, version: null };
        const p = row.get ? row.get({ plain: true }) : row;
        const version = Number(p.version ?? 1);
        return {
          version,
          snapshot: {
            id: p.id,
            description: p.description,
            amount: Number(p.amount),
            paymentDay: p.payment_day != null ? Number(p.payment_day) : null,
            version,
          },
        };
      }

      case 'processed-incomes': {
        const row = await models.ProcessedIncome.findOne({
          where: { id: entityId, user_id: userId },
        });
        if (!row) return { snapshot: null, version: null };
        const p = row.get ? row.get({ plain: true }) : row;
        const version = Number(p.version ?? 1);
        return {
          version,
          snapshot: {
            id: p.id,
            description: p.description,
            day: Number(p.day),
            month: Number(p.month),
            year: Number(p.year),
            totalIncomeProcessed: Number(p.total_income_processed),
            isSplitted: Boolean(p.is_splitted),
            envelopeId: p.envelope_id ?? null,
            version,
          },
        };
      }

      default:
        return { snapshot: null, version: null };
    }
  } catch {
    return { snapshot: null, version: null };
  }
}

export function mapConflictToDTO(row: any): SyncConflictDTO {
  const p = row.get ? row.get({ plain: true }) : row;
  return {
    id: String(p.id),
    userId: String(p.user_id),
    opId: String(p.op_id),
    entityType: p.entity_type,
    entityId: String(p.entity_id),
    action: p.action,
    conflictKind: p.conflict_kind,
    baseVersion: p.base_version != null ? Number(p.base_version) : null,
    remoteVersion: p.remote_version != null ? Number(p.remote_version) : null,
    baseSnapshot: p.base_snapshot ?? null,
    localSnapshot: p.local_snapshot ?? null,
    remoteSnapshot: p.remote_snapshot ?? null,
    autoMergedSnapshot: p.auto_merged_snapshot ?? null,
    conflictingFields: Array.isArray(p.conflicting_fields) ? p.conflicting_fields : [],
    errorCode: p.error_code ?? null,
    status: p.status,
    resolution: p.resolution ?? null,
    resolvedAt: p.resolved_at ? new Date(p.resolved_at).toISOString() : null,
    createdAt: p.created_at ? new Date(p.created_at).toISOString() : new Date().toISOString(),
  };
}
