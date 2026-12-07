import { GoogleGenAI, Type, ThinkingLevel, type GenerateContentResponse } from '@google/genai';

export const ALLOWED_GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
] as const;

export type SupportedGeminiModel = (typeof ALLOWED_GEMINI_MODELS)[number];

let configuredModel: SupportedGeminiModel = ALLOWED_GEMINI_MODELS.includes(
  (process.env.GEMINI_MODEL || '') as SupportedGeminiModel
)
  ? (process.env.GEMINI_MODEL as SupportedGeminiModel)
  : 'gemini-4-hydrogen';

export function getConfiguredModel(): SupportedGeminiModel {
  return configuredModel;
}

export function setConfiguredModel(model: string): SupportedGeminiModel {
  if (!ALLOWED_GEMINI_MODELS.includes(model as SupportedGeminiModel)) {
    throw new Error(`Unsupported Gemini model: ${model}`);
  }
  configuredModel = model as SupportedGeminiModel;
  return configuredModel;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(operation: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastError;
}

export interface DraftRequestInput {
  docType: string;
  language: 'lo' | 'en' | 'bilingual';
  department: string;
  recipient: string;
  subject: string;
  keyPoints: string;
  tone: 'formal' | 'executive' | 'urgent';
  modelOverride?: string;
}

export interface DraftResponseOutput {
  title: string;
  titleEn: string;
  contentHtml: string;
  summary: string;
  suggestedTags: string[];
  modelUsed: string;
}

export async function generateOfficialDraft(input: DraftRequestInput): Promise<DraftResponseOutput> {
  const ai = getGeminiClient();
  const model =
    input.modelOverride && ALLOWED_GEMINI_MODELS.includes(input.modelOverride as SupportedGeminiModel)
      ? (input.modelOverride as SupportedGeminiModel)
      : configuredModel;

  const langDirective =
    input.language === 'lo'
      ? 'Draft the official document strictly in formal Lao official administrative language (ພາສາລາວທາງການ) appropriate for Lao Holding State Enterprise (LHSE).'
      : input.language === 'en'
      ? 'Draft the official document strictly in formal institutional English appropriate for Lao Holding State Enterprise (LHSE).'
      : 'Draft a bilingual official document containing a formal Lao section followed by an accurate formal English counterpart.';

  const systemInstruction = `You are the senior official administrative drafting specialist for Lao Holding State Enterprise (LHSE), Vientiane Capital, Lao PDR.
Follow standard Lao PDR state enterprise official correspondence etiquette:
- Formal salutation ("ຮຽນ: ..." in Lao or "To: ..." in English).
- Clear reference basis ("ອີງຕາມ..." / "Reference..."), concise numbered clauses or structured paragraphs, and formal closing ("ຂໍສະແດງຄວາມນັບຖືຢ່າງສູງ" / "Sincerely,").
- Output clean semantic HTML inside contentHtml using ONLY <p>, <h3>, <ul>, <ol>, <li>, <strong>, <em>, <table>, <tr>, <th>, <td> tags. Do NOT include <html>, <head>, <body>, <script>, or inline event handlers.
- Do NOT generate the outer LHSE letterhead banner inside contentHtml because the A4 template renders the official letterhead and signature block automatically.`;

  const prompt = `Create a complete official ${input.docType} for LHSE.
Department: ${input.department}
Recipient: ${input.recipient || 'Internal / Relevant Authority'}
Subject: ${input.subject}
Tone: ${input.tone}
Language requirement: ${langDirective}
Key points and context:
${input.keyPoints}`;

  const response: GenerateContentResponse = await withRetry(() =>
    ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: 'Official document subject title in the primary language.' },
            titleEn: { type: Type.STRING, description: 'English subject title for cross-reference.' },
            contentHtml: { type: Type.STRING, description: 'Clean semantic HTML body of the official document.' },
            summary: { type: Type.STRING, description: 'Concise 2-sentence executive summary.' },
            suggestedTags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Up to 4 concise classification keywords.',
            },
          },
          required: ['title', 'titleEn', 'contentHtml', 'summary', 'suggestedTags'],
        },
      },
    })
  );

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as Omit<DraftResponseOutput, 'modelUsed'>;

  return {
    title: parsed.title || input.subject,
    titleEn: parsed.titleEn || input.subject,
    contentHtml: parsed.contentHtml || `<p>${input.keyPoints}</p>`,
    summary: parsed.summary || '',
    suggestedTags: Array.isArray(parsed.suggestedTags) ? parsed.suggestedTags.slice(0, 5) : [],
    modelUsed: model,
  };
}

export interface RefineRequestInput {
  action: 'polish_formal' | 'shorten' | 'expand' | 'translate_en' | 'translate_lo' | 'summarize' | 'compliance_check';
  contentHtml: string;
  language: 'lo' | 'en' | 'bilingual';
}

export interface RefineResponseOutput {
  contentHtml: string;
  summary?: string;
  complianceNotes?: string[];
  modelUsed: string;
}

export async function refineOfficialDocument(input: RefineRequestInput): Promise<RefineResponseOutput> {
  const ai = getGeminiClient();
  const model = configuredModel;

  const actionPrompts: Record<RefineRequestInput['action'], string> = {
    polish_formal:
      'Refine and elevate the language to impeccable official Lao state enterprise (LHSE) administrative protocol, correcting grammar, tone marks, and formal phrasing while preserving all facts and numbers.',
    shorten:
      'Condense the document into a crisp executive brief while retaining all binding obligations, dates, reference numbers, and approvals.',
    expand:
      'Elaborate the clauses with clear institutional governance detail, implementation responsibilities, and reporting timelines suitable for an LHSE official document.',
    translate_en:
      'Translate the entire document accurately into formal institutional English suitable for international energy and finance partners of LHSE, preserving HTML structure.',
    translate_lo:
      'Translate the entire document accurately into formal official Lao (ພາສາລາວທາງການ), preserving HTML structure and official administrative phrasing.',
    summarize:
      'Keep contentHtml unchanged and provide a clear 3-sentence executive summary plus key compliance observations.',
    compliance_check:
      'Review the document for LHSE administrative completeness: clear recipient, legal/policy basis, actionable clauses, dates/deadlines, and formal tone. Return complianceNotes and keep contentHtml intact unless minor typos exist.',
  };

  const response: GenerateContentResponse = await withRetry(() =>
    ai.models.generateContent({
      model,
      contents: `Task: ${actionPrompts[input.action]}
Current Document Language Setting: ${input.language}
Document HTML:
${input.contentHtml}`,
      config: {
        systemInstruction:
          'You are an executive legal & administrative editor for Lao Holding State Enterprise (LHSE). Return valid JSON only. Keep HTML clean using <p>, <h3>, <ul>, <ol>, <li>, <strong>, <em>, <table>, <tr>, <th>, <td>.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            contentHtml: { type: Type.STRING, description: 'Updated or preserved clean HTML.' },
            summary: { type: Type.STRING, description: 'Concise executive summary.' },
            complianceNotes: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Actionable compliance or editorial notes.',
            },
          },
          required: ['contentHtml', 'summary', 'complianceNotes'],
        },
      },
    })
  );

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as Omit<RefineResponseOutput, 'modelUsed'>;

  return {
    contentHtml: parsed.contentHtml || input.contentHtml,
    summary: parsed.summary || '',
    complianceNotes: Array.isArray(parsed.complianceNotes) ? parsed.complianceNotes : [],
    modelUsed: model,
  };
}
