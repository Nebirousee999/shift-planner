// superpatch.mjs — Stage 4: roles + public form + outbox + SMTP + n8n Sheets
import fs from 'node:fs';
import path from 'node:path';

const [major] = process.version.slice(1).split('.').map(Number);
if (major < 20) { console.error('❌ Node >= 20 required'); process.exit(1); }

const cwd = process.cwd();
const ROOT = path.basename(cwd) === 'Bissness' ? cwd : path.join(cwd, 'Bissness');
if (!fs.existsSync(ROOT)) { console.error('❌ Bissness/ not found'); process.exit(1); }
const backupDir = path.join(ROOT, '.backup', new Date().toISOString().replace(/[:.]/g, '-'));
const files = {};

// package.json
files['package.json'] = JSON.stringify({
  name: 'bissness-ai-ops',
  version: '0.4.0',
  private: true,
  type: 'module',
  scripts: {
    dev: 'tsx watch src/server.ts',
    build: 'tsc',
    start: 'node dist/server.js',
    seed: 'tsx scripts/seed.ts',
    ingest: 'tsx scripts/ingest.ts',
    reset: 'tsx scripts/reset.ts',
    eval: 'tsx scripts/eval.ts',
    migrate: 'tsx src/db/migrate.ts',
    typecheck: 'tsc --noEmit'
  },
  dependencies: {
    '@electric-sql/pglite': '^0.2.17',
    '@fastify/cookie': '^11.0.2',
    '@fastify/cors': '^10.0.1',
    '@fastify/static': '^8.0.3',
    'dotenv': '^16.4.7',
    'drizzle-orm': '^0.36.4',
    'fastify': '^5.2.0',
    'nodemailer': '^6.9.16',
    'pdfkit': '^0.15.1',
    'pg': '^8.13.1',
    'zod': '^3.24.1'
  },
  devDependencies: {
    '@types/node': '^22.10.2',
    '@types/nodemailer': '^6.4.16',
    '@types/pdfkit': '^0.13.6',
    '@types/pg': '^8.11.10',
    'tsx': '^4.19.2',
    'typescript': '^5.7.2'
  },
  engines: { node: '>=20' }
}, null, 2) + '\n';

// .env.example
files['.env.example'] = String.raw`# Server
PORT=3001
NODE_ENV=development
PUBLIC_URL=http://localhost:3001

# DB
DB_PATH=./data/pglite
# DATABASE_URL=postgres://bissness:bissness@localhost:5432/bissness

# Auth
SESSION_SECRET=dev-secret-change-me

# LLM
LLM_PROVIDER=ollama
LLM_BASE_URL=http://localhost:11434/v1
LLM_API_KEY=ollama
LLM_MODEL_EXTRACT=qwen2.5:7b
LLM_MODEL_SCORER=qwen2.5:7b
LLM_MODEL_PROPOSAL=qwen2.5:7b
LLM_MODEL_EMBED=bge-m3
LLM_TIMEOUT_MS=30000

RAG_TOP_K=5
AUTO_APPROVE_SCORE=70
APPROVAL_THRESHOLD=500000

# CRM
CRM_MODE=mock
# AMOCRM_BASE_URL=https://your.amocrm.ru
# AMOCRM_TOKEN=...

# SMTP (dev: Mailhog host=localhost port=1025; prod: свой SMTP)
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_SECURE=false
MAIL_FROM=noreply@bissness.local
SALES_EMAIL=sales@bissness.local

# n8n webhook (после approve)
# N8N_APPROVED_WEBHOOK_URL=http://localhost:5678/webhook/lead-approved

# Telegram (опционально, для direct notify)
# TELEGRAM_BOT_TOKEN=123:ABC
# TELEGRAM_CHAT_ID=-100123456
`;

// src/config.ts
files['src/config.ts'] = String.raw`import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  PORT: z.coerce.number().default(3001),
  NODE_ENV: z.string().default('development'),
  PUBLIC_URL: z.string().default('http://localhost:3001'),
  DB_PATH: z.string().default('./data/pglite'),
  DATABASE_URL: z.string().optional(),
  SESSION_SECRET: z.string().default('dev-secret-change-me'),
  LLM_PROVIDER: z.enum(['ollama','openai','openrouter','none']).default('ollama'),
  LLM_BASE_URL: z.string().default('http://localhost:11434/v1'),
  LLM_API_KEY: z.string().default('ollama'),
  LLM_MODEL_EXTRACT: z.string().default('qwen2.5:7b'),
  LLM_MODEL_SCORER: z.string().default('qwen2.5:7b'),
  LLM_MODEL_PROPOSAL: z.string().default('qwen2.5:7b'),
  LLM_MODEL_EMBED: z.string().default('bge-m3'),
  LLM_TIMEOUT_MS: z.coerce.number().default(30000),
  RAG_TOP_K: z.coerce.number().default(5),
  AUTO_APPROVE_SCORE: z.coerce.number().default(70),
  APPROVAL_THRESHOLD: z.coerce.number().default(500000),
  CRM_MODE: z.string().default('mock'),
  AMOCRM_BASE_URL: z.string().optional(),
  AMOCRM_TOKEN: z.string().optional(),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHAT_ID: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_SECURE: z.coerce.boolean().default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().default('noreply@bissness.local'),
  SALES_EMAIL: z.string().default('sales@bissness.local'),
  N8N_APPROVED_WEBHOOK_URL: z.string().optional(),
});

export const config = schema.parse(process.env);
export const llmEnabled = config.LLM_PROVIDER !== 'none';
`;

// src/db/schema.ts
files['src/db/schema.ts'] = String.raw`import { pgTable, uuid, text, integer, numeric, jsonb, timestamp, bigserial } from 'drizzle-orm/pg-core';

export const leads = pgTable('leads', {
  id: uuid('id').primaryKey().defaultRandom(),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  source: text('source').notNull(),
  rawPayload: jsonb('raw_payload').notNull(),
  status: text('status').notNull().default('new'),
  extracted: jsonb('extracted'),
  score: integer('score'),
  scoreReasons: jsonb('score_reasons'),
  segment: text('segment'),
  priority: text('priority'),
  crmDealId: text('crm_deal_id'),
  error: text('error'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const leadFields = pgTable('lead_fields', {
  leadId: uuid('lead_id').primaryKey().references(() => leads.id, { onDelete: 'cascade' }),
  companyName: text('company_name'),
  inn: text('inn'),
  website: text('website'),
  contactName: text('contact_name'),
  contactEmail: text('contact_email'),
  contactPhone: text('contact_phone'),
  needText: text('need_text'),
  budget: numeric('budget', { precision: 14, scale: 2 }),
  urgency: text('urgency'),
  region: text('region'),
  confidence: jsonb('confidence'),
  missing: jsonb('missing'),
});

export const approvals = pgTable('approvals', {
  id: uuid('id').primaryKey().defaultRandom(),
  leadId: uuid('lead_id').references(() => leads.id),
  reason: text('reason').notNull(),
  requestedAt: timestamp('requested_at', { withTimezone: true }).defaultNow().notNull(),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  decision: text('decision'),
  decidedBy: text('decided_by'),
  comment: text('comment'),
});

export const auditLog = pgTable('audit_log', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  leadId: uuid('lead_id'),
  actor: text('actor').notNull(),
  action: text('action').notNull(),
  payload: jsonb('payload'),
  model: text('model'),
  promptTokens: integer('prompt_tokens'),
  completionTokens: integer('completion_tokens'),
  costUsd: numeric('cost_usd', { precision: 10, scale: 6 }),
  durationMs: integer('duration_ms'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const crmDeals = pgTable('crm_deals', {
  id: uuid('id').primaryKey().defaultRandom(),
  leadId: uuid('lead_id').references(() => leads.id).notNull(),
  title: text('title').notNull(),
  amount: numeric('amount', { precision: 14, scale: 2 }),
  stage: text('stage').notNull().default('new'),
  externalId: text('external_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const knowledgeDocs = pgTable('knowledge_docs', {
  id: uuid('id').primaryKey().defaultRandom(),
  chunkId: text('chunk_id').notNull().unique(),
  title: text('title').notNull(),
  docType: text('doc_type').notNull(),
  content: text('content').notNull(),
  metadata: jsonb('metadata').$type<Record<string, any>>(),
  embedding: jsonb('embedding').$type<number[] | null>(),
  embeddingModel: text('embedding_model'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const proposals = pgTable('proposals', {
  id: uuid('id').primaryKey().defaultRandom(),
  leadId: uuid('lead_id').references(() => leads.id).notNull(),
  number: text('number').notNull(),
  items: jsonb('items').notNull(),
  subtotal: numeric('subtotal', { precision: 14, scale: 2 }).notNull(),
  discount: numeric('discount', { precision: 14, scale: 2 }).notNull(),
  vat: numeric('vat', { precision: 14, scale: 2 }).notNull(),
  total: numeric('total', { precision: 14, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('RUB'),
  textBody: text('text_body'),
  htmlBody: text('html_body'),
  sources: jsonb('sources'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').notNull().default('manager'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const outbox = pgTable('outbox', {
  id: uuid('id').primaryKey().defaultRandom(),
  leadId: uuid('lead_id').references(() => leads.id),
  type: text('type').notNull(),
  payload: jsonb('payload').notNull(),
  status: text('status').notNull().default('queued'),
  attempts: integer('attempts').notNull().default(0),
  lastError: text('last_error'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }),
});
`;

// src/db/migrate.ts
files['src/db/migrate.ts'] = String.raw`import { pg } from './client.js';

const sql = [
  "CREATE TABLE IF NOT EXISTS leads (",
  "  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),",
  "  idempotency_key TEXT UNIQUE NOT NULL, source TEXT NOT NULL,",
  "  raw_payload JSONB NOT NULL, status TEXT NOT NULL DEFAULT 'new',",
  "  extracted JSONB, score INTEGER, score_reasons JSONB, segment TEXT,",
  "  priority TEXT, crm_deal_id TEXT, error TEXT,",
  "  created_at TIMESTAMPTZ DEFAULT now() NOT NULL, updated_at TIMESTAMPTZ DEFAULT now() NOT NULL);",
  "CREATE TABLE IF NOT EXISTS lead_fields (",
  "  lead_id UUID PRIMARY KEY REFERENCES leads(id) ON DELETE CASCADE,",
  "  company_name TEXT, inn TEXT, website TEXT, contact_name TEXT, contact_email TEXT,",
  "  contact_phone TEXT, need_text TEXT, budget NUMERIC(14,2), urgency TEXT, region TEXT,",
  "  confidence JSONB, missing JSONB);",
  "CREATE TABLE IF NOT EXISTS approvals (",
  "  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), lead_id UUID REFERENCES leads(id),",
  "  reason TEXT NOT NULL, requested_at TIMESTAMPTZ DEFAULT now() NOT NULL,",
  "  decided_at TIMESTAMPTZ, decision TEXT, decided_by TEXT, comment TEXT);",
  "CREATE TABLE IF NOT EXISTS audit_log (",
  "  id BIGSERIAL PRIMARY KEY, lead_id UUID, actor TEXT NOT NULL, action TEXT NOT NULL,",
  "  payload JSONB, model TEXT, prompt_tokens INTEGER, completion_tokens INTEGER,",
  "  cost_usd NUMERIC(10,6), duration_ms INTEGER,",
  "  created_at TIMESTAMPTZ DEFAULT now() NOT NULL);",
  "CREATE TABLE IF NOT EXISTS crm_deals (",
  "  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), lead_id UUID REFERENCES leads(id) NOT NULL,",
  "  title TEXT NOT NULL, amount NUMERIC(14,2), stage TEXT NOT NULL DEFAULT 'new',",
  "  external_id TEXT, created_at TIMESTAMPTZ DEFAULT now() NOT NULL);",
  "CREATE TABLE IF NOT EXISTS knowledge_docs (",
  "  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), chunk_id TEXT UNIQUE NOT NULL,",
  "  title TEXT NOT NULL, doc_type TEXT NOT NULL, content TEXT NOT NULL,",
  "  metadata JSONB, embedding JSONB, embedding_model TEXT,",
  "  created_at TIMESTAMPTZ DEFAULT now() NOT NULL);",
  "CREATE TABLE IF NOT EXISTS proposals (",
  "  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), lead_id UUID REFERENCES leads(id) NOT NULL,",
  "  number TEXT NOT NULL, items JSONB NOT NULL, subtotal NUMERIC(14,2) NOT NULL,",
  "  discount NUMERIC(14,2) NOT NULL, vat NUMERIC(14,2) NOT NULL, total NUMERIC(14,2) NOT NULL,",
  "  currency TEXT NOT NULL DEFAULT 'RUB', text_body TEXT, html_body TEXT, sources JSONB,",
  "  created_at TIMESTAMPTZ DEFAULT now() NOT NULL);",
  "CREATE TABLE IF NOT EXISTS users (",
  "  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), email TEXT UNIQUE NOT NULL,",
  "  password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'manager',",
  "  created_at TIMESTAMPTZ DEFAULT now() NOT NULL);",
  "CREATE TABLE IF NOT EXISTS outbox (",
  "  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), lead_id UUID REFERENCES leads(id),",
  "  type TEXT NOT NULL, payload JSONB NOT NULL, status TEXT NOT NULL DEFAULT 'queued',",
  "  attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT,",
  "  created_at TIMESTAMPTZ DEFAULT now() NOT NULL, sent_at TIMESTAMPTZ);"
].join('\n');

export async function migrate() {
  await pg.exec(sql);
  console.log('✓ Миграция применена');
}

const arg = process.argv[1] ?? '';
if (arg.endsWith('migrate.ts') || arg.endsWith('migrate.js')) {
  migrate().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
}
`;

// src/auth/password.ts
files['src/auth/password.ts'] = String.raw`import crypto from 'node:crypto';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return salt + ':' + hash;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hash] = parts;
  const computed = crypto.scryptSync(password, salt, 64);
  try {
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), computed);
  } catch {
    return false;
  }
}
`;

// src/auth/session.ts
files['src/auth/session.ts'] = String.raw`import type { FastifyReply, FastifyRequest } from 'fastify';

export type UserRole = 'admin' | 'manager' | 'viewer';

export interface SessionUser {
  id: string;
  email: string;
  role: UserRole;
}

export function setSession(reply: FastifyReply, user: SessionUser) {
  const payload = JSON.stringify({ id: user.id, email: user.email, role: user.role });
  reply.setCookie('session', payload, {
    signed: true,
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearSession(reply: FastifyReply) {
  reply.clearCookie('session', { path: '/' });
}

export function getUser(req: FastifyRequest): SessionUser | null {
  const raw = (req as any).cookies?.session;
  if (!raw) return null;
  const result = req.unsignCookie(raw);
  if (!result.valid || !result.value) return null;
  try {
    const data = JSON.parse(result.value);
    if (!data.id || !data.email || !data.role) return null;
    return { id: data.id, email: data.email, role: data.role };
  } catch {
    return null;
  }
}
`;

// src/auth/middleware.ts
files['src/auth/middleware.ts'] = String.raw`import type { FastifyRequest, FastifyReply } from 'fastify';
import { getUser, type UserRole, type SessionUser } from './session.js';

declare module 'fastify' {
  interface FastifyRequest {
    user?: SessionUser;
  }
}

export async function attachUser(req: FastifyRequest) {
  const user = getUser(req);
  if (user) req.user = user;
}

export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  if (!req.user) return reply.code(401).send({ error: 'Unauthorized' });
}

export function requireRole(roles: UserRole[]) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.user) return reply.code(401).send({ error: 'Unauthorized' });
    if (!roles.includes(req.user.role)) return reply.code(403).send({ error: 'Forbidden' });
  };
}
`;

// src/services/mailer.ts
files['src/services/mailer.ts'] = String.raw`import nodemailer from 'nodemailer';
import { config } from '../config.js';

let transporter: any = null;

function getTransporter() {
  if (transporter) return transporter;
  if (!config.SMTP_HOST) return null;
  transporter = nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASS } : undefined,
  });
  return transporter;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  attachments?: Array<{ filename: string; content: Buffer }>;
}

export async function sendEmail(input: SendEmailInput): Promise<void> {
  const t = getTransporter();
  if (!t) {
    console.log('📧 [mailer] SMTP not configured — mock send:', input.to, '|', input.subject);
    return;
  }
  await t.sendMail({
    from: config.MAIL_FROM,
    to: input.to,
    subject: input.subject,
    html: input.html,
    attachments: input.attachments?.map((a) => ({ filename: a.filename, content: a.content })),
  });
  console.log('📧 [mailer] sent:', input.to, '|', input.subject);
}
`;

// src/services/outbox.ts
files['src/services/outbox.ts'] = String.raw`import { db, schema } from '../db/client.js';
import { eq } from 'drizzle-orm';
import { sendEmail } from './mailer.js';
import { config } from '../config.js';

export async function enqueue(input: { leadId: string; type: string; payload: any }): Promise<string> {
  const [row] = await db.insert(schema.outbox).values({
    leadId: input.leadId,
    type: input.type,
    payload: input.payload,
    status: 'queued',
  }).returning();
  return row.id;
}

export async function processOutbox(): Promise<void> {
  const pending = await db.select().from(schema.outbox).where(eq(schema.outbox.status, 'queued')).limit(20);
  for (const item of pending) {
    try {
      await deliver(item);
      await db.update(schema.outbox).set({ status: 'sent', sentAt: new Date() }).where(eq(schema.outbox.id, item.id));
    } catch (e) {
      const attempts = (item.attempts ?? 0) + 1;
      const status = attempts >= 5 ? 'failed' : 'queued';
      await db.update(schema.outbox).set({ attempts, status, lastError: (e as Error).message }).where(eq(schema.outbox.id, item.id));
    }
  }
}

async function deliver(item: any): Promise<void> {
  const p = item.payload as any;
  if (item.type === 'email_client' || item.type === 'email_manager') {
    const attachments = Array.isArray(p.attachments) ? p.attachments.map((a: any) => ({
      filename: a.filename,
      content: Buffer.from(a.content, 'base64'),
    })) : undefined;
    await sendEmail({ to: p.to, subject: p.subject, html: p.html, attachments });
  } else if (item.type === 'n8n_webhook') {
    const url = config.N8N_APPROVED_WEBHOOK_URL;
    if (!url) {
      console.log('📧 [outbox] n8n_webhook (mock):', JSON.stringify(p).slice(0, 200));
      return;
    }
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(p),
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) throw new Error('n8n HTTP ' + resp.status);
    console.log('📧 [outbox] n8n webhook sent:', url);
  } else {
    throw new Error('Unknown outbox type: ' + item.type);
  }
}
`;

// src/seed/users.ts
files['src/seed/users.ts'] = String.raw`import { db, schema } from '../db/client.js';
import { hashPassword } from '../auth/password.js';
import { eq } from 'drizzle-orm';

export async function seedUsers() {
  const defaults = [
    { email: 'admin@local', password: 'admin', role: 'admin' },
    { email: 'manager@local', password: 'manager', role: 'manager' },
    { email: 'viewer@local', password: 'viewer', role: 'viewer' },
  ];
  for (const u of defaults) {
    const [existing] = await db.select().from(schema.users).where(eq(schema.users.email, u.email));
    if (existing) continue;
    await db.insert(schema.users).values({
      email: u.email,
      passwordHash: hashPassword(u.password),
      role: u.role,
    });
  }
  console.log('✓ Seed users: admin@local / manager@local / viewer@local (пароль = имя до @)');
}
`;

// src/routes/auth.ts
files['src/routes/auth.ts'] = String.raw`import type { FastifyPluginAsync } from 'fastify';
import { db, schema } from '../db/client.js';
import { eq } from 'drizzle-orm';
import { verifyPassword } from '../auth/password.js';
import { setSession, clearSession, getUser } from '../auth/session.js';

export const authRoutes: FastifyPluginAsync = async (app) => {
  app.post('/api/auth/login', async (req, reply) => {
    const body = (req.body ?? {}) as { email?: string; password?: string };
    if (!body.email || !body.password) return reply.code(400).send({ error: 'email и password обязательны' });
    const [user] = await db.select().from(schema.users).where(eq(schema.users.email, body.email.toLowerCase()));
    if (!user || !verifyPassword(body.password, user.passwordHash)) {
      return reply.code(401).send({ error: 'Неверный email или пароль' });
    }
    setSession(reply, { id: user.id, email: user.email, role: user.role as any });
    return { user: { id: user.id, email: user.email, role: user.role } };
  });

  app.post('/api/auth/logout', async (_req, reply) => {
    clearSession(reply);
    return { ok: true };
  });

  app.get('/api/auth/me', async (req) => {
    const user = getUser(req);
    return { user: user || null };
  });
};
`;

// src/routes/users.ts
files['src/routes/users.ts'] = String.raw`import type { FastifyPluginAsync } from 'fastify';
import { db, schema } from '../db/client.js';
import { eq } from 'drizzle-orm';
import { hashPassword } from '../auth/password.js';
import { requireRole } from '../auth/middleware.js';

export const usersRoutes: FastifyPluginAsync = async (app) => {
  app.get('/api/users', { preHandler: requireRole(['admin']) }, async () => {
    const users = await db.select({
      id: schema.users.id,
      email: schema.users.email,
      role: schema.users.role,
      createdAt: schema.users.createdAt,
    }).from(schema.users);
    return { users };
  });

  app.post('/api/users', { preHandler: requireRole(['admin']) }, async (req, reply) => {
    const body = (req.body ?? {}) as { email?: string; password?: string; role?: string };
    if (!body.email || !body.password) return reply.code(400).send({ error: 'email и password обязательны' });
    const role = body.role ?? 'manager';
    if (!['admin', 'manager', 'viewer'].includes(role)) return reply.code(400).send({ error: 'Invalid role' });
    const [existing] = await db.select().from(schema.users).where(eq(schema.users.email, body.email.toLowerCase()));
    if (existing) return reply.code(409).send({ error: 'Пользователь уже существует' });
    const [user] = await db.insert(schema.users).values({
      email: body.email.toLowerCase(),
      passwordHash: hashPassword(body.password),
      role,
    }).returning();
    return { user: { id: user.id, email: user.email, role: user.role } };
  });

  app.delete('/api/users/:id', { preHandler: requireRole(['admin']) }, async (req, reply) => {
    const { id } = req.params as { id: string };
    if (req.user?.id === id) return reply.code(400).send({ error: 'Нельзя удалить себя' });
    await db.delete(schema.users).where(eq(schema.users.id, id));
    return { ok: true };
  });
};
`;

// src/routes/integrations.ts
files['src/routes/integrations.ts'] = String.raw`import type { FastifyPluginAsync } from 'fastify';
import { db, schema } from '../db/client.js';
import { desc } from 'drizzle-orm';
import { requireRole } from '../auth/middleware.js';
import { config } from '../config.js';

export const integrationsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/api/integrations/status', { preHandler: requireRole(['admin']) }, async () => {
    const recentOutbox = await db.select().from(schema.outbox).orderBy(desc(schema.outbox.createdAt)).limit(10);
    const smtpConfigured = !!config.SMTP_HOST;
    const n8nConfigured = !!config.N8N_APPROVED_WEBHOOK_URL;
    return {
      smtp: { configured: smtpConfigured, host: config.SMTP_HOST || null, port: config.SMTP_PORT },
      n8n: { configured: n8nConfigured, url: config.N8N_APPROVED_WEBHOOK_URL ? config.N8N_APPROVED_WEBHOOK_URL.replace(/\/webhook\/.*/, '/webhook/***') : null },
      salesEmail: config.SALES_EMAIL,
      publicUrl: config.PUBLIC_URL,
      recentOutbox: recentOutbox.map((o) => ({
        id: o.id,
        leadId: o.leadId,
        type: o.type,
        status: o.status,
        attempts: o.attempts,
        lastError: o.lastError,
        createdAt: o.createdAt,
        sentAt: o.sentAt,
      })),
    };
  });

  app.post('/api/integrations/test-webhook', { preHandler: requireRole(['admin']) }, async (_req, reply) => {
    const url = config.N8N_APPROVED_WEBHOOK_URL;
    if (!url) return reply.code(400).send({ error: 'N8N_APPROVED_WEBHOOK_URL не задан' });
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          test: true,
          leadId: '00000000-0000-0000-0000-000000000000',
          company: 'Test Company',
          total: 123456,
          proposalNumber: 'KP-TEST',
          manager: 'admin@local',
          decidedAt: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(10000),
      });
      return { ok: resp.ok, status: resp.status };
    } catch (e) {
      return reply.code(500).send({ error: (e as Error).message });
    }
  });

  app.get('/api/outbox', { preHandler: requireRole(['manager', 'admin']) }, async (req) => {
    const q = req.query as { leadId?: string; limit?: string };
    const limit = Math.min(Number(q.limit ?? 50), 200);
    let rows = await db.select().from(schema.outbox).orderBy(desc(schema.outbox.createdAt)).limit(limit);
    if (q.leadId) rows = rows.filter((r) => r.leadId === q.leadId);
    return { items: rows };
  });
};
`;

// src/pipeline/orchestrator.ts (update: enqueue outbox after approve)
files['src/pipeline/orchestrator.ts'] = String.raw`import { db, schema } from '../db/client.js';
import { eq } from 'drizzle-orm';
import { extractLead } from '../agents/extractor.js';
import { scoreLead } from '../agents/scorer.js';
import { generateProposal } from '../agents/proposal.js';
import { retrieveChunks } from '../rag/retriever.js';
import { config } from '../config.js';
import { logAudit } from '../lib/audit.js';
import { createDeal } from '../integrations/crm.js';
import { notify } from '../integrations/notifier.js';
import { enqueue } from '../services/outbox.js';
import { buildProposalPdf } from '../services/pdf.js';
import type { RagSource } from '../rag/types.js';

const TERMINAL = ['crm_synced','notified','rejected','needs_review','failed'];

export async function runPipeline(leadId: string): Promise<void> {
  const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, leadId));
  if (!lead) throw new Error('Lead not found');
  if (TERMINAL.includes(lead.status)) return;

  try {
    const payload: any = lead.rawPayload ?? {};
    const rawText: string = typeof payload.text === 'string' ? payload.text : JSON.stringify(payload);
    const hints = {
      budget: typeof payload.budget === 'number' ? payload.budget : undefined,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      phone: typeof payload.phone === 'string' ? payload.phone : undefined,
      company: typeof payload.company === 'string' ? payload.company : undefined,
      name: typeof payload.name === 'string' ? payload.name : undefined,
    };

    const t0 = Date.now();
    const extracted = await extractLead(rawText, hints);
    await logAudit({ leadId, actor: 'agent:extractor', action: 'extract', payload: { extracted }, durationMs: Date.now() - t0 });

    const fieldValues = {
      leadId,
      companyName: extracted.company_name,
      inn: extracted.inn,
      website: extracted.website,
      contactName: extracted.contact_name,
      contactEmail: extracted.contact_email,
      contactPhone: extracted.contact_phone,
      needText: extracted.need_text,
      budget: extracted.budget != null ? extracted.budget.toString() : null,
      urgency: extracted.urgency,
      region: extracted.region,
      confidence: extracted.confidence,
      missing: extracted.missing,
    };
    await db.insert(schema.leadFields).values(fieldValues).onConflictDoUpdate({
      target: schema.leadFields.leadId,
      set: fieldValues,
    });

    await db.update(schema.leads).set({ status: 'extracted', extracted: extracted as any, updatedAt: new Date() }).where(eq(schema.leads.id, leadId));

    const t1 = Date.now();
    const scoreResult = await scoreLead(extracted);
    await logAudit({ leadId, actor: 'agent:scorer', action: 'score', payload: scoreResult, durationMs: Date.now() - t1 });

    await db.update(schema.leads).set({
      score: scoreResult.score,
      scoreReasons: { reasons: scoreResult.reasons, explanation: scoreResult.explanation, risks: scoreResult.risks } as any,
      segment: scoreResult.segment,
      priority: scoreResult.priority,
      status: 'scored',
      updatedAt: new Date(),
    }).where(eq(schema.leads.id, leadId));

    let ragSources: RagSource[] = [];
    try {
      const tRag = Date.now();
      ragSources = await retrieveChunks((extracted.need_text || '') + ' ' + (extracted.company_name ?? ''), config.RAG_TOP_K);
      await logAudit({
        leadId, actor: 'agent:rag', action: 'retrieve',
        payload: { count: ragSources.length, topScore: ragSources[0]?.score ?? 0, sources: ragSources.map((s) => ({ chunkId: s.chunkId, docType: s.docType, score: s.score })) },
        durationMs: Date.now() - tRag,
      });
    } catch (e) {
      console.warn('[rag] failed:', (e as Error).message);
    }

    let proposalTotal = extracted.budget ?? 0;
    try {
      const tProp = Date.now();
      const proposal = await generateProposal({ leadId, extracted, score: scoreResult, ragSources });
      proposalTotal = proposal.total;
      await logAudit({
        leadId, actor: 'agent:proposal', action: 'generate',
        payload: { proposalId: proposal.id, number: proposal.number, total: proposal.total, itemsCount: proposal.items.length },
        durationMs: Date.now() - tProp,
      });
    } catch (e) {
      console.warn('[proposal] failed:', (e as Error).message);
      await logAudit({ leadId, actor: 'agent:proposal', action: 'generate_failed', payload: { error: (e as Error).message } });
    }

    const criticalMissing = extracted.missing.filter((m) => m === 'contact_email' || m === 'need_text');
    const confVals = Object.values(extracted.confidence);
    const avgConfidence = confVals.length ? confVals.reduce((a, b) => a + b, 0) / confVals.length : 0;
    const budgetExceeds = proposalTotal > config.APPROVAL_THRESHOLD;
    const autoApprove = scoreResult.score >= config.AUTO_APPROVE_SCORE
      && criticalMissing.length === 0
      && avgConfidence >= 0.7
      && !budgetExceeds;

    if (!autoApprove) {
      const reasons: string[] = [];
      if (scoreResult.score < config.AUTO_APPROVE_SCORE) reasons.push('score ' + scoreResult.score + ' < ' + config.AUTO_APPROVE_SCORE);
      if (criticalMissing.length) reasons.push('missing: ' + criticalMissing.join(', '));
      if (avgConfidence < 0.7) reasons.push('confidence ' + avgConfidence.toFixed(2) + ' < 0.7');
      if (budgetExceeds) reasons.push('total ' + proposalTotal + ' > ' + config.APPROVAL_THRESHOLD);

      await db.insert(schema.approvals).values({ leadId, reason: reasons.join('; ') });
      await db.update(schema.leads).set({ status: 'needs_review', updatedAt: new Date() }).where(eq(schema.leads.id, leadId));
      return;
    }

    await finalizeApproved(leadId, 'auto', 'Auto-approved by rules');
  } catch (e) {
    console.error('[pipeline] failed lead', leadId, e);
    await db.update(schema.leads).set({ status: 'failed', error: (e as Error).message, updatedAt: new Date() }).where(eq(schema.leads.id, leadId));
  }
}

export async function finalizeApproved(leadId: string, decidedBy: string, comment: string): Promise<void> {
  const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, leadId));
  if (!lead) throw new Error('Lead not found');
  if (lead.crmDealId) return;

  const [fields] = await db.select().from(schema.leadFields).where(eq(schema.leadFields.leadId, leadId));
  const [proposal] = await db.select().from(schema.proposals).where(eq(schema.proposals.leadId, leadId)).limit(1);
  const amount = proposal?.total != null
    ? Number(proposal.total)
    : (fields?.budget != null ? Number(fields.budget) : 0);
  const title = fields?.companyName || ('Lead ' + leadId.slice(0, 8));

  const deal = await createDeal({ leadId, title, amount });
  await logAudit({ leadId, actor: 'system', action: 'crm_create', payload: { dealId: deal.id, title, amount, proposalId: proposal?.id ?? null } });
  await db.update(schema.leads).set({ status: 'crm_synced', crmDealId: deal.id, updatedAt: new Date() }).where(eq(schema.leads.id, leadId));

  // Build PDF once for attachments
  let pdfBuffer: Buffer | null = null;
  if (proposal) {
    try {
      pdfBuffer = await buildProposalPdf({
        number: proposal.number,
        date: new Date(proposal.createdAt).toLocaleDateString('ru-RU'),
        company: fields?.companyName ?? '—',
        contact: fields?.contactName ?? '',
        textBody: proposal.textBody ?? '',
        items: (proposal.items as any[]) ?? [],
        subtotal: Number(proposal.subtotal),
        discount: Number(proposal.discount),
        vat: Number(proposal.vat),
        total: Number(proposal.total),
      });
    } catch (e) {
      console.warn('[orchestrator] PDF build failed:', (e as Error).message);
    }
  }
  const pdfBase64 = pdfBuffer ? pdfBuffer.toString('base64') : null;
  const pdfName = (proposal?.number || 'kp') + '.pdf';

  // Enqueue outbox entries
  await enqueue({
    leadId,
    type: 'email_manager',
    payload: {
      to: config.SALES_EMAIL,
      subject: 'Новый одобренный лид: ' + title,
      html: '<p>Лид одобрен: <b>' + title + '</b>, сумма ' + amount + ' ₽.</p>' +
        (proposal ? '<p>КП: ' + proposal.number + '</p>' : ''),
      attachments: pdfBase64 ? [{ filename: pdfName, content: pdfBase64 }] : undefined,
    },
  });

  if (fields?.contactEmail) {
    await enqueue({
      leadId,
      type: 'email_client',
      payload: {
        to: fields.contactEmail,
        subject: 'Ваше коммерческое предложение' + (proposal ? ' ' + proposal.number : ''),
        html: '<p>' + (fields.contactName ? 'Здравствуйте, ' + fields.contactName + '!' : 'Здравствуйте!') + '</p>' +
          '<p>Направляем коммерческое предложение по вашей заявке.</p>' +
          (proposal ? '<p>Сумма: <b>' + proposal.total + ' ₽</b>, НДС включён.</p>' : ''),
        attachments: pdfBase64 ? [{ filename: pdfName, content: pdfBase64 }] : undefined,
      },
    });
  }

  await enqueue({
    leadId,
    type: 'n8n_webhook',
    payload: {
      leadId,
      company: title,
      contactEmail: fields?.contactEmail ?? null,
      total: amount,
      proposalNumber: proposal?.number ?? null,
      manager: decidedBy,
      decidedAt: new Date().toISOString(),
      dealId: deal.id,
    },
  });

  await notify({ leadId, deal });
  await db.update(schema.leads).set({ status: 'notified', updatedAt: new Date() }).where(eq(schema.leads.id, leadId));
}
`;

// src/routes/leads.ts (auth + outbox in detail)
files['src/routes/leads.ts'] = String.raw`import type { FastifyPluginAsync } from 'fastify';
import { db, schema } from '../db/client.js';
import { eq, desc } from 'drizzle-orm';
import { runPipeline } from '../pipeline/orchestrator.js';
import { requireRole } from '../auth/middleware.js';

export const leadsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/api/leads', { preHandler: requireRole(['viewer', 'manager', 'admin']) }, async (req) => {
    const q = req.query as { status?: string; limit?: string };
    const limit = Math.min(Number(q.limit ?? 100), 500);
    const rows = await db.select().from(schema.leads).orderBy(desc(schema.leads.createdAt)).limit(limit);
    const filtered = q.status ? rows.filter((r) => r.status === q.status) : rows;
    const out = await Promise.all(filtered.map(async (l) => {
      const [f] = await db.select().from(schema.leadFields).where(eq(schema.leadFields.leadId, l.id));
      const [a] = await db.select().from(schema.approvals).where(eq(schema.approvals.leadId, l.id));
      const [p] = await db.select().from(schema.proposals).where(eq(schema.proposals.leadId, l.id)).orderBy(desc(schema.proposals.createdAt)).limit(1);
      return { ...l, fields: f ?? null, approval: a ?? null, proposal: p ?? null };
    }));
    return { leads: out, total: out.length };
  });

  app.get('/api/leads/:id', { preHandler: requireRole(['viewer', 'manager', 'admin']) }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, id));
    if (!lead) return reply.code(404).send({ error: 'Not found' });
    const [fields] = await db.select().from(schema.leadFields).where(eq(schema.leadFields.leadId, id));
    const [approval] = await db.select().from(schema.approvals).where(eq(schema.approvals.leadId, id));
    const [deal] = await db.select().from(schema.crmDeals).where(eq(schema.crmDeals.leadId, id));
    const [proposal] = await db.select().from(schema.proposals).where(eq(schema.proposals.leadId, id)).orderBy(desc(schema.proposals.createdAt)).limit(1);
    const audit = await db.select().from(schema.auditLog).where(eq(schema.auditLog.leadId, id)).orderBy(desc(schema.auditLog.createdAt)).limit(25);
    const outboxRows = await db.select().from(schema.outbox).where(eq(schema.outbox.leadId, id)).orderBy(desc(schema.outbox.createdAt)).limit(20);
    return { lead, fields: fields ?? null, approval: approval ?? null, deal: deal ?? null, proposal: proposal ?? null, audit, outbox: outboxRows };
  });

  app.post('/api/leads/:id/retry', { preHandler: requireRole(['manager', 'admin']) }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, id));
    if (!lead) return reply.code(404).send({ error: 'Not found' });
    if (['crm_synced','notified'].includes(lead.status)) return reply.code(409).send({ error: 'Already synced to CRM' });
    await db.delete(schema.approvals).where(eq(schema.approvals.leadId, id));
    await db.delete(schema.proposals).where(eq(schema.proposals.leadId, id));
    await db.update(schema.leads).set({ status: 'new', error: null, updatedAt: new Date() }).where(eq(schema.leads.id, id));
    runPipeline(id).catch((e) => console.error('[retry]', e));
    return { success: true, status: 'restarted' };
  });
};
`;

// src/routes/approval.ts (auth)
files['src/routes/approval.ts'] = String.raw`import type { FastifyPluginAsync } from 'fastify';
import { db, schema } from '../db/client.js';
import { eq, isNull, desc } from 'drizzle-orm';
import { finalizeApproved } from '../pipeline/orchestrator.js';
import { requireRole } from '../auth/middleware.js';

export const approvalRoutes: FastifyPluginAsync = async (app) => {
  app.get('/api/approval/queue', { preHandler: requireRole(['viewer', 'manager', 'admin']) }, async () => {
    const rows = await db.select().from(schema.approvals)
      .where(isNull(schema.approvals.decision))
      .orderBy(desc(schema.approvals.requestedAt));
    const out = await Promise.all(rows.map(async (a) => {
      if (!a.leadId) return null;
      const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, a.leadId));
      const [fields] = await db.select().from(schema.leadFields).where(eq(schema.leadFields.leadId, a.leadId));
      return { approval: a, lead, fields };
    }));
    return { queue: out.filter(Boolean) };
  });

  app.post('/api/approval/:leadId/approve', { preHandler: requireRole(['manager', 'admin']) }, async (req) => {
    const { leadId } = req.params as { leadId: string };
    const body = (req.body ?? {}) as { comment?: string };
    const decidedBy = req.user?.email || 'manager';
    const [ap] = await db.select().from(schema.approvals).where(eq(schema.approvals.leadId, leadId));
    if (ap) {
      await db.update(schema.approvals).set({
        decision: 'approved',
        decidedAt: new Date(),
        decidedBy,
        comment: body.comment ?? null,
      }).where(eq(schema.approvals.id, ap.id));
    }
    await finalizeApproved(leadId, decidedBy, body.comment ?? '');
    return { success: true };
  });

  app.post('/api/approval/:leadId/reject', { preHandler: requireRole(['manager', 'admin']) }, async (req) => {
    const { leadId } = req.params as { leadId: string };
    const body = (req.body ?? {}) as { comment?: string };
    const decidedBy = req.user?.email || 'manager';
    const [ap] = await db.select().from(schema.approvals).where(eq(schema.approvals.leadId, leadId));
    if (ap) {
      await db.update(schema.approvals).set({
        decision: 'rejected',
        decidedAt: new Date(),
        decidedBy,
        comment: body.comment ?? null,
      }).where(eq(schema.approvals.id, ap.id));
    }
    await db.update(schema.leads).set({ status: 'rejected', updatedAt: new Date() }).where(eq(schema.leads.id, leadId));
    return { success: true };
  });
};
`;

// src/routes/metrics.ts (auth)
files['src/routes/metrics.ts'] = String.raw`import type { FastifyPluginAsync } from 'fastify';
import { db, schema } from '../db/client.js';
import { desc } from 'drizzle-orm';
import { requireAuth } from '../auth/middleware.js';

export const metricsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/api/metrics/summary', { preHandler: requireAuth }, async () => {
    const leads = await db.select().from(schema.leads);
    const total = leads.length;
    const autoApproved = leads.filter((l) => ['crm_synced','notified'].includes(l.status)).length;
    const needsReview = leads.filter((l) => l.status === 'needs_review').length;
    const rejected = leads.filter((l) => l.status === 'rejected').length;
    const failed = leads.filter((l) => l.status === 'failed').length;
    const scored = leads.filter((l) => l.score != null);
    const avgScore = scored.length ? scored.reduce((s, l) => s + (l.score ?? 0), 0) / scored.length : 0;
    return {
      total, autoApproved, needsReview, rejected, failed,
      autoApprovalRate: total ? autoApproved / total : 0,
      avgScore: Math.round(avgScore * 10) / 10,
    };
  });

  app.get('/api/audit', { preHandler: requireAuth }, async (req) => {
    const q = req.query as { limit?: string; leadId?: string; action?: string };
    const limit = Math.min(Number(q.limit ?? 100), 500);
    let rows = await db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.createdAt)).limit(500);
    if (q.leadId) rows = rows.filter((r) => r.leadId === q.leadId);
    if (q.action) rows = rows.filter((r) => (r.action || '').includes(q.action as string));
    return { items: rows.slice(0, limit) };
  });
};
`;

// src/routes/knowledge.ts (auth)
files['src/routes/knowledge.ts'] = String.raw`import type { FastifyPluginAsync } from 'fastify';
import { db, schema } from '../db/client.js';
import { ingestKnowledge } from '../rag/ingest.js';
import { requireAuth, requireRole } from '../auth/middleware.js';

export const knowledgeRoutes: FastifyPluginAsync = async (app) => {
  app.get('/api/knowledge', { preHandler: requireAuth }, async () => {
    const docs = await db.select().from(schema.knowledgeDocs);
    const byType: Record<string, number> = {};
    for (const d of docs) byType[d.docType] = (byType[d.docType] ?? 0) + 1;
    const items = docs.map((d) => ({
      id: d.id,
      chunkId: d.chunkId,
      title: d.title,
      docType: d.docType,
      source: (d.metadata as any)?.source ?? '—',
      hasEmbedding: Array.isArray(d.embedding),
      embeddingModel: d.embeddingModel,
      preview: d.content.slice(0, 180),
      priceItemsCount: Array.isArray((d.metadata as any)?.priceItems) ? (d.metadata as any).priceItems.length : 0,
    }));
    return { total: docs.length, byType, items };
  });

  app.post('/api/knowledge/ingest', { preHandler: requireRole(['manager', 'admin']) }, async () => {
    const r = await ingestKnowledge();
    return r;
  });
};
`;

// src/routes/proposals.ts (auth)
files['src/routes/proposals.ts'] = String.raw`import type { FastifyPluginAsync } from 'fastify';
import { db, schema } from '../db/client.js';
import { eq } from 'drizzle-orm';
import { buildProposalPdf } from '../services/pdf.js';
import { requireRole } from '../auth/middleware.js';

export const proposalsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/api/proposals/:id/html', { preHandler: requireRole(['viewer', 'manager', 'admin']) }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const [p] = await db.select().from(schema.proposals).where(eq(schema.proposals.id, id));
    if (!p) return reply.code(404).type('text/plain').send('Not found');
    reply.type('text/html; charset=utf-8');
    return p.htmlBody ?? '<h1>Нет HTML-версии</h1>';
  });

  app.get('/api/proposals/:id/json', { preHandler: requireRole(['viewer', 'manager', 'admin']) }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const [p] = await db.select().from(schema.proposals).where(eq(schema.proposals.id, id));
    if (!p) return reply.code(404).send({ error: 'Not found' });
    return p;
  });

  app.get('/api/proposals/:id/pdf', { preHandler: requireRole(['viewer', 'manager', 'admin']) }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const [p] = await db.select().from(schema.proposals).where(eq(schema.proposals.id, id));
    if (!p) return reply.code(404).send({ error: 'Not found' });
    const [f] = await db.select().from(schema.leadFields).where(eq(schema.leadFields.leadId, p.leadId));
    try {
      const pdf = await buildProposalPdf({
        number: p.number,
        date: new Date(p.createdAt).toLocaleDateString('ru-RU'),
        company: f?.companyName ?? '—',
        contact: f?.contactName ?? '',
        textBody: p.textBody ?? '',
        items: ((p.items as any[]) ?? []),
        subtotal: Number(p.subtotal),
        discount: Number(p.discount),
        vat: Number(p.vat),
        total: Number(p.total),
      });
      reply.header('Content-Type', 'application/pdf');
      reply.header('Content-Disposition', 'attachment; filename="' + p.number + '.pdf"');
      return reply.send(pdf);
    } catch (e) {
      console.error('[pdf] failed:', e);
      return reply.code(500).send({ error: 'PDF generation failed' });
    }
  });
};
`;

// src/routes/health.ts (public, add auth info)
files['src/routes/health.ts'] = String.raw`import type { FastifyPluginAsync } from 'fastify';
import { getLLM } from '../llm/client.js';
import { pg } from '../db/client.js';
import { config } from '../config.js';

export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get('/api/health', async (req) => {
    let llmAvailable = false;
    try { llmAvailable = await getLLM().available(); } catch {}
    let dbOk = false;
    try { await pg.query('SELECT 1'); dbOk = true; } catch {}
    let knowledgeChunks = 0;
    try {
      const r: any = await pg.query('SELECT COUNT(*)::int AS cnt FROM knowledge_docs');
      knowledgeChunks = Number(r?.rows?.[0]?.cnt ?? 0);
    } catch {}
    return {
      ok: dbOk,
      db: dbOk,
      llm: llmAvailable,
      llm_provider: config.LLM_PROVIDER,
      knowledgeChunks,
      authenticated: !!req.user,
      time: new Date().toISOString(),
    };
  });
};
`;

// src/server.ts
files['src/server.ts'] = String.raw`import Fastify from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { migrate } from './db/migrate.js';
import { attachUser } from './auth/middleware.js';
import { healthRoutes } from './routes/health.js';
import { authRoutes } from './routes/auth.js';
import { intakeRoutes } from './routes/intake.js';
import { leadsRoutes } from './routes/leads.js';
import { approvalRoutes } from './routes/approval.js';
import { metricsRoutes } from './routes/metrics.js';
import { proposalsRoutes } from './routes/proposals.js';
import { knowledgeRoutes } from './routes/knowledge.js';
import { usersRoutes } from './routes/users.js';
import { integrationsRoutes } from './routes/integrations.js';
import { processOutbox } from './services/outbox.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  await migrate();
  const app = Fastify({ logger: { level: 'info' } });
  await app.register(cors, { origin: true, credentials: true });
  await app.register(cookie, { secret: config.SESSION_SECRET });
  app.addHook('onRequest', attachUser);

  await app.register(fastifyStatic, {
    root: path.resolve(__dirname, '../public'),
    prefix: '/',
    decorateReply: false,
  });

  await app.register(healthRoutes);
  await app.register(authRoutes);
  await app.register(intakeRoutes);
  await app.register(leadsRoutes);
  await app.register(approvalRoutes);
  await app.register(metricsRoutes);
  await app.register(proposalsRoutes);
  await app.register(knowledgeRoutes);
  await app.register(usersRoutes);
  await app.register(integrationsRoutes);

  // Outbox worker: каждые 5 сек
  setInterval(() => {
    processOutbox().catch((e) => console.error('[outbox] worker:', e));
  }, 5000);

  await app.listen({ port: config.PORT, host: '0.0.0.0' });
  console.log('✓ Server: http://localhost:' + config.PORT);
}

main().catch((e) => { console.error(e); process.exit(1); });
`;

// scripts/reset.ts (add seedUsers)
files['scripts/reset.ts'] = String.raw`import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

async function main() {
  if (!process.env.DATABASE_URL) {
    const dbPath = path.resolve(process.env.DB_PATH ?? './data/pglite');
    if (fs.existsSync(dbPath)) {
      fs.rmSync(dbPath, { recursive: true, force: true });
      console.log('✓ Удалена локальная PGlite: ' + dbPath);
    }
  }
  const { migrate } = await import('../src/db/migrate.js');
  const { ingestKnowledge } = await import('../src/rag/ingest.js');
  const { runPipeline } = await import('../src/pipeline/orchestrator.js');
  const { makeIdempotencyKey } = await import('../src/lib/ids.js');
  const { demoLeads } = await import('../src/seed/leads.js');
  const { seedUsers } = await import('../src/seed/users.js');
  const { db, schema } = await import('../src/db/client.js');

  await migrate();
  await seedUsers();
  await ingestKnowledge();

  let created = 0;
  const pipelines: Promise<void>[] = [];
  for (const item of demoLeads) {
    const key = makeIdempotencyKey('seed', item.email ?? 'x', item.text);
    const [lead] = await db.insert(schema.leads).values({
      idempotencyKey: key,
      source: 'seed',
      rawPayload: { text: item.text, ...item } as any,
    }).returning();
    created++;
    pipelines.push(runPipeline(lead.id).catch((e) => console.error('pipeline error:', e)));
  }
  await Promise.all(pipelines);
  console.log('✓ Reset + seed: ' + created + ' лидов (с RAG и КП)');
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
`;

// scripts/seed.ts
files['scripts/seed.ts'] = String.raw`import { db, schema } from '../src/db/client.js';
import { migrate } from '../src/db/migrate.js';
import { ingestKnowledge } from '../src/rag/ingest.js';
import { demoLeads } from '../src/seed/leads.js';
import { seedUsers } from '../src/seed/users.js';
import { makeIdempotencyKey } from '../src/lib/ids.js';
import { runPipeline } from '../src/pipeline/orchestrator.js';
import { eq } from 'drizzle-orm';

async function main() {
  await migrate();
  await seedUsers();
  await ingestKnowledge();

  let created = 0;
  let skipped = 0;
  const pipelines: Promise<void>[] = [];

  for (const item of demoLeads) {
    const key = makeIdempotencyKey('seed', item.email ?? 'x', item.text);
    const [existing] = await db.select().from(schema.leads).where(eq(schema.leads.idempotencyKey, key));
    if (existing) { skipped++; continue; }
    const [lead] = await db.insert(schema.leads).values({
      idempotencyKey: key,
      source: 'seed',
      rawPayload: { text: item.text, ...item } as any,
    }).returning();
    created++;
    pipelines.push(runPipeline(lead.id).catch((e) => console.error('pipeline error:', e)));
  }

  await Promise.all(pipelines);
  console.log('✓ Seed завершён: создано ' + created + ', пропущено ' + skipped);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
`;

// public/login.html
files['public/login.html'] = String.raw`<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Вход — AI Ops Cockpit</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/styles.css" />
</head>
<body class="auth-page">
  <div class="auth-card">
    <div class="auth-brand">
      <div class="brand-logo">AI</div>
      <h1>AI Ops Cockpit</h1>
      <p>Lead-to-Cash · вход</p>
    </div>
    <form id="login-form">
      <div class="form-row">
        <label for="l-email">Email</label>
        <input id="l-email" name="email" type="email" required autocomplete="username" placeholder="admin@local" />
      </div>
      <div class="form-row">
        <label for="l-password">Пароль</label>
        <input id="l-password" name="password" type="password" required autocomplete="current-password" placeholder="admin" />
      </div>
      <button type="submit" class="btn btn-primary" style="width:100%;justify-content:center;margin-top:8px;">Войти</button>
      <div id="login-error" class="auth-error"></div>
    </form>
    <div class="auth-hint">
      <p><strong>Демо-аккаунты:</strong></p>
      <p><code>admin@local / admin</code> — все вкладки, интеграции, пользователи</p>
      <p><code>manager@local / manager</code> — очередь, согласование, КП</p>
      <p><code>viewer@local / viewer</code> — только просмотр (без approve/reject)</p>
    </div>
  </div>
  <script src="/login.js"></script>
</body>
</html>
`;

// public/login.js
files['public/login.js'] = String.raw`'use strict';
const form = document.getElementById('login-form');
const errEl = document.getElementById('login-error');

(async function check() {
  try {
    const r = await fetch('/api/auth/me');
    const d = await r.json();
    if (d.user) location.href = '/';
  } catch {}
})();

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errEl.textContent = '';
  const fd = new FormData(form);
  const payload = { email: String(fd.get('email') || ''), password: String(fd.get('password') || '') };
  try {
    const r = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      errEl.textContent = d.error || 'Ошибка входа';
      return;
    }
    location.href = '/';
  } catch {
    errEl.textContent = 'Сеть недоступна';
  }
});
`;

// public/intake.html
files['public/intake.html'] = String.raw`<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Оставить заявку — AI Ops Cockpit</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/styles.css" />
</head>
<body class="auth-page">
  <div class="auth-card" style="max-width:600px;">
    <div class="auth-brand">
      <div class="brand-logo">AI</div>
      <h1>Оставить заявку</h1>
      <p>Опишите задачу — менеджер свяжется с вами</p>
    </div>
    <form id="intake-form">
      <div class="form-grid">
        <div class="form-row"><label for="i-company">Компания</label><input id="i-company" name="company" placeholder="ООО «Пример»" /></div>
        <div class="form-row"><label for="i-name">Контактное лицо</label><input id="i-name" name="name" placeholder="Иван Петров" /></div>
        <div class="form-row"><label for="i-email">Email *</label><input id="i-email" name="email" type="email" required placeholder="ivan@example.ru" /></div>
        <div class="form-row"><label for="i-phone">Телефон</label><input id="i-phone" name="phone" placeholder="+7 ..." /></div>
        <div class="form-row"><label for="i-budget">Бюджет, ₽</label><input id="i-budget" name="budget" type="number" placeholder="100000" /></div>
        <div class="form-row full"><label for="i-message">Задача *</label><textarea id="i-message" name="message" required placeholder="Опишите, что нужно автоматизировать..."></textarea></div>
      </div>
      <button type="submit" class="btn btn-primary" style="width:100%;justify-content:center;margin-top:12px;">Отправить заявку</button>
      <div id="intake-msg" class="auth-error"></div>
    </form>
    <div class="auth-hint">
      <p><a href="/login">Вход для менеджеров →</a></p>
    </div>
  </div>
  <script src="/intake.js"></script>
</body>
</html>
`;

// public/intake.js
files['public/intake.js'] = String.raw`'use strict';
const form = document.getElementById('intake-form');
const msgEl = document.getElementById('intake-msg');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  msgEl.textContent = '';
  msgEl.style.color = 'var(--muted)';
  const fd = new FormData(form);
  const payload = {
    company: fd.get('company') || undefined,
    name: fd.get('name') || undefined,
    email: fd.get('email') || undefined,
    phone: fd.get('phone') || undefined,
    budget: fd.get('budget') ? Number(fd.get('budget')) : undefined,
    message: String(fd.get('message') || ''),
    source: 'public-form',
  };
  try {
    const r = await fetch('/api/intake/form', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      msgEl.textContent = d.error || 'Ошибка отправки';
      msgEl.style.color = 'var(--red)';
      return;
    }
    msgEl.textContent = '✓ Заявка принята. Менеджер свяжется с вами в ближайшее время.';
    msgEl.style.color = 'var(--green)';
    form.reset();
  } catch {
    msgEl.textContent = 'Сеть недоступна, попробуйте ещё раз';
    msgEl.style.color = 'var(--red)';
  }
});
`;

// public/index.html
files['public/index.html'] = String.raw`<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AI Ops Cockpit — Lead-to-Cash</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/styles.css" />
</head>
<body>
  <header class="header">
    <div class="container header-inner">
      <div class="brand">
        <div class="brand-logo">AI</div>
        <div>
          <h1>AI Ops Cockpit</h1>
          <p>Lead-to-Cash · Stage 4 (roles + outbox + n8n)</p>
        </div>
      </div>
      <div class="status-bar">
        <span class="status-pill"><span id="db-dot" class="status-dot"></span>DB</span>
        <span class="status-pill"><span id="llm-dot" class="status-dot"></span>LLM <span id="llm-provider"></span></span>
        <span class="status-pill"><span id="kb-dot" class="status-dot"></span>KB <span id="kb-count">0</span></span>
        <span class="status-pill" id="user-pill" style="cursor:pointer;" title="Выйти">
          <span id="user-email">—</span>
          <span class="badge" style="margin-left:6px;" id="user-role">—</span>
        </span>
      </div>
    </div>
  </header>

  <main class="container">
    <div class="stats" id="stats">
      <div class="stat"><div class="stat-label">Всего лидов</div><div class="stat-value" id="stat-total">—</div></div>
      <div class="stat"><div class="stat-label">Авто-одобрено</div><div class="stat-value" id="stat-auto">—</div><div class="stat-hint" id="stat-rate"></div></div>
      <div class="stat"><div class="stat-label">На согласовании</div><div class="stat-value" id="stat-review">—</div></div>
      <div class="stat"><div class="stat-label">Средний score</div><div class="stat-value" id="stat-score">—</div></div>
    </div>

    <div class="tabs">
      <button class="tab active" data-tab="queue">Очередь <span class="count" id="count-queue">0</span></button>
      <button class="tab" data-tab="approval">На согласовании <span class="count" id="count-approval">0</span></button>
      <button class="tab" data-tab="crm">CRM <span class="count" id="count-crm">0</span></button>
      <button class="tab" data-tab="knowledge">База знаний <span class="count" id="count-knowledge">0</span></button>
      <button class="tab" data-tab="audit">Аудит</button>
      <button class="tab" data-tab="add" data-role="manager,admin">+ Заявка</button>
      <button class="tab" data-tab="integrations" data-role="admin">Интеграции</button>
      <button class="tab" data-tab="users" data-role="admin">Пользователи</button>
    </div>

    <section class="panel active" id="panel-queue">
      <div class="toolbar"><button class="btn" id="refresh-queue">Обновить</button></div>
      <div id="queue-grid" class="leads-grid"></div>
    </section>

    <section class="panel" id="panel-approval">
      <div id="approval-grid" class="leads-grid"></div>
    </section>

    <section class="panel" id="panel-crm">
      <div id="crm-grid" class="leads-grid"></div>
    </section>

    <section class="panel" id="panel-knowledge">
      <div class="toolbar">
        <button class="btn" id="refresh-knowledge">Обновить</button>
        <button class="btn btn-primary" id="reingest-knowledge">Переиндексировать</button>
      </div>
      <div id="knowledge-list"></div>
    </section>

    <section class="panel" id="panel-audit">
      <div class="toolbar">
        <input id="audit-filter-action" placeholder="action (extract/score/rag/...)" style="padding:9px 12px;border:1px solid var(--border);border-radius:9px;font-family:inherit;font-size:13px;" />
        <input id="audit-filter-lead" placeholder="leadId" style="padding:9px 12px;border:1px solid var(--border);border-radius:9px;font-family:inherit;font-size:13px;" />
        <button class="btn" id="refresh-audit">Применить</button>
      </div>
      <div id="audit-table"></div>
    </section>

    <section class="panel" id="panel-add">
      <div class="form-card">
        <h3 style="margin:0 0 16px;font-size:16px;">Добавить заявку</h3>
        <form id="lead-form" class="form-grid">
          <div class="form-row"><label for="f-company">Компания</label><input id="f-company" name="company" placeholder="ООО «Пример»" /></div>
          <div class="form-row"><label for="f-name">Контакт</label><input id="f-name" name="name" placeholder="Иван Петров" /></div>
          <div class="form-row"><label for="f-email">Email</label><input id="f-email" name="email" type="email" placeholder="ivan@example.ru" /></div>
          <div class="form-row"><label for="f-phone">Телефон</label><input id="f-phone" name="phone" placeholder="+7 ..." /></div>
          <div class="form-row"><label for="f-budget">Бюджет, ₽</label><input id="f-budget" name="budget" type="number" placeholder="100000" /></div>
          <div class="form-row full"><label for="f-message">Задача *</label><textarea id="f-message" name="message" required placeholder="Опишите задачу клиента..."></textarea></div>
          <div class="form-row full" style="flex-direction:row;justify-content:flex-end;gap:8px;">
            <button type="submit" class="btn btn-primary">Отправить в пайплайн</button>
            <a class="btn" href="/intake" target="_blank">Публичная форма ↗</a>
          </div>
        </form>
      </div>
    </section>

    <section class="panel" id="panel-integrations">
      <div class="toolbar">
        <button class="btn" id="refresh-integrations">Обновить</button>
        <button class="btn btn-primary" id="test-webhook">Тестовый n8n webhook</button>
      </div>
      <div id="integrations-status"></div>
      <div class="section-title" style="margin-top:20px;">Последние outbox-записи</div>
      <div id="outbox-table"></div>
    </section>

    <section class="panel" id="panel-users">
      <div class="form-card" style="max-width:520px;">
        <h3 style="margin:0 0 16px;font-size:16px;">Добавить пользователя</h3>
        <form id="user-form" class="form-grid">
          <div class="form-row"><label for="u-email">Email</label><input id="u-email" name="email" type="email" required placeholder="user@local" /></div>
          <div class="form-row"><label for="u-password">Пароль</label><input id="u-password" name="password" type="password" required placeholder="•••" /></div>
          <div class="form-row"><label for="u-role">Роль</label>
            <select id="u-role" name="role" style="padding:9px 12px;border-radius:9px;border:1px solid var(--border);font-family:inherit;font-size:13px;background:#fbfcfe;">
              <option value="viewer">viewer</option>
              <option value="manager" selected>manager</option>
              <option value="admin">admin</option>
            </select>
          </div>
          <div class="form-row full" style="flex-direction:row;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">Создать</button>
          </div>
        </form>
      </div>
      <div id="users-table"></div>
    </section>
  </main>

  <div class="modal-backdrop" id="modal-backdrop">
    <div class="modal">
      <div class="modal-header">
        <div>
          <h2 id="modal-title">—</h2>
          <div id="modal-subtitle" style="font-size:12px;color:var(--muted);margin-top:4px;"></div>
        </div>
        <button class="close-btn" id="modal-close">×</button>
      </div>
      <div class="modal-body" id="modal-body"></div>
      <div class="modal-footer" id="modal-footer"></div>
    </div>
  </div>

  <div class="toast" id="toast"></div>
  <script src="/app.js"></script>
</body>
</html>
`;

// public/app.js (role-based + outbox + integrations + users)
files['public/app.js'] = String.raw`'use strict';

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const state = { leads: [], currentLeadId: null, user: null };

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function toast(msg, isError) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast show' + (isError ? ' error' : '');
  setTimeout(() => { t.className = 'toast'; }, 2500);
}

function fmtMoney(n) {
  if (n == null) return '—';
  return new Intl.NumberFormat('ru-RU').format(Number(n)) + ' ₽';
}

function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return 'только что';
  if (diff < 3600) return Math.floor(diff / 60) + ' мин назад';
  if (diff < 86400) return Math.floor(diff / 3600) + ' ч назад';
  return d.toLocaleDateString('ru-RU');
}

function initials(name) {
  const s = String(name || '?').replace(/[«»"']/g, '').trim();
  const parts = s.split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function scoreClass(score) {
  if (score == null) return '';
  if (score >= 70) return 'green';
  if (score >= 40) return 'yellow';
  return 'red';
}

function statusBadge(status) {
  const map = {
    new: ['blue', 'Новый'], extracted: ['blue', 'Извлечён'],
    scored: ['blue', 'Оценён'], needs_review: ['yellow', 'На согласовании'],
    crm_synced: ['green', 'CRM'], notified: ['green', 'Уведомлён'],
    rejected: ['red', 'Отклонён'], failed: ['red', 'Ошибка']
  };
  const pair = map[status] || ['', status || '—'];
  return '<span class="badge ' + pair[0] + '">' + esc(pair[1]) + '</span>';
}

function priorityBadge(p) {
  const map = { P1: 'red', P2: 'yellow', P3: '' };
  if (!p) return '';
  return '<span class="badge ' + (map[p] || '') + '">' + esc(p) + '</span>';
}

function canApprove() {
  return state.user && (state.user.role === 'manager' || state.user.role === 'admin');
}

function leadCard(lead) {
  const f = lead.fields || {};
  const title = f.companyName || (lead.rawPayload && lead.rawPayload.company) || 'Без названия';
  const contact = [f.contactName, f.contactEmail].filter(Boolean).join(' · ') || '—';
  const score = lead.score;
  let html = '';
  html += '<div class="lead-card" data-lead-id="' + esc(lead.id) + '">';
  html += '<div class="lead-head">';
  html += '<div class="avatar ' + scoreClass(score) + '">' + esc(initials(title)) + '</div>';
  html += '<div class="lead-title"><h3>' + esc(title) + '</h3><p>' + esc(contact) + '</p></div>';
  html += '</div>';
  html += '<div class="lead-need">' + esc(f.needText || '') + '</div>';
  html += '<div class="lead-foot">';
  if (score != null) html += '<span class="badge ' + scoreClass(score) + '">score ' + score + '</span>';
  html += priorityBadge(lead.priority);
  html += statusBadge(lead.status);
  if (lead.proposal) html += '<span class="badge blue">КП ' + esc(fmtMoney(lead.proposal.total)) + '</span>';
  if (f.budget) html += '<span class="badge">' + esc(fmtMoney(f.budget)) + '</span>';
  html += '<span style="margin-left:auto;font-size:11px;color:var(--muted);">' + esc(fmtTime(lead.createdAt)) + '</span>';
  html += '</div></div>';
  return html;
}

function renderGrid(el, items, emptyText) {
  if (!items.length) {
    el.innerHTML = '<div class="empty" style="grid-column:1/-1;"><div class="empty-icon">📭</div><div>' + esc(emptyText) + '</div></div>';
    return;
  }
  el.innerHTML = items.map(leadCard).join('');
}

async function loadHealth() {
  try {
    const r = await fetch('/api/health');
    const d = await r.json();
    $('#db-dot').className = 'status-dot ' + (d.db ? 'ok' : 'err');
    $('#llm-dot').className = 'status-dot ' + (d.llm ? 'ok' : 'err');
    $('#llm-provider').textContent = '(' + (d.llm_provider || '') + ')';
    const kb = Number(d.knowledgeChunks || 0);
    $('#kb-count').textContent = String(kb);
    $('#kb-dot').className = 'status-dot ' + (kb > 0 ? 'ok' : 'err');
  } catch (e) { console.error(e); }
}

async function loadMe() {
  try {
    const r = await fetch('/api/auth/me');
    const d = await r.json();
    state.user = d.user;
    if (!d.user) { location.href = '/login'; return; }
    $('#user-email').textContent = d.user.email;
    $('#user-role').textContent = d.user.role;
    // Hide tabs based on role
    $$('.tab[data-role]').forEach((t) => {
      const roles = (t.dataset.role || '').split(',');
      if (!roles.includes(d.user.role)) t.style.display = 'none';
    });
  } catch (e) {
    location.href = '/login';
  }
}

async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' });
  location.href = '/login';
}

async function loadLeads() {
  try {
    const r = await fetch('/api/leads?limit=200');
    if (r.status === 401) { location.href = '/login'; return; }
    const d = await r.json();
    state.leads = d.leads || [];
    render();
  } catch (e) { toast('Ошибка загрузки лидов', true); console.error(e); }
}

async function loadMetrics() {
  try {
    const r = await fetch('/api/metrics/summary');
    const m = await r.json();
    $('#stat-total').textContent = m.total;
    $('#stat-auto').textContent = m.autoApproved;
    $('#stat-review').textContent = m.needsReview;
    $('#stat-score').textContent = m.avgScore;
    $('#stat-rate').textContent = 'авто-одобрение ' + Math.round((m.autoApprovalRate || 0) * 100) + '%';
  } catch (e) { console.error(e); }
}

async function loadAudit() {
  try {
    const action = ($('#audit-filter-action') && $('#audit-filter-action').value || '').trim();
    const leadId = ($('#audit-filter-lead') && $('#audit-filter-lead').value || '').trim();
    const params = new URLSearchParams();
    params.set('limit', '200');
    if (action) params.set('action', action);
    if (leadId) params.set('leadId', leadId);
    const r = await fetch('/api/audit?' + params.toString());
    const d = await r.json();
    const items = d.items || [];
    if (!items.length) {
      $('#audit-table').innerHTML = '<div class="empty"><div class="empty-icon">🗒️</div><div>Записей нет</div></div>';
      return;
    }
    const rows = items.map((x) => {
      const tokens = (x.promptTokens || x.completionTokens)
        ? (x.promptTokens || 0) + '/' + (x.completionTokens || 0)
        : '—';
      let html = '<tr>';
      html += '<td class="mono">' + esc(fmtTime(x.createdAt)) + '</td>';
      html += '<td>' + esc(x.actor) + '</td>';
      html += '<td>' + esc(x.action) + '</td>';
      html += '<td class="mono">' + esc(x.leadId ? String(x.leadId).slice(0, 8) : '—') + '</td>';
      html += '<td class="mono">' + esc(x.durationMs != null ? x.durationMs + ' ms' : '—') + '</td>';
      html += '<td class="mono">' + esc(tokens) + '</td>';
      html += '<td class="mono">' + esc(x.model || '—') + '</td>';
      html += '</tr>';
      return html;
    }).join('');
    $('#audit-table').innerHTML =
      '<table><thead><tr><th>Время</th><th>Актор</th><th>Действие</th><th>Lead</th><th>Длит.</th><th>Токены</th><th>Модель</th></tr></thead><tbody>' +
      rows + '</tbody></table>';
  } catch (e) { console.error(e); }
}

async function loadKnowledge() {
  try {
    const r = await fetch('/api/knowledge');
    const d = await r.json();
    $('#count-knowledge').textContent = d.total || 0;
    const items = d.items || [];
    if (!items.length) {
      $('#knowledge-list').innerHTML = '<div class="empty"><div class="empty-icon">📚</div><div>База знаний пуста. Нажми «Переиндексировать» или запусти npm run ingest.</div></div>';
      return;
    }
    const byType = d.byType || {};
    const summary = Object.keys(byType).map((t) => '<span class="badge blue">' + esc(t) + ': ' + byType[t] + '</span>').join(' ');
    const rows = items.map((x) => {
      let html = '<tr>';
      html += '<td><strong>' + esc(x.title) + '</strong><div class="mono" style="font-size:11px;">' + esc(x.chunkId) + '</div></td>';
      html += '<td><span class="badge">' + esc(x.docType) + '</span></td>';
      html += '<td class="mono">' + esc(x.source) + '</td>';
      html += '<td>' + (x.hasEmbedding ? '<span class="badge green">' + esc(x.embeddingModel || 'emb') + '</span>' : '<span class="badge yellow">no emb</span>') + '</td>';
      html += '<td>' + (x.priceItemsCount ? '<span class="badge">' + x.priceItemsCount + ' позиций</span>' : '—') + '</td>';
      html += '<td style="max-width:280px;font-size:12px;color:var(--muted);">' + esc(x.preview) + '</td>';
      html += '</tr>';
      return html;
    }).join('');
    $('#knowledge-list').innerHTML =
      '<div style="margin-bottom:12px;display:flex;gap:6px;flex-wrap:wrap;">' + summary + '</div>' +
      '<table><thead><tr><th>Чанк</th><th>Тип</th><th>Файл</th><th>Эмбеддинг</th><th>Прайс</th><th>Превью</th></tr></thead><tbody>' +
      rows + '</tbody></table>';
  } catch (e) { console.error(e); }
}

async function loadIntegrations() {
  try {
    const r = await fetch('/api/integrations/status');
    if (!r.ok) return;
    const d = await r.json();
    const smtpBadge = d.smtp.configured
      ? '<span class="badge green">configured</span> ' + esc(d.smtp.host) + ':' + d.smtp.port
      : '<span class="badge yellow">not configured (mock)</span>';
    const n8nBadge = d.n8n.configured
      ? '<span class="badge green">configured</span> <span class="mono">' + esc(d.n8n.url) + '</span>'
      : '<span class="badge yellow">not configured (mock)</span>';
    let html = '<div class="form-card"><div class="kv">';
    html += '<dt>SMTP</dt><dd>' + smtpBadge + '</dd>';
    html += '<dt>n8n webhook</dt><dd>' + n8nBadge + '</dd>';
    html += '<dt>Email менеджера</dt><dd>' + esc(d.salesEmail) + '</dd>';
    html += '<dt>Public URL</dt><dd class="mono">' + esc(d.publicUrl) + '</dd>';
    html += '</div></div>';
    $('#integrations-status').innerHTML = html;

    const items = d.recentOutbox || [];
    if (!items.length) {
      $('#outbox-table').innerHTML = '<div class="empty"><div class="empty-icon">📭</div><div>Outbox пуст</div></div>';
      return;
    }
    const rows = items.map((o) => {
      const badge = o.status === 'sent' ? 'green' : o.status === 'failed' ? 'red' : 'yellow';
      let html = '<tr>';
      html += '<td class="mono">' + esc(fmtTime(o.createdAt)) + '</td>';
      html += '<td>' + esc(o.type) + '</td>';
      html += '<td><span class="badge ' + badge + '">' + esc(o.status) + '</span></td>';
      html += '<td>' + o.attempts + '</td>';
      html += '<td class="mono">' + esc(o.leadId ? String(o.leadId).slice(0, 8) : '—') + '</td>';
      html += '<td style="font-size:12px;color:var(--red);">' + esc(o.lastError || '') + '</td>';
      html += '</tr>';
      return html;
    }).join('');
    $('#outbox-table').innerHTML = '<table><thead><tr><th>Время</th><th>Тип</th><th>Статус</th><th>Попытки</th><th>Lead</th><th>Ошибка</th></tr></thead><tbody>' + rows + '</tbody></table>';
  } catch (e) { console.error(e); }
}

async function loadUsers() {
  try {
    const r = await fetch('/api/users');
    if (!r.ok) return;
    const d = await r.json();
    const items = d.users || [];
    const rows = items.map((u) => {
      let html = '<tr>';
      html += '<td>' + esc(u.email) + '</td>';
      html += '<td><span class="badge">' + esc(u.role) + '</span></td>';
      html += '<td class="mono">' + esc(fmtTime(u.createdAt)) + '</td>';
      html += '<td><button class="btn btn-danger" data-del-user="' + esc(u.id) + '" style="padding:4px 10px;font-size:12px;">Удалить</button></td>';
      html += '</tr>';
      return html;
    }).join('');
    $('#users-table').innerHTML = '<table><thead><tr><th>Email</th><th>Роль</th><th>Создан</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>';
    $$('[data-del-user]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Удалить пользователя?')) return;
        await fetch('/api/users/' + btn.dataset.delUser, { method: 'DELETE' });
        await loadUsers();
        toast('Пользователь удалён');
      });
    });
  } catch (e) { console.error(e); }
}

function render() {
  const leads = state.leads;
  const approval = leads.filter((l) => l.status === 'needs_review');
  const crm = leads.filter((l) => ['crm_synced', 'notified'].includes(l.status));
  $('#count-queue').textContent = leads.length;
  $('#count-approval').textContent = approval.length;
  $('#count-crm').textContent = crm.length;
  renderGrid($('#queue-grid'), leads, 'Пока нет заявок');
  renderGrid($('#approval-grid'), approval, 'Очередь согласования пуста');
  renderGrid($('#crm-grid'), crm, 'Пока нет сделок в CRM');
  $$('.lead-card').forEach((el) => {
    el.addEventListener('click', () => openLead(el.dataset.leadId));
  });
}

async function openLead(id) {
  state.currentLeadId = id;
  try {
    const r = await fetch('/api/leads/' + id);
    if (!r.ok) return toast('Лид не найден', true);
    const d = await r.json();
    renderModal(d);
  } catch (e) { toast('Ошибка', true); console.error(e); }
}

function renderModal(d) {
  const l = d.lead;
  const f = d.fields || {};
  const p = d.proposal;
  const title = f.companyName || 'Без названия';
  $('#modal-title').textContent = title;
  $('#modal-subtitle').textContent = 'ID: ' + String(l.id).slice(0, 8) + ' · ' + (l.status || '');
  const reasons = (l.scoreReasons && l.scoreReasons.reasons) || [];
  const explanation = (l.scoreReasons && l.scoreReasons.explanation) || '';
  const risks = (l.scoreReasons && l.scoreReasons.risks) || [];

  let html = '';
  html += '<div class="section-title">Оценка</div>';
  html += '<div class="kv">';
  html += '<dt>Score</dt><dd><span class="badge ' + scoreClass(l.score) + '">' + (l.score == null ? '—' : l.score) + '</span> ' + priorityBadge(l.priority) + '</dd>';
  html += '<dt>Сегмент</dt><dd>' + esc(l.segment || '—') + '</dd>';
  if (explanation) html += '<dt>Пояснение</dt><dd>' + esc(explanation) + '</dd>';
  if (reasons.length) html += '<dt>Причины</dt><dd>' + esc(reasons.join(', ')) + '</dd>';
  if (risks.length) html += '<dt>Риски</dt><dd>' + esc(risks.join(', ')) + '</dd>';
  html += '</div>';

  if (p) {
    html += '<div class="section-title">Коммерческое предложение</div>';
    html += '<div class="kv">';
    html += '<dt>Номер</dt><dd class="mono">' + esc(p.number) + '</dd>';
    const itemsHtml = (p.items || []).map((i) =>
      esc(i.name) + ' × ' + i.qty + ' = ' + esc(fmtMoney(i.sum))
    ).join('<br>');
    html += '<dt>Позиции</dt><dd>' + itemsHtml + '</dd>';
    html += '<dt>Подытог</dt><dd>' + esc(fmtMoney(p.subtotal)) + '</dd>';
    html += '<dt>Скидка</dt><dd>−' + esc(fmtMoney(p.discount)) + '</dd>';
    html += '<dt>НДС 20%</dt><dd>' + esc(fmtMoney(p.vat)) + '</dd>';
    html += '<dt>Итого</dt><dd><strong>' + esc(fmtMoney(p.total)) + '</strong></dd>';
    html += '</div>';
    html += '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;">';
    html += '<a class="btn" target="_blank" href="/api/proposals/' + esc(p.id) + '/html">HTML ↗</a>';
    html += '<a class="btn btn-primary" target="_blank" href="/api/proposals/' + esc(p.id) + '/pdf">Скачать PDF ↓</a>';
    html += '</div>';
    const srcs = p.sources || [];
    if (srcs.length) {
      html += '<div class="section-title">RAG источники</div>';
      html += '<ul class="reason-list">';
      for (const s of srcs.slice(0, 6)) {
        html += '<li><strong>' + esc(s.title) + '</strong> <span class="mono">(' +
          esc(s.docType) + ', ' + Number(s.score).toFixed(2) + ', ' + esc(s.source) + ')</span><br>' +
          '<span style="font-size:12px;color:var(--muted);">' + esc(s.excerpt || '') + '</span></li>';
      }
      html += '</ul>';
    }
  }

  html += '<div class="section-title">Извлечённые поля</div>';
  html += '<div class="kv">';
  html += '<dt>Компания</dt><dd>' + esc(f.companyName || '—') + '</dd>';
  html += '<dt>Контакт</dt><dd>' + esc(f.contactName || '—') + '</dd>';
  html += '<dt>Email</dt><dd>' + esc(f.contactEmail || '—') + '</dd>';
  html += '<dt>Телефон</dt><dd>' + esc(f.contactPhone || '—') + '</dd>';
  html += '<dt>Бюджет</dt><dd>' + (f.budget != null ? esc(fmtMoney(f.budget)) : '—') + '</dd>';
  html += '<dt>Срочность</dt><dd>' + esc(f.urgency || '—') + '</dd>';
  html += '<dt>ИНН</dt><dd>' + esc(f.inn || '—') + '</dd>';
  html += '<dt>Задача</dt><dd>' + esc(f.needText || '—') + '</dd>';
  if (f.missing && f.missing.length) html += '<dt>Пропущено</dt><dd>' + esc(f.missing.join(', ')) + '</dd>';
  html += '</div>';

  if (d.approval) {
    html += '<div class="section-title">Согласование</div>';
    html += '<div class="kv">';
    html += '<dt>Причина</dt><dd>' + esc(d.approval.reason) + '</dd>';
    html += '<dt>Решение</dt><dd>' + esc(d.approval.decision || 'ожидает') + '</dd>';
    if (d.approval.decidedBy) html += '<dt>Кто</dt><dd>' + esc(d.approval.decidedBy) + '</dd>';
    html += '</div>';
  }

  if (d.deal) {
    html += '<div class="section-title">Сделка в CRM</div>';
    html += '<div class="kv">';
    html += '<dt>Название</dt><dd>' + esc(d.deal.title) + '</dd>';
    html += '<dt>Сумма</dt><dd>' + esc(fmtMoney(d.deal.amount)) + '</dd>';
    html += '<dt>Внешний ID</dt><dd class="mono">' + esc(d.deal.externalId || '—') + '</dd>';
    html += '</div>';
  }

  const outboxRows = d.outbox || [];
  if (outboxRows.length) {
    html += '<div class="section-title">Доставка (outbox)</div>';
    html += '<ul class="reason-list">';
    for (const o of outboxRows) {
      const color = o.status === 'sent' ? 'green' : o.status === 'failed' ? 'red' : 'yellow';
      html += '<li><span class="badge ' + color + '">' + esc(o.status) + '</span> ' +
        esc(o.type) + (o.attempts ? ' · попыток: ' + o.attempts : '') +
        (o.lastError ? ' · <span style="color:var(--red);">' + esc(o.lastError) + '</span>' : '') + '</li>';
    }
    html += '</ul>';
  }

  const audit = d.audit || [];
  if (audit.length) {
    html += '<div class="section-title">Таймлайн аудита</div>';
    html += '<ul class="reason-list">';
    for (const a of audit.slice(0, 12)) {
      html += '<li><span class="mono">' + esc(fmtTime(a.createdAt)) + '</span> · ' +
        esc(a.actor) + ' · <strong>' + esc(a.action) + '</strong>' +
        (a.durationMs != null ? ' (' + a.durationMs + ' ms)' : '') + '</li>';
    }
    html += '</ul>';
  }

  $('#modal-body').innerHTML = html;

  const footer = $('#modal-footer');
  let buttons = '';
  if (canApprove() && l.status === 'needs_review' && d.approval && !d.approval.decision) {
    buttons += '<button class="btn btn-success" data-action="approve">Одобрить</button>';
    buttons += '<button class="btn btn-danger" data-action="reject">Отклонить</button>';
  }
  if (canApprove() && !['crm_synced', 'notified'].includes(l.status)) {
    buttons += '<button class="btn" data-action="retry">Перезапустить пайплайн</button>';
  }
  buttons += '<button class="btn" data-action="close">Закрыть</button>';
  footer.innerHTML = buttons;

  footer.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const action = btn.dataset.action;
      if (action === 'close') return closeModal();
      if (action === 'approve') {
        btn.disabled = true;
        await fetch('/api/approval/' + l.id + '/approve', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });
        toast('Одобрено → CRM + outbox (email + n8n)');
      } else if (action === 'reject') {
        btn.disabled = true;
        await fetch('/api/approval/' + l.id + '/reject', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });
        toast('Отклонено');
      } else if (action === 'retry') {
        btn.disabled = true;
        const resp = await fetch('/api/leads/' + l.id + '/retry', { method: 'POST' });
        if (resp.ok) { toast('Пайплайн перезапущен'); closeModal(); }
        else { toast('Не удалось перезапустить', true); btn.disabled = false; return; }
      }
      closeModal();
      await Promise.all([loadLeads(), loadMetrics()]);
    });
  });

  $('#modal-backdrop').classList.add('open');
}

function closeModal() {
  $('#modal-backdrop').classList.remove('open');
  state.currentLeadId = null;
}

$$('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    $$('.tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    const id = tab.dataset.tab;
    $$('.panel').forEach((p) => p.classList.remove('active'));
    const panel = $('#panel-' + id);
    if (panel) panel.classList.add('active');
    if (id === 'audit') loadAudit();
    if (id === 'knowledge') loadKnowledge();
    if (id === 'integrations') loadIntegrations();
    if (id === 'users') loadUsers();
  });
});

$('#refresh-queue').addEventListener('click', () => { loadLeads().then(() => loadMetrics()); });
$('#refresh-audit').addEventListener('click', loadAudit);
$('#refresh-knowledge').addEventListener('click', loadKnowledge);
$('#refresh-integrations') && $('#refresh-integrations').addEventListener('click', loadIntegrations);
$('#test-webhook') && $('#test-webhook').addEventListener('click', async () => {
  try {
    const r = await fetch('/api/integrations/test-webhook', { method: 'POST' });
    const d = await r.json();
    if (d.ok) toast('Webhook отправлен (HTTP ' + d.status + ')');
    else toast(d.error || 'Ошибка webhook', true);
  } catch (e) { toast('Ошибка сети', true); }
});

$('#reingest-knowledge').addEventListener('click', async () => {
  const btn = $('#reingest-knowledge');
  btn.disabled = true; btn.textContent = 'Индексируем...';
  try {
    const r = await fetch('/api/knowledge/ingest', { method: 'POST' });
    const d = await r.json();
    toast('Индексация: ' + d.ingested + ' chunks');
    await loadKnowledge();
    await loadHealth();
  } catch { toast('Ошибка индексации', true); }
  btn.disabled = false; btn.textContent = 'Переиндексировать';
});

$('#user-form') && $('#user-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const payload = { email: String(fd.get('email') || ''), password: String(fd.get('password') || ''), role: String(fd.get('role') || 'manager') };
  try {
    const r = await fetch('/api/users', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!r.ok) { const d = await r.json().catch(() => ({})); toast(d.error || 'Ошибка', true); return; }
    toast('Пользователь создан');
    e.target.reset();
    await loadUsers();
  } catch { toast('Ошибка сети', true); }
});

$('#modal-close').addEventListener('click', closeModal);
$('#modal-backdrop').addEventListener('click', (e) => { if (e.target === $('#modal-backdrop')) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

$('#user-pill').addEventListener('click', () => { if (confirm('Выйти из аккаунта?')) logout(); });

$('#lead-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const payload = {
    company: fd.get('company') || undefined,
    name: fd.get('name') || undefined,
    email: fd.get('email') || undefined,
    phone: fd.get('phone') || undefined,
    budget: fd.get('budget') ? Number(fd.get('budget')) : undefined,
    message: String(fd.get('message') || '')
  };
  try {
    const r = await fetch('/api/intake/form', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!r.ok) { toast('Ошибка отправки', true); return; }
    const d = await r.json();
    toast(d.dedup ? 'Дубликат (idempotency)' : 'Заявка отправлена в пайплайн');
    e.target.reset();
    $$('.tab').forEach((t) => t.classList.remove('active'));
    $$('.panel').forEach((p) => p.classList.remove('active'));
    document.querySelector('[data-tab="queue"]').classList.add('active');
    $('#panel-queue').classList.add('active');
    setTimeout(() => { loadLeads().then(() => loadMetrics()); }, 1500);
  } catch (err) { toast('Сеть недоступна', true); console.error(err); }
});

(async function init() {
  await loadMe();
  if (!state.user) return;
  await loadHealth();
  await loadLeads();
  await loadMetrics();
  setInterval(loadHealth, 30000);
})();
`;

// public/styles.css (add auth styles)
const existingStyles = fs.existsSync(path.join(ROOT, 'public/styles.css'))
  ? fs.readFileSync(path.join(ROOT, 'public/styles.css'), 'utf8')
  : '';
files['public/styles.css'] = existingStyles + String.raw`

/* Auth pages */
.auth-page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  background: linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #4f46e5 100%);
}
.auth-card {
  background: white;
  border-radius: 18px;
  padding: 32px 28px;
  max-width: 420px;
  width: 100%;
  box-shadow: 0 20px 60px rgba(0,0,0,.3);
}
.auth-brand { text-align: center; margin-bottom: 24px; }
.auth-brand .brand-logo {
  width: 48px; height: 48px; border-radius: 12px;
  background: linear-gradient(135deg, #1e1b4b, #4f46e5);
  color: white; display: inline-grid; place-items: center;
  font-weight: 700; font-size: 20px; margin-bottom: 12px;
}
.auth-brand h1 { margin: 0; font-size: 20px; }
.auth-brand p { margin: 4px 0 0; color: var(--muted); font-size: 13px; }
.auth-card form { display: flex; flex-direction: column; gap: 12px; }
.auth-error { color: var(--red); font-size: 13px; min-height: 18px; margin-top: 8px; }
.auth-hint { margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--border); font-size: 12px; color: var(--muted); }
.auth-hint p { margin: 4px 0; }
.auth-hint code { background: var(--gray-soft); padding: 1px 6px; border-radius: 4px; font-size: 11px; color: #475569; }
`;

// n8n workflow: approved-to-sheets.json
files['n8n/workflows/approved-to-sheets.json'] = JSON.stringify({
  name: 'approved-to-sheets',
  nodes: [
    {
      parameters: {
        httpMethod: 'POST',
        path: 'lead-approved',
        responseMode: 'onReceived',
        options: {}
      },
      id: 'wh1',
      name: 'Webhook',
      type: 'n8n-nodes-base.webhook',
      typeVersion: 2,
      position: [0, 0]
    },
    {
      parameters: {
        operation: 'append',
        documentId: 'YOUR_GOOGLE_SHEET_ID_HERE',
        sheetName: 'Sheet1',
        columns: {
          mappingMode: 'defineBelow',
          value: {
            'Дата': '={{ $json.decidedAt }}',
            'Компания': '={{ $json.company }}',
            'Email': '={{ $json.contactEmail }}',
            'Сумма': '={{ $json.total }}',
            'КП': '={{ $json.proposalNumber }}',
            'Менеджер': '={{ $json.manager }}'
          }
        }
      },
      id: 'gs1',
      name: 'Google Sheets',
      type: 'n8n-nodes-base.googleSheets',
      typeVersion: 4.5,
      position: [260, 0]
    }
  ],
  connections: {
    'Webhook': { 'main': [[{ 'node': 'Google Sheets', 'type': 'main', 'index': 0 }]] }
  },
  active: false,
  settings: {}
}, null, 2) + '\n';

// docker-compose.yml (array join — has ${})
files['docker-compose.yml'] = [
  "services:",
  "  db:",
  "    image: pgvector/pgvector:pg16",
  "    environment:",
  "      POSTGRES_USER: bissness",
  "      POSTGRES_PASSWORD: bissness",
  "      POSTGRES_DB: bissness",
  "    ports:",
  "      - \"5432:5432\"",
  "    volumes:",
  "      - pgdata:/var/lib/postgresql/data",
  "    healthcheck:",
  "      test: [\"CMD-SHELL\", \"pg_isready -U bissness\"]",
  "      interval: 5s",
  "      timeout: 3s",
  "      retries: 10",
  "",
  "  mailhog:",
  "    image: mailhog/mailhog:latest",
  "    ports:",
  "      - \"1025:1025\"",
  "      - \"8025:8025\"",
  "",
  "  app:",
  "    build: .",
  "    depends_on:",
  "      db:",
  "        condition: service_healthy",
  "      mailhog:",
  "        condition: service_started",
  "    environment:",
  "      PORT: 3001",
  "      PUBLIC_URL: ${PUBLIC_URL:-http://localhost:3001}",
  "      DATABASE_URL: postgres://bissness:bissness@db:5432/bissness",
  "      SESSION_SECRET: ${SESSION_SECRET:-dev-secret-change-me}",
  "      LLM_PROVIDER: ${LLM_PROVIDER:-ollama}",
  "      LLM_BASE_URL: ${LLM_BASE_URL:-http://host.docker.internal:11434/v1}",
  "      LLM_API_KEY: ${LLM_API_KEY:-ollama}",
  "      LLM_MODEL_EXTRACT: ${LLM_MODEL_EXTRACT:-qwen2.5:7b}",
  "      LLM_MODEL_SCORER: ${LLM_MODEL_SCORER:-qwen2.5:7b}",
  "      LLM_MODEL_PROPOSAL: ${LLM_MODEL_PROPOSAL:-qwen2.5:7b}",
  "      LLM_MODEL_EMBED: ${LLM_MODEL_EMBED:-bge-m3}",
  "      CRM_MODE: ${CRM_MODE:-mock}",
  "      SMTP_HOST: mailhog",
  "      SMTP_PORT: 1025",
  "      SMTP_SECURE: false",
  "      MAIL_FROM: noreply@bissness.local",
  "      SALES_EMAIL: sales@bissness.local",
  "      N8N_APPROVED_WEBHOOK_URL: ${N8N_APPROVED_WEBHOOK_URL:-}",
  "      TELEGRAM_BOT_TOKEN: ${TELEGRAM_BOT_TOKEN:-}",
  "      TELEGRAM_CHAT_ID: ${TELEGRAM_CHAT_ID:-}",
  "    ports:",
  "      - \"3001:3001\"",
  "    extra_hosts:",
  "      - \"host.docker.internal:host-gateway\"",
  "",
  "  n8n:",
  "    image: n8nio/n8n:latest",
  "    profiles: [\"n8n\"]",
  "    ports:",
  "      - \"5678:5678\"",
  "    environment:",
  "      N8N_BASIC_AUTH_ACTIVE: \"true\"",
  "      N8N_BASIC_AUTH_USER: admin",
  "      N8N_BASIC_AUTH_PASSWORD: admin",
  "    volumes:",
  "      - n8ndata:/home/node/.n8n",
  "",
  "volumes:",
  "  pgdata:",
  "  n8ndata:",
  ""
].join('\n');

// docs/integrations.md
files['docs/integrations.md'] = String.raw`# Интеграции: SMTP, n8n, Google Sheets

## SMTP (email-доставка)

**Dev (Mailhog в docker-compose):**
- ` + '`docker compose up -d mailhog`' + String.raw` — поднимет SMTP на 1025 и веб-интерфейс на http://localhost:8025
- В ` + '`.env`' + String.raw`: ` + '`SMTP_HOST=localhost SMTP_PORT=1025 SMTP_SECURE=false`' + String.raw`
- В почте Mailhog смотри входящие: письма клиенту и менеджеру с PDF КП во вложении

**Prod (реальный SMTP):**
- Укажи ` + '`SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS`' + String.raw` своего провайдера
- ` + '`MAIL_FROM`' + String.raw` и ` + '`SALES_EMAIL`' + String.raw` — от кого и кому слать

## n8n + Google Sheets

**Запуск n8n:**
` + '```bash' + String.raw`
docker compose --profile n8n up -d
# http://localhost:5678 (логин: admin / admin)
` + '```' + String.raw`

**Импорт workflow:**
1. Открой http://localhost:5678 → «Workflows» → «Import from file»
2. Выбери ` + '`n8n/workflows/approved-to-sheets.json`' + String.raw`
3. Открой ноду «Google Sheets», настрой Credentials (Service Account JSON из Google Cloud):
   - https://console.cloud.google.com → APIs & Services → Enable Google Sheets API
   - Create Service Account → Create Key → JSON
   - Поделись своей таблицей с email сервис-аккаунта (права «Редактор»)
4. Замени ` + '`YOUR_GOOGLE_SHEET_ID_HERE`' + String.raw` на ID своей таблицы (из URL: ` + '`docs.google.com/spreadsheets/d/<ID>/edit`' + String.raw`)
5. Включи workflow (тумблер справа сверху) → он получит Production URL вида:
   ` + '`http://localhost:5678/webhook/lead-approved`' + String.raw`
6. Пропиши этот URL в ` + '`.env`' + String.raw`:
   ` + '`N8N_APPROVED_WEBHOOK_URL=http://localhost:5678/webhook/lead-approved`' + String.raw`
7. Перезапусти приложение (` + '`npm run dev`' + String.raw` или ` + '`docker compose restart app`' + String.raw`)

**Что происходит при approve:**
1. Приложение создаёт CRM-сделку + 3 outbox-записи (email менеджеру, email клиенту, n8n_webhook)
2. Воркер каждые 5 сек разбирает outbox
3. n8n получает POST с payload: ` + '`{ leadId, company, contactEmail, total, proposalNumber, manager, decidedAt }`' + String.raw`
4. n8n добавляет строку в Google Sheets

**Проверка:** в UI → «Интеграции» → кнопка «Тестовый n8n webhook» → в таблице должна появиться тестовая строка.

## Роли и доступ

| Роль | Логин | Что может |
|---|---|---|
| ` + '`admin`' + String.raw` | admin@local / admin | Всё + вкладки «Интеграции» и «Пользователи» |
| ` + '`manager`' + String.raw` | manager@local / manager | Очередь, согласование (approve/reject), КП, retry, «+ Заявка» |
| ` + '`viewer`' + String.raw` | viewer@local / viewer | Только просмотр (очередь, CRM, аудит, база знаний) |

**Публичная форма:** ` + '`/intake`' + String.raw` — без авторизации, для клиентов.
`;

// README.md
files['README.md'] = String.raw`# AI Ops Cockpit — Stage 4

Демо-приложение «AI-операционист Lead-to-Cash»: публичная форма → извлечение → скоринг → RAG → КП (HTML+PDF) → согласование (роли) → CRM → outbox → SMTP/n8n/Sheets → аудит и метрики.

## Быстрый старт

` + '```bash' + String.raw`
ollama pull bge-m3
npm install
npm run reset     # сбрасывает PGlite, создаёт 3 юзеров, индексирует KB, прогоняет 8 лидов
npm run dev       # http://localhost:3001
` + '```' + String.raw`

**Логины:**
- ` + '`admin@local / admin`' + String.raw` — все вкладки
- ` + '`manager@local / manager`' + String.raw` — очередь, согласование
- ` + '`viewer@local / viewer`' + String.raw` — только просмотр
- Публичная форма: http://localhost:3001/intake

## Production (Docker Compose)

` + '```bash' + String.raw`
docker compose up -d --build
docker compose up -d mailhog               # SMTP-приёмник для dev (веб: :8025)
docker compose --profile n8n up -d         # n8n (веб: :5678)
` + '```' + String.raw`

Подробности по интеграциям — в ` + '`docs/integrations.md`' + String.raw`.

## Ключевые эндпоинты

- ` + '`POST /api/auth/login`' + String.raw`, ` + '`POST /api/auth/logout`' + String.raw`, ` + '`GET /api/auth/me`' + String.raw`
- ` + '`GET /api/users`' + String.raw`, ` + '`POST /api/users`' + String.raw`, ` + '`DELETE /api/users/:id`' + String.raw` (admin)
- ` + '`GET /api/integrations/status`' + String.raw`, ` + '`POST /api/integrations/test-webhook`' + String.raw` (admin)
- ` + '`GET /api/outbox`' + String.raw` (manager/admin)
- ` + '`POST /api/intake/form`' + String.raw` — публичный (клиент)
- Остальные API — по ролям (см. ` + '`docs/integrations.md`' + String.raw`)

## Outbox

При approve создаются 3 записи:
- ` + '`email_manager`' + String.raw` — письмо менеджеру с PDF КП
- ` + '`email_client`' + String.raw` — письмо клиенту с PDF КП
- ` + '`n8n_webhook`' + String.raw` — POST в n8n (Google Sheets)

Воркер каждые 5 сек разбирает ` + '`queued`' + String.raw`, ретраит до 5 попыток, статус виден в UI (карточка лида + вкладка «Интеграции»).

## Guardrails

- Числа — кодом, LLM — текст
- Structured output + zod + retry
- Human-in-the-loop: score<70, missing critical, confidence<0.7, total>500k
- Идемпотентность, аудит с маскировкой PII
- Ролевой доступ на API (не только UI)
`;

// ── write ─────────────────────────────────────────────────────
const stats = { created: [], overwritten: [] };
for (const [rel, content] of Object.entries(files)) {
  const abs = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (fs.existsSync(abs)) {
    const bak = path.join(backupDir, rel);
    fs.mkdirSync(path.dirname(bak), { recursive: true });
    fs.copyFileSync(abs, bak);
    stats.overwritten.push(rel);
    console.log('↻  ' + rel);
  } else {
    stats.created.push(rel);
    console.log('✓  ' + rel);
  }
  fs.writeFileSync(abs, content, 'utf8');
}

console.log('');
console.log('📊 Stage 4: создано ' + stats.created.length + ', перезаписано ' + stats.overwritten.length);
console.log('💾 Бэкап: ' + backupDir);
console.log('');
console.log('🚀 Дальше:');
console.log('   cd ' + ROOT);
console.log('   npm install        # добавились @fastify/cookie, nodemailer, @types/*');
console.log('   npm run reset      # PGlite сброс + 3 юзера + KB + 8 лидов');
console.log('   npm run dev        # http://localhost:3001');
console.log('');
console.log('🔑 Логины:');
console.log('   admin@local / admin       — всё + Интеграции + Пользователи');
console.log('   manager@local / manager   — очередь, согласование, КП');
console.log('   viewer@local / viewer     — только просмотр');
console.log('');
console.log('📋 Публичная форма: http://localhost:3001/intake');
console.log('');
console.log('📧 SMTP (dev): docker compose up -d mailhog → http://localhost:8025');
console.log('🔗 n8n: docker compose --profile n8n up -d → http://localhost:5678 (admin/admin)');
console.log('   Импортируй n8n/workflows/approved-to-sheets.json и настрой Google Sheets creds');
console.log('   Пропиши N8N_APPROVED_WEBHOOK_URL в .env');