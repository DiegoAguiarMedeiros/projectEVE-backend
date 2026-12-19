import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/config';

class TransactionSplits extends Model {
  static associate(models: any) {
    TransactionSplits.belongsTo(models.Groups, { foreignKey: 'group_id', as: 'Group' });
    TransactionSplits.belongsTo(models.Users, { foreignKey: 'owner_user_id', as: 'OwnerUser' });
    TransactionSplits.belongsTo(models.Users, { foreignKey: 'participant_user_id', as: 'ParticipantUser' });
    TransactionSplits.belongsTo(models.Envelopes, { foreignKey: 'owner_envelope_id', as: 'OwnerEnvelope' });
    TransactionSplits.belongsTo(models.Envelopes, { foreignKey: 'participant_envelope_id', as: 'ParticipantEnvelope' });
    TransactionSplits.belongsTo(models.Transactions, { foreignKey: 'owner_transaction_id', as: 'OwnerTransaction', onDelete: 'CASCADE' });
    TransactionSplits.belongsTo(models.Transactions, { foreignKey: 'participant_transaction_id', as: 'ParticipantTransaction', onDelete: 'CASCADE' });
    TransactionSplits.belongsTo(models.Transactions, { foreignKey: 'settlement_transaction_id', as: 'SettlementTransaction', onDelete: 'SET NULL' });
  }
}

TransactionSplits.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
      primaryKey: true,
    },
    group_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    owner_user_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    owner_envelope_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    owner_transaction_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    participant_user_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    participant_envelope_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    participant_transaction_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    settlement_transaction_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    percentage: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('pending', 'paid'),
      allowNull: false,
      defaultValue: 'pending',
    },
    paid_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    sequelize,
    modelName: 'TransactionSplits',
    tableName: 'transaction_splits',
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    timestamps: true,
    indexes: [
      { fields: ['owner_transaction_id'] },
      { fields: ['participant_transaction_id'], unique: true },
      { fields: ['owner_user_id'] },
      { fields: ['participant_user_id'] },
      { fields: ['settlement_transaction_id'] },
    ],
  }
);

export default TransactionSplits;
