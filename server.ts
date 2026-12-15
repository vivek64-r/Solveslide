import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import mammoth from 'mammoth';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  DEFAULT_PLATFORM_CONFIG,
  estimatePresentationCredits,
  estimateQuestionCredits,
} from './src/data/platformConfig.ts';
import {
  aiUsageLogs,
  cloneTemplateFromImageWithAi,
  extractDocumentWithOcr,
  failedAiJobs,
  generatePresentationSpecsWithAi,
  generateQuestionsWithAi,
  getActiveAiModel,
  runAiChatAssistant,
  setActiveAiModel,
  transformSingleSlideWithAi,
} from './src/server/aiEngine.ts';
import { requireAdmin, requireAuth, type AuthRequest } from './src/server/auth.ts';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));

// Security headers (iframe-safe: never set X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Simple per-user rate limiter & concurrency guard (prevents concurrent credit abuse)
const rateBucket = new Map<string, { count: number; resetAt: number }>();
const activeJobsByUser = new Set<string>();
const processedIdempotencyKeys = new Map<string, unknown>();

function enforceRateLimit(uid: string, limitPerMin = 30): boolean {
  const now = Date.now();
  const entry = rateBucket.get(uid);
  if (!entry || entry.resetAt < now) {
    rateBucket.set(uid, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= limitPerMin) return false;
  entry.count++;
  return true;
}

// File upload validator (15MB max, strictly allowlisted extensions & MIME types)
const ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Allowed: PDF, JPG, PNG, WEBP, DOCX, TXT.'));
    }
  },
});

// Health & public config check (never exposes secrets)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    aiModel: getActiveAiModel(),
    paymentGateways: {
      razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
    },
    emailConfigured: Boolean(process.env.RESEND_API_KEY),
  });
});

// 1. AI Chat Assistant (Hindi / English / Hinglish)
const chatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(6000),
      }),
    )
    .min(1)
    .max(40),
  previousIntent: z.record(z.string(), z.unknown()).optional(),
});

app.post('/api/ai/chat', requireAuth, async (req: AuthRequest, res) => {
  const uid = req.user!.uid;
  if (!enforceRateLimit(uid, 40)) {
    res.status(429).json({ error: 'Rate limit exceeded. Please wait a minute before sending more requests.' });
    return;
  }
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat request payload.' });
    return;
  }
  try {
    const result = await runAiChatAssistant(uid, parsed.data.messages, parsed.data.previousIntent);
    res.json({
      ...result,
      creditCost: DEFAULT_PLATFORM_CONFIG.creditCosts.chatTurn,
    });
  } catch (error) {
    console.error('AI Chat error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'AI assistant failed to respond.',
    });
  }
});

// 2. Question Generation Engine
const questionGenSchema = z.object({
  idempotencyKey: z.string().max(128).optional(),
  mode: z.enum(['ai', 'upload', 'combined']),
  className: z.string().max(60).default('Class 10'),
  board: z.string().max(80).default('CBSE'),
  subject: z.string().min(1).max(120),
  chapter: z.string().min(1).max(160),
  topic: z.string().max(160).optional(),
  count: z.number().int().min(1).max(50),
  category: z.enum(['objective', 'subjective', 'mixed']),
  questionTypes: z.array(z.string().max(80)).min(1).max(10),
  difficulty: z.enum(['Easy', 'Medium', 'Hard', 'Mixed']),
  language: z.string().min(1).max(40),
  marksPerQuestion: z.number().min(0.5).max(20).default(1),
  includeAnswers: z.boolean().default(true),
  includeExplanations: z.boolean().default(true),
  includeMarkingScheme: z.boolean().default(false),
  uploadedText: z.string().max(150000).optional(),
  examPattern: z.string().max(120).optional(),
});

app.post('/api/ai/generate-questions', requireAuth, async (req: AuthRequest, res) => {
  const uid = req.user!.uid;
  if (!enforceRateLimit(uid, 20)) {
    res.status(429).json({ error: 'Too many generation requests. Please try again shortly.' });
    return;
  }
  const parsed = questionGenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid question generation parameters.' });
    return;
  }

  const idemKey = parsed.data.idempotencyKey ? `${uid}:${parsed.data.idempotencyKey}` : null;
  if (idemKey && processedIdempotencyKeys.has(idemKey)) {
    res.json(processedIdempotencyKeys.get(idemKey));
    return;
  }

  if (activeJobsByUser.has(uid)) {
    res.status(409).json({ error: 'Another AI generation job is already in progress for your account.' });
    return;
  }

  activeJobsByUser.add(uid);
  const creditCost = estimateQuestionCredits(parsed.data.count, parsed.data.category);

  try {
    const result = await generateQuestionsWithAi(uid, parsed.data);
    const payload = { ...result, creditCost };
    if (idemKey) {
      processedIdempotencyKeys.set(idemKey, payload);
      if (processedIdempotencyKeys.size > 500) processedIdempotencyKeys.clear();
    }
    res.json(payload);
  } catch (error) {
    console.error('Question generation error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Question generation failed. No credits were charged.',
      refunded: true,
    });
  } finally {
    activeJobsByUser.delete(uid);
  }
});

// 3. Presentation Generation Engine
const presentationGenSchema = z.object({
  idempotencyKey: z.string().max(128).optional(),
  topic: z.string().min(2).max(240),
  className: z.string().max(60).optional(),
  subject: z.string().max(120).optional(),
  language: z.string().min(1).max(40).default('English'),
  slideCount: z.number().int().min(4).max(25).default(10),
  audience: z.string().max(80).default('Students'),
  depth: z.enum(['Overview', 'Standard', 'Detailed']).default('Standard'),
  includeQuizSlides: z.boolean().default(true),
  sourceContent: z.string().max(150000).optional(),
});

app.post('/api/ai/generate-presentation', requireAuth, async (req: AuthRequest, res) => {
  const uid = req.user!.uid;
  if (!enforceRateLimit(uid, 15)) {
    res.status(429).json({ error: 'Too many presentation requests. Please wait a moment.' });
    return;
  }
  const parsed = presentationGenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid presentation generation parameters.' });
    return;
  }

  if (activeJobsByUser.has(uid)) {
    res.status(409).json({ error: 'Another AI generation job is currently running.' });
    return;
  }

  activeJobsByUser.add(uid);
  const creditCost = estimatePresentationCredits(parsed.data.slideCount);

  try {
    const result = await generatePresentationSpecsWithAi(uid, parsed.data);
    res.json({ ...result, creditCost });
  } catch (error) {
    console.error('Presentation generation error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Presentation generation failed. No credits were charged.',
      refunded: true,
    });
  } finally {
    activeJobsByUser.delete(uid);
  }
});

// 4. Single-Slide Transform / Regeneration Engine
const slideTransformSchema = z.object({
  slideTitle: z.string().max(200),
  currentTexts: z.array(z.string().max(4000)).min(1).max(20),
  action: z.enum(['rewrite', 'simplify', 'expand', 'translate_hindi', 'translate_english', 'speaker_notes']),
  customInstruction: z.string().max(500).optional(),
});

app.post('/api/ai/regenerate-slide', requireAuth, async (req: AuthRequest, res) => {
  const uid = req.user!.uid;
  if (!enforceRateLimit(uid, 30)) {
    res.status(429).json({ error: 'Rate limit exceeded.' });
    return;
  }
  const parsed = slideTransformSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid slide transform payload.' });
    return;
  }
  try {
    const result = await transformSingleSlideWithAi(
      uid,
      parsed.data.slideTitle,
      parsed.data.currentTexts,
      parsed.data.action,
      parsed.data.customInstruction,
    );
    res.json({
      ...result,
      creditCost: DEFAULT_PLATFORM_CONFIG.creditCosts.regenerateSlide,
    });
  } catch (error) {
    console.error('Slide regenerate error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Failed to update slide.',
      refunded: true,
    });
  }
});

// 5. Document Upload & Extraction (PDF, JPG, PNG, WEBP, DOCX, TXT)
app.post('/api/documents/extract', requireAuth, upload.single('file'), async (req: AuthRequest, res) => {
  const uid = req.user!.uid;
  if (!enforceRateLimit(uid, 15)) {
    res.status(429).json({ error: 'Too many document uploads. Please wait a minute.' });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'No valid document file uploaded.' });
    return;
  }

  const { originalname, mimetype, buffer, size } = req.file;
  try {
    if (mimetype === 'text/plain') {
      const text = buffer.toString('utf-8');
      res.json({
        fileName: originalname,
        mimeType: mimetype,
        sizeBytes: size,
        pageCount: Math.max(1, Math.ceil(text.length / 2500)),
        extractedText: text,
        uncertainSegments: [],
        ocrUsed: false,
        status: 'processed',
        creditCost: 0,
      });
      return;
    }

    if (mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      const docResult = await mammoth.extractRawText({ buffer });
      const text = docResult.value.trim();
      res.json({
        fileName: originalname,
        mimeType: mimetype,
        sizeBytes: size,
        pageCount: Math.max(1, Math.ceil(text.length / 2500)),
        extractedText: text,
        uncertainSegments: [],
        ocrUsed: false,
        status: 'processed',
        creditCost: 1,
      });
      return;
    }

    // PDF and Images (JPG, PNG, WEBP) processed via Gemini Multimodal OCR Engine
    const base64Data = buffer.toString('base64');
    const ocrResult = await extractDocumentWithOcr(uid, base64Data, mimetype, originalname);
    res.json({
      fileName: originalname,
      mimeType: mimetype,
      sizeBytes: size,
      pageCount: ocrResult.pageCount || 1,
      extractedText: ocrResult.extractedText,
      uncertainSegments: ocrResult.uncertainSegments || [],
      ocrUsed: true,
      status: ocrResult.uncertainSegments.length > 0 ? 'review_needed' : 'processed',
      creditCost: Math.max(1, ocrResult.pageCount || 1),
    });
  } catch (error) {
    console.error('Document extraction error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Document extraction failed.',
    });
  }
});

// 5b. Example Slide Image -> Auto Custom Template Cloner
app.post('/api/ai/clone-template-from-image', requireAuth, upload.single('file'), async (req: AuthRequest, res) => {
  const uid = req.user!.uid;
  if (!enforceRateLimit(uid, 15)) {
    res.status(429).json({ error: 'Too many requests. Please wait a minute.' });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'Please upload an example slide image (JPG, PNG, or WEBP).' });
    return;
  }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(req.file.mimetype)) {
    res.status(400).json({ error: 'Only JPG, PNG, or WEBP slide screenshots are supported.' });
    return;
  }
  try {
    const base64Data = req.file.buffer.toString('base64');
    const cloned = await cloneTemplateFromImageWithAi(uid, base64Data, req.file.mimetype);
    res.json(cloned);
  } catch (error) {
    console.error('Template clone error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Could not analyze example slide image.',
    });
  }
});

// 6. Payment Gateway Integration Structure (Honest — NEVER fakes payment success)
app.post('/api/billing/create-checkout', requireAuth, (req: AuthRequest, res) => {
  const { planId, billingCycle } = req.body as { planId?: string; billingCycle?: string };
  const hasRazorpay = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  const hasStripe = Boolean(process.env.STRIPE_SECRET_KEY);

  if (!hasRazorpay && !hasStripe) {
    res.status(503).json({
      configured: false,
      error:
        'Live payment gateway is not connected yet. Configure RAZORPAY_KEY_ID + RAZORPAY_KEY_SECRET (or STRIPE_SECRET_KEY) in server environment secrets to enable live checkout.',
      requiredCredentials: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'],
      requestedPlan: planId || 'plus',
      billingCycle: billingCycle || 'monthly',
    });
    return;
  }

  res.status(501).json({
    configured: true,
    error: 'Connect your live Razorpay/Stripe SDK checkout session handler to complete checkout.',
  });
});

app.post('/api/billing/webhook/razorpay', (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    res.status(503).json({ error: 'Webhook secret not configured.' });
    return;
  }
  const signature = req.headers['x-razorpay-signature'];
  if (typeof signature !== 'string') {
    res.status(400).json({ error: 'Missing webhook signature.' });
    return;
  }
  const expected = crypto
    .createHmac('sha256', secret)
    .update(JSON.stringify(req.body))
    .digest('hex');
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    res.status(401).json({ error: 'Invalid webhook signature.' });
    return;
  }
  res.json({ received: true });
});

// 7. Admin Server Telemetry & AI Configuration
app.get('/api/admin/telemetry', requireAuth, requireAdmin, (_req, res) => {
  res.json({
    activeModel: getActiveAiModel(),
    usageLogs: aiUsageLogs.slice(0, 100),
    failedJobs: failedAiJobs.slice(0, 50),
    gateways: {
      razorpay: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      stripe: Boolean(process.env.STRIPE_SECRET_KEY),
      email: Boolean(process.env.RESEND_API_KEY),
    },
  });
});

app.post('/api/admin/ai-model', requireAuth, requireAdmin, (req, res) => {
  const { model } = req.body as { model?: string };
  if (!model || !['gemini-4-hydrogen', 'gemini-3.5-flash-lite'].includes(model)) {
    res.status(400).json({ error: 'Invalid AI model selection.' });
    return;
  }
  setActiveAiModel(model);
  res.json({ activeModel: getActiveAiModel() });
});

// Error handler for Multer / JSON errors
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const message = err instanceof Error ? err.message : 'Server error';
  res.status(400).json({ error: message });
});

async function startServer() {
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`VidyaDeck server running on http://0.0.0.0:${port}`);
  });
}

void startServer();
