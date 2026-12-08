'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const columns = [
      { table: 'processed_incomes', column: 'total_income_processed', type: 'NUMERIC(12, 2)', scale: 2 },
      { table: 'envelopes', column: 'percentage', type: 'NUMERIC(16, 12)', scale: 12 },
      { table: 'base_envelope', column: 'percentage', type: 'NUMERIC(16, 12)', scale: 12 },
      { table: 'goals', column: 'percentage', type: 'NUMERIC(16, 12)', scale: 12 },
    ];

    for (const { table, column, type, scale } of columns) {
      await queryInterface.sequelize.query(
        `ALTER TABLE "public"."${table}"
           ALTER COLUMN "${column}" TYPE ${type}
           USING ROUND("${column}"::numeric, ${scale});`
      );
    }
  },

  async down(queryInterface) {
    const columns = [
      { table: 'processed_incomes', column: 'total_income_processed' },
      { table: 'envelopes', column: 'percentage' },
      { table: 'base_envelope', column: 'percentage' },
      { table: 'goals', column: 'percentage' },
    ];

    for (const { table, column } of columns) {
      await queryInterface.sequelize.query(
        `ALTER TABLE "public"."${table}"
           ALTER COLUMN "${column}" TYPE DOUBLE PRECISION
           USING "${column}"::double precision;`
      );
    }
  },
};
