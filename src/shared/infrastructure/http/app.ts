import express from 'express';
import http from 'http';
import morgan from 'morgan';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import 'dotenv/config';
import { Router } from './routes';
import swaggerUi from 'swagger-ui-express';
import swaggerJSDoc from 'swagger-jsdoc';
import path from 'path';
import cookieParser from 'cookie-parser';
import { socketService } from '../services/SocketService';

import models from '../database/sequelize/models'; // caminho para o index.ts dos models

(async () => {
  for (const colSpec of [
    { table: 'processed_incomes', column: 'total_income_processed', type: 'NUMERIC(12, 2)', scale: 2 },
    { table: 'envelopes', column: 'percentage', type: 'NUMERIC(16, 12)', scale: 12 },
    { table: 'base_envelope', column: 'percentage', type: 'NUMERIC(16, 12)', scale: 12 },
    { table: 'goals', column: 'percentage', type: 'NUMERIC(16, 12)', scale: 12 },
  ]) {
    await models.sequelize.query(
      `DO $$ BEGIN
         IF EXISTS (
           SELECT 1 FROM information_schema.columns
           WHERE table_schema = 'public'
             AND table_name = '${colSpec.table}'
             AND column_name = '${colSpec.column}'
             AND data_type IN ('double precision', 'real')
         ) THEN
           ALTER TABLE "public"."${colSpec.table}"
             ALTER COLUMN "${colSpec.column}" TYPE ${colSpec.type}
             USING ROUND("${colSpec.column}"::numeric, ${colSpec.scale});
         END IF;
       EXCEPTION WHEN undefined_table THEN null;
       END $$;`
    );
  }
  await models.sequelize.sync({ alter: true });
  for (const enumName of [
    'enum_transactions_payment_method',
    'enum_transaction_entries_payment_method',
    'enum_fixed_expenses_payment_method',
  ]) {
    await models.sequelize.query(
      `DO $$ BEGIN
         ALTER TYPE "public"."${enumName}" ADD VALUE IF NOT EXISTS 'envelope.transaction.payment_method.DirectDebit';
       EXCEPTION WHEN undefined_object THEN null;
       END $$;`
    );
  }
  for (const shareType of ['budget', 'income', 'credit_card']) {
    await models.sequelize.query(
      `DO $$ BEGIN
         ALTER TYPE "public"."enum_group_shares_resource_type" ADD VALUE IF NOT EXISTS '${shareType}';
       EXCEPTION WHEN undefined_object THEN null;
       END $$;`
    );
  }
  await models.sequelize.query(
    `UPDATE transactions
     SET reference_year = EXTRACT(YEAR FROM date)::int,
         reference_month = EXTRACT(MONTH FROM date)::int
     WHERE reference_year IS NULL OR reference_month IS NULL`
  );
  await models.sequelize.query(
    `UPDATE transaction_entries te
     SET payment_method = t.payment_method::text::enum_transaction_entries_payment_method,
         credit_card_id = COALESCE(te.credit_card_id, t.credit_card_id)
     FROM transactions t
     WHERE te.transaction_id = t.id
       AND te.payment_method IS NULL
       AND t.payment_method IS NOT NULL`
  );
  await models.sequelize.query(
    `UPDATE transactions t
     SET payment_method = NULL,
         credit_card_id = NULL
     WHERE t.payment_method IS DISTINCT FROM 'envelope.transaction.payment_method.Reallocation'
       AND (SELECT COUNT(*) FROM transaction_entries te WHERE te.transaction_id = t.id) > 1`
  );
  const port = process.env.PORT || 3000;
  const host = process.env.HOST || '192.168.15.7';
  const app = express();

  console.info(`Iniciando API em http://${host}:${port}`);
  const allowedOrigins = [
    process.env.PROJECT_EVE_FRONTEND_URL || 'https://projecteve-web.onrender.com',
    process.env.PROJECT_EVE_ADMIN_URL || 'https://projecteve-admin.onrender.com',
  ].filter(Boolean);

  console.info(`origin URLS ${allowedOrigins.join(', ')}`);

  app.use(cors({
    origin: allowedOrigins,
    credentials: true
  }));

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(compression());
  app.use(helmet());
  app.use(morgan('combined'));
  app.use(cookieParser());

  const swaggerDefinition = {
    openapi: '3.0.0',
    info: {
      title: 'Project EVE API',
      version: '1.0.0',
      description: 'API documentation for Project EVE',
    },
    servers: [
      {
        url: `http://${host}:${port}/api`,
        description: 'Development server',
      },
    ],
    components: {
      securitySchemes: {
        cookieAuth: {
          type: 'apiKey',
          in: 'cookie',
          name: 'accessToken',
        },
      },
    },
    security: [
      {
        bearerAuth: [],
      },
    ],
  };

  const options = {
    swaggerDefinition,
    apis: [
      path.resolve(__dirname, '../../../modules/users/infra/http/routes/*.js'),
      path.resolve(__dirname, '../../../modules/incomes/infra/http/routes/*.js'),
      path.resolve(__dirname, '../../../modules/processed-incomes/infra/http/routes/*.js'),
      path.resolve(__dirname, '../../../modules/credit-cards/infra/http/routes/*.js'),
      path.resolve(__dirname, '../../../modules/debts/infra/http/routes/*.js'),
      path.resolve(__dirname, '../../../modules/debts-transactions/infra/http/routes/*.js'),
      path.resolve(__dirname, '../../../modules/envelopes/infra/http/routes/*.js'),
      path.resolve(__dirname, '../../../modules/envelopes-transactions/infra/http/routes/*.js'),
      path.resolve(__dirname, '../../../modules/fixed-expenses/infra/http/routes/*.js'),
      path.resolve(__dirname, '../../../modules/goals/infra/http/routes/*.js'),
      path.resolve(__dirname, '../../../modules/transactions/infra/http/routes/*.js'),
      path.resolve(__dirname, '../../../modules/graph/infra/http/routes/*.js'),
      path.resolve(__dirname, '../../../modules/notifications/infra/http/routes/*.js'),
      path.resolve(__dirname, '../../../modules/groups/infra/http/routes/*.js'),
    ],
  };


  const specs = swaggerJSDoc(options);


  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(specs));

  app.get('/', (req, res) => {
    res.json({ message: 'Project EVE API is running! Access /api or /api-docs for more info.' });
  });

  app.get('/api', (req, res) => {
    res.json({ message: 'API Project EVE is running!' });
  });

  app.use('/api/', socketService.createSyncMiddleware(), Router)

  const server = http.createServer(app);
  socketService.init(server, allowedOrigins);

  server.listen(Number(port), '0.0.0.0', () => {
    console.info(`API e WebSocket rodando em http://${host}:${port}`);
  })
})();
