import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/config';
import Transactions from './Transactions';
import CreditCards from './CreditCards';

class TransactionEntries extends Model {
    static associate(models: any) {
        this.belongsTo(models.Transactions, { foreignKey: 'transaction_id', as: 'Transaction' });
        this.belongsTo(models.CreditCards, { foreignKey: 'credit_card_id', as: 'CreditCard' });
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
    payment_method: {
        type: DataTypes.ENUM(
            'envelope.transaction.payment_method.CreditCard',
            'envelope.transaction.payment_method.DebitCard',
            'envelope.transaction.payment_method.Cash',
            'envelope.transaction.payment_method.BankTransfer',
            'envelope.transaction.payment_method.DirectDebit',
            'envelope.transaction.payment_method.Pix',
            'envelope.transaction.payment_method.Reallocation',
            'envelope.transaction.payment_method.Ticket'
        ),
        allowNull: true,
    },
    credit_card_id: {
        type: DataTypes.UUID,
        allowNull: true,
        references: {
            model: CreditCards,
            key: 'id',
        },
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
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
    version: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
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
        { fields: ['credit_card_id'] },
    ],
});

export default TransactionEntries;
