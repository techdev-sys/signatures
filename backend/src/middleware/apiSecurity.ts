import type { ErrorRequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';

const production = process.env.NODE_ENV === 'production';

export class ApiHttpError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly expose = false,
  ) {
    super(message);
  }
}

export const apiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests. Please try again later.',
  },
});

export const authenticationRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again later.',
  },
});

export function allowedOrigins() {
  const configured = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  if (configured.length > 0) return configured;

  return production
    ? []
    : [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:5174',
        'http://127.0.0.1:5174',
        'http://localhost:8081',
        'http://127.0.0.1:8081',
        'http://localhost:8082',
        'http://127.0.0.1:8082',
        'http://192.168.1.202:5173',
        'http://192.168.1.202:5174',
        'http://192.168.1.202:8081',
      ];
}

export const apiErrorHandler: ErrorRequestHandler = (
  error,
  _req,
  res,
  _next,
) => {
  console.error('Unhandled API error:', error);

  const statusCode =
    error instanceof ApiHttpError ? error.statusCode : 500;
  const exposedMessage =
    error instanceof ApiHttpError && error.expose
      ? error.message
      : 'An unexpected server error occurred';

  return res.status(statusCode).json({
    success: false,
    message: production
      ? exposedMessage
      : error instanceof Error
        ? error.message
        : exposedMessage,
  });
};
