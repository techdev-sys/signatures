import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { randomUUID } from 'node:crypto';

import {
  allowedOrigins,
  ApiHttpError,
  apiErrorHandler,
  apiRateLimit,
} from './middleware/apiSecurity.js';

import { adminRouter } from './modules/admin/admin.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { branchRouter } from './modules/branches/branch.routes.js';
import { deliveryRouter } from './modules/deliveries/delivery.routes.js';
import { driverRouter } from './modules/drivers/driver.routes.js';
import { menuRouter } from './modules/menu/menu.routes.js';
import { orderRouter } from './modules/orders/order.routes.js';
import { staffRouter } from './modules/staff/staff.routes.js';

export const app = express();

app.disable('x-powered-by');
app.use((req, res, next) => {
  const requestId = req.header('x-request-id')?.slice(0, 100) || randomUUID();
  res.setHeader('x-request-id', requestId);
  next();
});
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins().includes(origin)) {
      callback(null, true);
      return;
    }

    callback(new ApiHttpError(403, 'Origin is not allowed', true));
  },
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Branch-Code'],
  maxAge: 86400,
}));
app.use(express.json({ limit: '100kb', strict: true }));
app.use('/api', apiRateLimit);

app.get('/', (_req, res) => {
  res.json({
    name: 'Signatures API',
    version: '1.0.0',
    status: 'running',
  });
});

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    service: 'signatures-api',
    status: 'healthy',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/branches', branchRouter);
app.use('/api/admin', adminRouter);
app.use('/api/auth', authRouter);
app.use('/api/driver', driverRouter);
app.use('/api/menu', menuRouter);
app.use('/api/orders', orderRouter);
app.use('/api/staff', staffRouter);
app.use(
  '/api/deliveries',
  deliveryRouter,
);
app.use(apiErrorHandler);
