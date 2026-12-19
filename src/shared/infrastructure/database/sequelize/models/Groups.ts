import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/config';

class Groups extends Model {
  static associate(models: any) {
    Groups.belongsTo(models.Users, { foreignKey: 'owner_id', as: 'Owner' });
    Groups.hasMany(models.GroupMembers, { foreignKey: 'group_id', as: 'Members', onDelete: 'CASCADE' });
    Groups.hasMany(models.GroupShares, { foreignKey: 'group_id', as: 'Shares', onDelete: 'CASCADE' });
    Groups.hasMany(models.GroupTransfers, { foreignKey: 'group_id', as: 'Transfers', onDelete: 'CASCADE' });
  }
}

Groups.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: null,
    },
    owner_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    },
  },
  {
    sequelize,
    modelName: 'Groups',
    tableName: 'groups',
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    timestamps: true,
    indexes: [
      { fields: ['owner_id'] },
    ],
  }
);

export default Groups;
