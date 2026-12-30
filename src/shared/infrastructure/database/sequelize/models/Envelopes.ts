
import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/config';
import Users from './Users';

class Envelopes extends Model {
  static associate(models: any) {
    Users.hasMany(models.Envelopes, { foreignKey: 'user_id' });
    this.hasMany(models.EnvelopesAmounts, { foreignKey: 'envelope_id', as: 'EnvelopesAmounts' });
    this.hasMany(models.Transactions, { foreignKey: 'envelope_id', as: 'Transactions' });
  }
}

Envelopes.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    allowNull: false,
    primaryKey: true
  },
  name: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: Users,
      key: 'id'
    },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
  },
  color: {
    type: DataTypes.STRING(7),
    allowNull: true,
    validate: {
      is: /^#[0-9A-Fa-f]{6}$/
    }
  },
  order: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  percentage: {
    type: DataTypes.DECIMAL(16, 12),
    allowNull: true,
    validate: {
      min: 0,
      max: 100
    }
  },
  allocation_type: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'percentage',
    validate: {
      isIn: [['percentage', 'fixed']]
    }
  },
  fixed_amount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: true,
    defaultValue: null,
    validate: {
      min: 0
    }
  },
  version: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1,
  },
}, {
  sequelize,
  modelName: 'Envelopes',
  tableName: 'envelopes',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  timestamps: true,
  indexes: [
    { fields: ['user_id'] },
    { fields: ['user_id', 'name'] },
  ],
});

export default Envelopes;