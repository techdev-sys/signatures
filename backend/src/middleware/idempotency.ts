import type { NextFunction, Request, Response } from 'express';

import { getCustomerRequest } from './customerAuth.js';

/**
 * Stops the same order being placed twice when the app retries a request
 * (flaky mobile network, double tap). The client sends an `Idempotency-Key`
 * header; a repeat of a successful request with the same key from the same
 * customer gets the original response back instead of creating a new order.
 *
 * Kept in memory: enough for one API instance. With several instances behind
 * a load balancer this should move to a shared store (e.g. a database table).
 */
const TTL_MS = 15 * 60_000;
const MAX_ENTRIES = 10_000;
const KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

type Stored = { status: number; body: unknown };
type Entry = { expires: number; result: Promise<Stored | null> };

const entries = new Map<string, Entry>();

function prune(now: number) {
  for (const [key, entry] of entries) {
    if (entry.expires <= now) entries.delete(key);
  }
  while (entries.size > MAX_ENTRIES) {
    const oldest = entries.keys().next().value;
    if (oldest === undefined) break;
    entries.delete(oldest);
  }
}

export async function customerIdempotency(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const header = req.get('Idempotency-Key');
  if (!header) return next();

  if (!KEY_PATTERN.test(header)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid Idempotency-Key header',
    });
  }

  const { customer } = getCustomerRequest(req);
  const key = `${customer.id}:${req.method}:${req.baseUrl}${req.path}:${header}`;
  const now = Date.now();
  prune(now);

  const existing = entries.get(key);
  if (existing) {
    const stored = await existing.result;
    if (stored) {
      res.setHeader('Idempotent-Replayed', 'true');
      return res.status(stored.status).json(stored.body);
    }
    // The first attempt failed, so this retry is processed normally.
  }

  let settle!: (value: Stored | null) => void;
  const result = new Promise<Stored | null>((resolve) => { settle = resolve; });
  entries.set(key, { expires: now + TTL_MS, result });

  const json = res.json.bind(res);
  res.json = (body: unknown) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      settle({ status: res.statusCode, body });
    } else {
      entries.delete(key);
      settle(null);
    }
    return json(body);
  };
  res.on('close', () => {
    if (!res.writableEnded) {
      entries.delete(key);
      settle(null);
    }
  });

  return next();
}
