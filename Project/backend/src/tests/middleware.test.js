process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const express = require('express');
const request = require('supertest');
const { z } = require('zod');

const { signToken, requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/authorize');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/asyncHandler');
const { errorHandler, notFoundHandler } = require('../middleware/errorHandler');
const { BusinessError, NotFoundError } = require('../services/errors');

function buildTestApp() {
  const app = express();
  app.use(express.json());

  app.get('/whoami', requireAuth, (req, res) => res.json({ user: req.user }));

  app.get('/admin-only', requireAuth, requireRole('admin'), (req, res) => res.json({ ok: true }));

  app.post(
    '/echo',
    validate(z.object({ name: z.string().min(1, 'name is required') })),
    (req, res) => res.json({ received: req.body })
  );

  app.get(
    '/boom-business',
    asyncHandler(async () => {
      throw new BusinessError('refused for a clear reason');
    })
  );

  app.get(
    '/boom-notfound',
    asyncHandler(async () => {
      throw new NotFoundError('thing not found');
    })
  );

  app.get(
    '/boom-unexpected',
    asyncHandler(async () => {
      throw new Error('something internal broke');
    })
  );

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

const app = buildTestApp();

describe('requireAuth', () => {
  test('refuses request with no Authorization header', async () => {
    const res = await request(app).get('/whoami');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  test('refuses an invalid token', async () => {
    const res = await request(app).get('/whoami').set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(401);
  });

  test('accepts a valid token and attaches req.user', async () => {
    const token = signToken({ id: 7, role: 'customer', email: 'a@test.com' });
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: 7, role: 'customer' });
  });
});

describe('requireRole', () => {
  test('refuses a customer on an admin-only route', async () => {
    const token = signToken({ id: 1, role: 'customer' });
    const res = await request(app).get('/admin-only').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  test('allows an admin on an admin-only route', async () => {
    const token = signToken({ id: 1, role: 'admin' });
    const res = await request(app).get('/admin-only').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
  });
});

describe('validate', () => {
  test('refuses a missing field with a clear message', async () => {
    const res = await request(app).post('/echo').send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toBeTruthy();
  });

  test('refuses an empty field with the custom message', async () => {
    const res = await request(app).post('/echo').send({ name: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/name is required/);
  });

  test('passes through a valid body', async () => {
    const res = await request(app).post('/echo').send({ name: 'hi' });
    expect(res.status).toBe(200);
    expect(res.body.received).toEqual({ name: 'hi' });
  });
});

describe('errorHandler', () => {
  test('business refusal surfaces its reason and the right status', async () => {
    const res = await request(app).get('/boom-business');
    expect(res.status).toBe(422);
    expect(res.body.error).toEqual({ code: 'BUSINESS_RULE_VIOLATION', message: 'refused for a clear reason' });
  });

  test('not found error surfaces its reason and 404', async () => {
    const res = await request(app).get('/boom-notfound');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('thing not found');
  });

  test('unexpected error is hidden behind a generic message, never leaks internals', async () => {
    const res = await request(app).get('/boom-unexpected');
    expect(res.status).toBe(500);
    expect(res.body.error.message).toBe('Unexpected error');
    expect(res.body.error.message).not.toMatch(/something internal broke/);
  });

  test('unknown route hits the 404 handler', async () => {
    const res = await request(app).get('/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
