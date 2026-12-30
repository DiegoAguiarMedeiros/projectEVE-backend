'use strict';

const VERSIONED_TABLES = [
  'transactions',
  'transaction_entries',
  'credit_cards',
  'debts',
  'envelopes',
  'fixed_expenses',
  'goals',
  'incomes',
  'processed_incomes',
];

module.exports = {
  async up(queryInterface, Sequelize) {
    for (const table of VERSIONED_TABLES) {
      await queryInterface.sequelize.query(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1;`
      );
    }

    await queryInterface.createTable('sync_tombstones', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
        primaryKey: true,
      },
      user_id: {
        type: Sequelize.UUID,
        allowNull: false,
      },
      entity_type: {
        type: Sequelize.STRING(50),
        allowNull: false,
      },
      entity_id: {
        type: Sequelize.UUID,
        allowNull: false,
      },
      last_version: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      last_snapshot: {
        type: Sequelize.JSONB,
        allowNull: true,
      },
      deleted_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.addIndex('sync_tombstones', ['user_id', 'entity_type', 'entity_id']);
    await queryInterface.addIndex('sync_tombstones', ['deleted_at']);

    await queryInterface.createTable('sync_conflicts', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        allowNull: false,
        primaryKey: true,
      },
      user_id: {
        type: Sequelize.UUID,
        allowNull: false,
      },
      op_id: {
        type: Sequelize.STRING(64),
        allowNull: false,
      },
      entity_type: {
        type: Sequelize.STRING(50),
        allowNull: false,
      },
      entity_id: {
        type: Sequelize.UUID,
        allowNull: false,
      },
      action: {
        type: Sequelize.STRING(30),
        allowNull: false,
      },
      conflict_kind: {
        type: Sequelize.STRING(40),
        allowNull: false,
      },
      base_version: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      remote_version: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      base_snapshot: {
        type: Sequelize.JSONB,
        allowNull: true,
      },
      local_snapshot: {
        type: Sequelize.JSONB,
        allowNull: true,
      },
      remote_snapshot: {
        type: Sequelize.JSONB,
        allowNull: true,
      },
      auto_merged_snapshot: {
        type: Sequelize.JSONB,
        allowNull: true,
      },
      conflicting_fields: {
        type: Sequelize.JSONB,
        allowNull: false,
        defaultValue: [],
      },
      error_code: {
        type: Sequelize.STRING(120),
        allowNull: true,
      },
      status: {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'OPEN',
      },
      resolution: {
        type: Sequelize.STRING(30),
        allowNull: true,
      },
      resolved_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.addIndex('sync_conflicts', ['user_id', 'status']);
    await queryInterface.addIndex('sync_conflicts', ['user_id', 'entity_id']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('sync_conflicts');
    await queryInterface.dropTable('sync_tombstones');
    for (const table of VERSIONED_TABLES) {
      await queryInterface.sequelize.query(
        `ALTER TABLE "${table}" DROP COLUMN IF EXISTS "version";`
      );
    }
  },
};
