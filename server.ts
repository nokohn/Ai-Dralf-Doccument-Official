import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { z } from 'zod';
import { requireAuth, requireBootstrappedAdmin } from './server/authMiddleware.ts';
import {
  ALLOWED_GEMINI_MODELS,
  generateOfficialDraft,
  getConfiguredModel,
  refineOfficialDocument,
  setConfiguredModel,
} from './server/geminiService.ts';

const PORT = Number(process.env.PORT || 3000);
const SIGNING_SECRET = process.env.DOCUMENT_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

const draftSchema = z.object({
  docType: z.enum(['official_letter', 'proposal', 'memo', 'decision', 'report', 'contract']),
  language: z.enum(['lo', 'en', 'bilingual']),
  department: z.string().min(1).max(120),
  recipient: z.string().max(250).default(''),
  subject: z.string().min(2).max(300),
  keyPoints: z.string().min(5).max(8000),
  tone: z.enum(['formal', 'executive', 'urgent']).default('formal'),
  modelOverride: z.string().max(64).optional(),
});

const refineSchema = z.object({
  action: z.enum([
    'polish_formal',
    'shorten',
    'expand',
    'translate_en',
    'translate_lo',
    'summarize',
    'compliance_check',
  ]),
  contentHtml: z.string().min(1).max(120000),
  language: z.enum(['lo', 'en', 'bilingual']).default('lo'),
});

const signHashSchema = z.object({
  documentId: z.string().min(1).max(128),
  docNumber: z.string().min(1).max(64),
  title: z.string().min(1).max(300),
  contentHtml: z.string().min(1).max(120000),
});

const aiConfigSchema = z.object({
  model: z.enum(ALLOWED_GEMINI_MODELS),
});

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      organization: 'Lao Holding State Enterprise (LHSE)',
      timezone: 'Asia/Vientiane',
      aiModel: getConfiguredModel(),
    });
  });

  app.get('/api/config/ai', requireAuth, (_req: Request, res: Response) => {
    res.json({
      activeModel: getConfiguredModel(),
      supportedModels: ALLOWED_GEMINI_MODELS,
    });
  });

  app.patch('/api/config/ai', requireAuth, requireBootstrappedAdmin, (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = aiConfigSchema.parse(req.body);
      const updated = setConfiguredModel(parsed.model);
      res.json({ activeModel: updated, supportedModels: ALLOWED_GEMINI_MODELS });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/ai/draft', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = draftSchema.parse(req.body);
      const result = await generateOfficialDraft({
        docType: input.docType,
        language: input.language,
        department: input.department,
        recipient: input.recipient,
        subject: input.subject,
        keyPoints: input.keyPoints,
        tone: input.tone,
        modelOverride: input.modelOverride,
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/ai/refine', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = refineSchema.parse(req.body);
      const result = await refineOfficialDocument({
        action: input.action,
        contentHtml: input.contentHtml,
        language: input.language,
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/documents/sign-hash', requireAuth, (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = signHashSchema.parse(req.body);
      const signedAt = new Date().toLocaleString('en-GB', {
        timeZone: 'Asia/Vientiane',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      const contentDigest = crypto
        .createHash('sha256')
        .update(`${input.documentId}|${input.docNumber}|${input.title}|${input.contentHtml}`)
        .digest('hex');
      const signatureHash = crypto
        .createHmac('sha256', SIGNING_SECRET)
        .update(`${contentDigest}|${req.user?.uid}|${signedAt}`)
        .digest('hex');
      const qrVerifyToken = `LHSE-VRF-${signatureHash.slice(0, 16).toUpperCase()}`;

      res.json({
        signatureHash: `SHA256:${signatureHash}`,
        signedAt,
        qrVerifyToken,
        signerUid: req.user?.uid,
      });
    } catch (error) {
      next(error);
    }
  });

  // Centralized error handling middleware
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof z.ZodError) {
      res.status(400).json({
        error: 'Validation failed',
        details: err.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
      });
      return;
    }

    const message = err instanceof Error ? err.message : 'Internal server error';
    const statusCode =
      message.includes('GEMINI_API_KEY') || message.includes('PERMISSION_DENIED')
        ? 503
        : 500;
    res.status(statusCode).json({ error: message });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LHSE Smart Document AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
