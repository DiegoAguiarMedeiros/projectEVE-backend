import { Sequelize } from 'sequelize';

const MODEL_TO_ENTITY_TYPE: Record<string, string> = {
  Transactions: 'transactions',
  TransactionEntries: 'transaction-entries',
  CreditCards: 'credit-cards',
  Debts: 'debts',
  Envelopes: 'envelopes',
  FixedExpenses: 'fixed-expenses',
  Goals: 'goals',
  Incomes: 'incomes',
  ProcessedIncome: 'processed-incomes',
};

async function resolveOwnerUserId(models: any, modelName: string, row: any): Promise<string | null> {
  if (!row) return null;
  if (row.user_id) return String(row.user_id);

  if (row.envelope_id && models.Envelopes) {
    const env = await models.Envelopes.findByPk(row.envelope_id, { attributes: ['user_id'], raw: true });
    if (env?.user_id) return String(env.user_id);
  }

  if (modelName === 'TransactionEntries' && row.transaction_id && models.Transactions) {
    const tx = await models.Transactions.findByPk(row.transaction_id, {
      attributes: ['envelope_id'],
      raw: true,
    });
    if (tx?.envelope_id && models.Envelopes) {
      const env = await models.Envelopes.findByPk(tx.envelope_id, { attributes: ['user_id'], raw: true });
      if (env?.user_id) return String(env.user_id);
    }
  }

  return null;
}

export function registerSyncHooks(models: any): void {
  if (!models?.SyncTombstones) return;

  for (const [modelName, entityType] of Object.entries(MODEL_TO_ENTITY_TYPE)) {
    const ModelClass = models[modelName];
    if (!ModelClass || typeof ModelClass.addHook !== 'function') continue;

    // Auto-increment version on bulk Model.update(...)
    ModelClass.addHook('beforeBulkUpdate', (options: any) => {
      if (options?.attributes && !('version' in options.attributes)) {
        options.attributes.version = Sequelize.literal('COALESCE("version", 1) + 1');
      }
      if (Array.isArray(options?.fields) && !options.fields.includes('version')) {
        options.fields.push('version');
      }
    });

    // Auto-increment version on instance.update(...) / instance.save()
    ModelClass.addHook('beforeUpdate', (instance: any) => {
      const current = Number(instance.getDataValue?.('version') ?? 1);
      instance.setDataValue?.('version', current + 1);
    });

    // Record tombstones on bulk Model.destroy({ where: { id } })
    ModelClass.addHook('beforeBulkDestroy', async (options: any) => {
      try {
        if (!options?.where) return;
        const rows = await ModelClass.findAll({ where: options.where, raw: true });
        if (!rows || rows.length === 0) return;

        for (const row of rows) {
          const userId = await resolveOwnerUserId(models, modelName, row);
          if (!userId || !row.id) continue;
          await models.SyncTombstones.create({
            user_id: userId,
            entity_type: entityType,
            entity_id: row.id,
            last_version: Number(row.version ?? 1),
            last_snapshot: row,
            deleted_at: new Date(),
          });
        }
      } catch (err) {
        console.error(`[syncHooks] Failed to record tombstone for ${modelName}:`, err);
      }
    });
  }
}
