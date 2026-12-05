import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/config';
import Transactions from './Transactions';

class TransactionEntries extends Model {
    static associate(models: any) {
        this.belongsTo(models.Transactions, { foreignKey: 'transaction_id', as: 'Transaction' });
    }
}

TransactionEntries.init({
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        allowNull: false,
        primaryKey: true,
    },
    transaction_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: {
            model: Transactions,
            key: 'id',
        },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
    },
    amount: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false,
    },
    date: {
        type: DataTypes.DATEONLY,
        allowNull: false,
    },
    note: {
        type: DataTypes.STRING(255),
        allowNull: true,
    },
    status: {
        type: DataTypes.ENUM(
            'transaction.status.pending',
            'transaction.status.completed',
            'transaction.status.overdue',
            'transaction.status.cancelled'
        ),
        allowNull: false,
        defaultValue: 'transaction.status.pending',
    },
}, {
    sequelize,
    modelName: 'TransactionEntries',
    tableName: 'transaction_entries',
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    timestamps: true,
    indexes: [
        { fields: ['transaction_id'] },
        { fields: ['transaction_id', 'date'] },
        { fields: ['transaction_id', 'status'] },
    ],
});

export default TransactionEntries;
