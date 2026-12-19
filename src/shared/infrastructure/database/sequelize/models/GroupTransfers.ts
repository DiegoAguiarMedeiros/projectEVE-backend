import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/config';

class GroupTransfers extends Model {
  static associate(models: any) {
    GroupTransfers.belongsTo(models.Groups, { foreignKey: 'group_id', as: 'Group' });
    GroupTransfers.belongsTo(models.Users, { foreignKey: 'from_user_id', as: 'FromUser' });
    GroupTransfers.belongsTo(models.Users, { foreignKey: 'to_user_id', as: 'ToUser' });
    GroupTransfers.belongsTo(models.Envelopes, { foreignKey: 'from_envelope_id', as: 'FromEnvelope' });
  }
}

GroupTransfers.init(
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
      references: {
        model: 'groups',
        key: 'id',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    },
    from_user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    },
    to_user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    },
    from_envelope_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'envelopes',
        key: 'id',
      },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    },
    transaction_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'transactions',
        key: 'id',
      },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    },
    processed_income_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'processed_incomes',
        key: 'id',
      },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    },
    amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    month: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    year: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
  },
  {
    sequelize,
    modelName: 'GroupTransfers',
    tableName: 'group_transfers',
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    timestamps: true,
    indexes: [
      { fields: ['group_id', 'created_at'] },
      { fields: ['from_user_id'] },
      { fields: ['to_user_id'] },
    ],
  }
);

export default GroupTransfers;
