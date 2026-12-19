import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/config';

class GroupShares extends Model {
  static associate(models: any) {
    GroupShares.belongsTo(models.Groups, { foreignKey: 'group_id', as: 'Group' });
    GroupShares.belongsTo(models.Users, { foreignKey: 'owner_user_id', as: 'OwnerUser' });
    GroupShares.belongsTo(models.Users, { foreignKey: 'target_user_id', as: 'TargetUser' });
  }
}

GroupShares.init(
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
    owner_user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    },
    target_user_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    },
    resource_type: {
      type: DataTypes.ENUM(
        'budget',
        'envelope',
        'credit_card',
        'transaction',
        'fixed_expense',
        'debt',
        'goal',
        'income'
      ),
      allowNull: false,
    },
    resource_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    include_transactions: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    sequelize,
    modelName: 'GroupShares',
    tableName: 'group_shares',
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    timestamps: true,
    indexes: [
      { fields: ['group_id', 'target_user_id'] },
      { fields: ['owner_user_id', 'resource_type', 'resource_id'] },
    ],
  }
);

export default GroupShares;
