import { GoogleGenAI, Type } from '@google/genai';
import type { GeneratedQuestion } from '../types/canonical.ts';
import type { StructuredSlideSpec } from '../lib/layoutEngine.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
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

let activeModel = 'gemini-4-hydrogen';

export function getActiveAiModel(): string {
  return activeModel;
}

export function setActiveAiModel(model: string): void {
  const allowed = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  if (allowed.includes(model)) {
    activeModel = model;
  }
}

export interface UsageRecord {
  id: string;
  uid: string;
  operation: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
  status: 'success' | 'failed';
  errorMessage?: string;
  createdAt: string;
}

export const aiUsageLogs: UsageRecord[] = [];
export const failedAiJobs: UsageRecord[] = [];

function recordUsage(entry: UsageRecord) {
  aiUsageLogs.unshift(entry);
  if (aiUsageLogs.length > 200) aiUsageLogs.pop();
  if (entry.status === 'failed') {
    failedAiJobs.unshift(entry);
    if (failedAiJobs.length > 100) failedAiJobs.pop();
  }
}

/**
 * 1. Conversation & Intent Detection Engine (Hindi, English, Hinglish)
 */
export async function runAiChatAssistant(
  uid: string,
  messages: { role: 'user' | 'assistant'; content: string }[],
  previousIntent?: Record<string, unknown>,
): Promise<{
  reply: string;
  detectedIntent: Record<string, unknown>;
  missingFields: string[];
  followUpSuggestions: string[];
  readyToGenerate: boolean;
  actionType: 'questions' | 'presentation' | 'clarification';
}> {
  const start = Date.now();
  const ai = getAiClient();
  const model = getActiveAiModel();

  const systemInstruction = `You are VidyaDeck AI, an expert bilingual (Hindi, English, Hinglish) academic and business content assistant built for Indian students, teachers, coaching institutes, and professionals.
Your job:
1. Understand natural-language requests in Hindi, English, or Hinglish (e.g. "Class 10 Science ke Light chapter se 50 objective questions banao" or "Create a 12-slide presentation on Photosynthesis in Hindi").
2. Extract all provided structured slots into detectedIntent: taskType ('questions' | 'presentation'), className, subject, chapter, quantity (number), questionCategory ('objective' | 'subjective' | 'mixed'), questionTypes (string[]), difficulty ('Easy' | 'Medium' | 'Hard' | 'Mixed'), language ('Hindi' | 'English' | 'Hinglish'), includeAnswers (boolean), includeExplanations (boolean), examPattern.
3. Merge with any previously known intent: ${JSON.stringify(previousIntent || {})}.
4. If essential details are missing (such as difficulty, language, question type, or slide count), ask ONE concise, helpful follow-up question in the SAME language/style the user used (Hindi/Hinglish/English). NEVER ask for details the user already gave!
5. Provide 2-4 crisp clickable quick-reply chips in followUpSuggestions.
6. Set readyToGenerate = true once you have enough info (subject/topic + taskType + quantity + language).`;

  const conversationText = messages
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  try {
    const response = await ai.models.generateContent({
      model,
      contents: conversationText,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            actionType: { type: Type.STRING },
            readyToGenerate: { type: Type.BOOLEAN },
            missingFields: { type: Type.ARRAY, items: { type: Type.STRING } },
            followUpSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            detectedIntent: {
              type: Type.OBJECT,
              properties: {
                taskType: { type: Type.STRING },
                className: { type: Type.STRING },
                subject: { type: Type.STRING },
                chapter: { type: Type.STRING },
                quantity: { type: Type.INTEGER },
                questionCategory: { type: Type.STRING },
                difficulty: { type: Type.STRING },
                language: { type: Type.STRING },
                includeAnswers: { type: Type.BOOLEAN },
                includeExplanations: { type: Type.BOOLEAN },
                examPattern: { type: Type.STRING },
              },
            },
          },
          required: ['reply', 'actionType', 'readyToGenerate', 'missingFields', 'followUpSuggestions', 'detectedIntent'],
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim());
    recordUsage({
      id: `job-${Date.now()}`,
      uid,
      operation: 'ai_chat',
      model,
      inputTokens: response.usageMetadata?.promptTokenCount || 0,
      outputTokens: response.usageMetadata?.candidatesTokenCount || 0,
      durationMs: Date.now() - start,
      status: 'success',
      createdAt: new Date().toISOString(),
    });
    return parsed;
  } catch (error) {
    recordUsage({
      id: `job-${Date.now()}`,
      uid,
      operation: 'ai_chat',
      model,
      inputTokens: 0,
      outputTokens: 0,
      durationMs: Date.now() - start,
      status: 'failed',
      errorMessage: error instanceof Error ? error.message : String(error),
      createdAt: new Date().toISOString(),
    });
    throw error;
  }
}

/**
 * 2. Question Generation, Answer & Quality Validation Engine
 */
export interface GenerateQuestionsParams {
  mode: 'ai' | 'upload' | 'combined';
  className: string;
  board: string;
  subject: string;
  chapter: string;
  topic?: string;
  count: number;
  category: 'objective' | 'subjective' | 'mixed';
  questionTypes: string[];
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Mixed';
  language: string;
  marksPerQuestion: number;
  includeAnswers: boolean;
  includeExplanations: boolean;
  includeMarkingScheme: boolean;
  uploadedText?: string;
  examPattern?: string;
}

export async function generateQuestionsWithAi(
  uid: string,
  params: GenerateQuestionsParams,
): Promise<{
  questions: GeneratedQuestion[];
  qualitySummary: {
    duplicatesRemoved: number;
    flaggedCount: number;
    validatedCount: number;
  };
}> {
  const start = Date.now();
  const ai = getAiClient();
  const model = getActiveAiModel();
  const safeCount = Math.max(1, Math.min(50, params.count));

  const sourceDirective =
    params.mode === 'upload'
      ? `Generate questions STRICTLY from the uploaded source material below. Mark every question's provenance as "from_upload". Do NOT invent facts absent from the text.\nUPLOADED CONTENT:\n${(params.uploadedText || '').slice(0, 18000)}`
      : params.mode === 'combined'
        ? `Generate half of the questions directly from the uploaded material (mark provenance = "from_upload") and the remaining related practice questions using curriculum knowledge (mark provenance = "ai_generated").\nUPLOADED CONTENT:\n${(params.uploadedText || '').slice(0, 14000)}`
        : `Generate original curriculum-aligned questions. Mark every question's provenance as "ai_generated".`;

  const prompt = `Generate exactly ${safeCount} high-quality educational questions.
Class: ${params.className}
Board / Exam: ${params.board}
Subject: ${params.subject}
Chapter: ${params.chapter}
${params.topic ? `Specific Topic: ${params.topic}` : ''}
Category: ${params.category}
Requested Question Types: ${params.questionTypes.join(', ')}
Difficulty: ${params.difficulty}
Language: ${params.language} (Write ALL questionText, options, correctAnswer, and explanation natively in ${params.language}. Use proper Devanagari script when Hindi is requested.)
Marks per question: ${params.marksPerQuestion}
${params.examPattern ? `Exam Pattern: ${params.examPattern}` : ''}

${sourceDirective}

STRICT QUALITY RULES:
- NEVER fabricate or claim a question is an official previous-year board question (no fake "CBSE 2019" tags).
- Every MCQ must have exactly 4 distinct, unambiguous options and one unambiguous correctAnswer matching one of the options.
- Avoid duplicate questions or trivial rephrasing.
- ${params.includeExplanations ? 'Include clear, accurate step-by-step explanations.' : 'Keep explanation concise.'}
- ${params.includeMarkingScheme ? 'Include concise markingScheme breakdown for teachers.' : ''}`;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction:
          'You are a senior Indian academic assessment designer. Output strictly valid JSON matching the requested schema. Maintain high factual accuracy and zero duplicate questions.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionText: { type: Type.STRING },
                  questionType: { type: Type.STRING },
                  category: { type: Type.STRING },
                  difficulty: { type: Type.STRING },
                  marks: { type: Type.NUMBER },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctAnswer: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  stepByStepSolution: { type: Type.ARRAY, items: { type: Type.STRING } },
                  markingScheme: { type: Type.STRING },
                  modelAnswerShort: { type: Type.STRING },
                  provenance: { type: Type.STRING },
                  tags: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['questionText', 'questionType', 'category', 'difficulty', 'marks', 'correctAnswer', 'provenance'],
              },
            },
          },
          required: ['questions'],
        },
      },
    });

    const parsed = JSON.parse((response.text || '{"questions":[]}').trim()) as {
      questions: Partial<GeneratedQuestion>[];
    };

    // Quality Validation & Deduplication Pass
    const seen = new Set<string>();
    let duplicatesRemoved = 0;
    let flaggedCount = 0;
    const validated: GeneratedQuestion[] = [];

    for (const raw of parsed.questions || []) {
      const normalizedKey = (raw.questionText || '').toLowerCase().replace(/[^a-z0-9\u0900-\u097F]/g, '').slice(0, 90);
      if (!normalizedKey || seen.has(normalizedKey)) {
        duplicatesRemoved++;
        continue;
      }
      seen.add(normalizedKey);

      const flags: string[] = [];
      const cat = raw.category === 'subjective' ? 'subjective' : 'objective';
      if (cat === 'objective' && raw.questionType === 'MCQ' && (!raw.options || raw.options.length < 4)) {
        flags.push('Verify MCQ options count');
      }
      if (!raw.correctAnswer || raw.correctAnswer.trim().length === 0) {
        flags.push('Missing answer verification');
      }
      if (flags.length > 0) flaggedCount++;

      const validProv =
        raw.provenance === 'from_upload' || raw.provenance === 'adapted'
          ? raw.provenance
          : params.mode === 'upload'
            ? 'from_upload'
            : 'ai_generated';

      validated.push({
        id: `q-${Date.now()}-${validated.length + 1}`,
        questionText: (raw.questionText || '').trim(),
        questionType: raw.questionType || params.questionTypes[0] || 'MCQ',
        category: cat,
        difficulty:
          raw.difficulty === 'Easy' || raw.difficulty === 'Hard' ? raw.difficulty : 'Medium',
        marks: typeof raw.marks === 'number' && raw.marks > 0 ? raw.marks : params.marksPerQuestion,
        options: Array.isArray(raw.options) ? raw.options.slice(0, 6) : undefined,
        correctAnswer: (raw.correctAnswer || '').trim(),
        explanation: raw.explanation || '',
        stepByStepSolution: Array.isArray(raw.stepByStepSolution) ? raw.stepByStepSolution : undefined,
        markingScheme: raw.markingScheme || '',
        modelAnswerShort: raw.modelAnswerShort || '',
        provenance: validProv,
        sourceLabel: validProv === 'from_upload' ? 'From Uploaded Document' : 'AI Generated',
        qualityFlags: flags,
        tags: Array.isArray(raw.tags) ? raw.tags.slice(0, 6) : [params.subject, params.chapter].filter(Boolean),
      });
    }

    recordUsage({
      id: `job-${Date.now()}`,
      uid,
      operation: 'generate_questions',
      model,
      inputTokens: response.usageMetadata?.promptTokenCount || 0,
      outputTokens: response.usageMetadata?.candidatesTokenCount || 0,
      durationMs: Date.now() - start,
      status: 'success',
      createdAt: new Date().toISOString(),
    });

    return {
      questions: validated,
      qualitySummary: {
        duplicatesRemoved,
        flaggedCount,
        validatedCount: validated.length,
      },
    };
  } catch (error) {
    recordUsage({
      id: `job-${Date.now()}`,
      uid,
      operation: 'generate_questions',
      model,
      inputTokens: 0,
      outputTokens: 0,
      durationMs: Date.now() - start,
      status: 'failed',
      errorMessage: error instanceof Error ? error.message : String(error),
      createdAt: new Date().toISOString(),
    });
    throw error;
  }
}

/**
 * 3. Presentation Content Engine
 */
export interface GeneratePresentationParams {
  topic: string;
  className?: string;
  subject?: string;
  language: string;
  slideCount: number;
  audience: string;
  depth: 'Overview' | 'Standard' | 'Detailed';
  includeQuizSlides: boolean;
  sourceContent?: string;
}

export async function generatePresentationSpecsWithAi(
  uid: string,
  params: GeneratePresentationParams,
): Promise<{ title: string; slides: StructuredSlideSpec[] }> {
  const start = Date.now();
  const ai = getAiClient();
  const model = getActiveAiModel();
  const safeCount = Math.max(4, Math.min(25, params.slideCount));

  const prompt = `Create a structured ${safeCount}-slide presentation.
Topic / Chapter: ${params.topic}
${params.className ? `Class / Level: ${params.className}` : ''}
${params.subject ? `Subject / Domain: ${params.subject}` : ''}
Language: ${params.language} (Write ALL titles, bullets, table cells, MCQs, and speakerNotes in ${params.language}. Use proper Devanagari script for Hindi.)
Audience: ${params.audience}
Depth: ${params.depth}
${params.includeQuizSlides ? 'Include 2 interactive MCQ practice slides (layoutType="mcq") with 4 options, answer, and explanation.' : ''}
${params.sourceContent ? `Reference Material:\n${params.sourceContent.slice(0, 12000)}` : ''}

Structure the deck logically:
- Slide 1: layoutType="title" (title + subtitle)
- Slide 2: layoutType="objectives" (learning objectives or executive agenda)
- Middle slides: mix of layoutType="content", "comparison" (use leftColumn & rightColumn), "table" (use 2D tableRows array with header row), "numerical" or "diagram"
- Optional MCQ slides: layoutType="mcq" (question, options[4], answer, explanation)
- Penultimate slide: layoutType="summary"
- Final slide: layoutType="closing"

Keep each slide clean, scannable, and well-proportioned (4-6 concise bullets or clear paragraphs per slide, no dense walls of text). Include helpful speakerNotes for every slide.`;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction:
          'You are a world-class instructional designer and presentation strategist. Return strictly valid JSON matching the schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            slides: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  layoutType: { type: Type.STRING },
                  title: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  body: { type: Type.STRING },
                  bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                  leftColumn: { type: Type.STRING },
                  rightColumn: { type: Type.STRING },
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  answer: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  tableRows: {
                    type: Type.ARRAY,
                    items: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  speakerNotes: { type: Type.STRING },
                },
                required: ['layoutType', 'title'],
              },
            },
          },
          required: ['title', 'slides'],
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim());
    recordUsage({
      id: `job-${Date.now()}`,
      uid,
      operation: 'generate_presentation',
      model,
      inputTokens: response.usageMetadata?.promptTokenCount || 0,
      outputTokens: response.usageMetadata?.candidatesTokenCount || 0,
      durationMs: Date.now() - start,
      status: 'success',
      createdAt: new Date().toISOString(),
    });
    return parsed;
  } catch (error) {
    recordUsage({
      id: `job-${Date.now()}`,
      uid,
      operation: 'generate_presentation',
      model,
      inputTokens: 0,
      outputTokens: 0,
      durationMs: Date.now() - start,
      status: 'failed',
      errorMessage: error instanceof Error ? error.message : String(error),
      createdAt: new Date().toISOString(),
    });
    throw error;
  }
}

/**
 * 4. Single-Slide Regeneration & Transform Engine (Never regenerates whole deck)
 */
export async function transformSingleSlideWithAi(
  uid: string,
  slideTitle: string,
  currentTexts: string[],
  action: 'rewrite' | 'simplify' | 'expand' | 'translate_hindi' | 'translate_english' | 'speaker_notes',
  customInstruction?: string,
): Promise<{ updatedTexts: string[]; speakerNotes: string }> {
  const start = Date.now();
  const ai = getAiClient();
  const model = getActiveAiModel();

  const prompt = `Transform ONLY this single presentation slide.
Action: ${action}
Slide Title: ${slideTitle}
${customInstruction ? `Custom Instruction: ${customInstruction}` : ''}
Current text blocks (return updatedTexts with the EXACT same array length ${currentTexts.length}):
${JSON.stringify(currentTexts)}

Rules:
- Preserve structure and exact number of text blocks (${currentTexts.length}).
- If action is translate_hindi, output fluent Hindi Devanagari.
- If action is translate_english, output crisp English.
- If action is speaker_notes, keep updatedTexts identical and write rich 3-4 sentence speakerNotes.`;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            updatedTexts: { type: Type.ARRAY, items: { type: Type.STRING } },
            speakerNotes: { type: Type.STRING },
          },
          required: ['updatedTexts', 'speakerNotes'],
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim());
    recordUsage({
      id: `job-${Date.now()}`,
      uid,
      operation: 'regenerate_slide',
      model,
      inputTokens: response.usageMetadata?.promptTokenCount || 0,
      outputTokens: response.usageMetadata?.candidatesTokenCount || 0,
      durationMs: Date.now() - start,
      status: 'success',
      createdAt: new Date().toISOString(),
    });
    return parsed;
  } catch (error) {
    recordUsage({
      id: `job-${Date.now()}`,
      uid,
      operation: 'regenerate_slide',
      model,
      inputTokens: 0,
      outputTokens: 0,
      durationMs: Date.now() - start,
      status: 'failed',
      errorMessage: error instanceof Error ? error.message : String(error),
      createdAt: new Date().toISOString(),
    });
    throw error;
  }
}

/**
 * 5. Document Understanding & OCR Engine (PDF, Scanned PDF, JPG/PNG/WEBP)
 */
export async function extractDocumentWithOcr(
  uid: string,
  base64Data: string,
  mimeType: string,
  fileName: string,
): Promise<{
  extractedText: string;
  pageCount: number;
  ocrUsed: boolean;
  uncertainSegments: string[];
}> {
  const start = Date.now();
  const ai = getAiClient();
  const model = getActiveAiModel();

  try {
    const response = await ai.models.generateContent({
      model,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Data,
            },
          },
          {
            text: `Extract ALL readable text accurately from this document (${fileName}). Preserve Hindi Devanagari, English, mathematical symbols, headings, and numbered lists.
CRITICAL: NEVER invent or hallucinate unreadable text. If any phrase, handwriting, or blurry region is uncertain, mark it explicitly in uncertainSegments and note [unclear] inline.`,
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            extractedText: { type: Type.STRING },
            pageCount: { type: Type.INTEGER },
            ocrUsed: { type: Type.BOOLEAN },
            uncertainSegments: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['extractedText', 'pageCount', 'ocrUsed', 'uncertainSegments'],
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim());
    recordUsage({
      id: `job-${Date.now()}`,
      uid,
      operation: 'document_ocr',
      model,
      inputTokens: response.usageMetadata?.promptTokenCount || 0,
      outputTokens: response.usageMetadata?.candidatesTokenCount || 0,
      durationMs: Date.now() - start,
      status: 'success',
      createdAt: new Date().toISOString(),
    });
    return parsed;
  } catch (error) {
    recordUsage({
      id: `job-${Date.now()}`,
      uid,
      operation: 'document_ocr',
      model,
      inputTokens: 0,
      outputTokens: 0,
      durationMs: Date.now() - start,
      status: 'failed',
      errorMessage: error instanceof Error ? error.message : String(error),
      createdAt: new Date().toISOString(),
    });
    throw error;
  }
}

/**
 * 6. Example Slide Image -> Reusable Slide Template Cloner (Gemini Vision)
 */
export async function cloneTemplateFromImageWithAi(
  uid: string,
  base64Data: string,
  mimeType: string,
): Promise<{
  suggestedName: string;
  category: string;
  style: {
    backgroundColor: string;
    headerBgColor: string;
    headerTextColor: string;
    classPillBg: string;
    classPillText: string;
    chapterPillBg: string;
    chapterPillText: string;
    questionColor: string;
    optionColor: string;
    optionStyle: 'inline' | 'grid';
    optionBoxBg: string;
    answerColor: string;
    teacherRibbonBg: string;
    teacherRibbonText: string;
    footerBgColor: string;
    footerTextColor: string;
    instituteName: string;
    teacherName: string;
    footerText: string;
    hasTopHeader: boolean;
    hasTeacherRibbon: boolean;
    hasFooterBar: boolean;
  };
}> {
  const start = Date.now();
  const ai = getAiClient();
  const model = getActiveAiModel();

  try {
    const response = await ai.models.generateContent({
      model,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Data,
            },
          },
          {
            text: `Analyze this example presentation slide image carefully so we can create an exact reusable slide template matching its visual design.
Extract:
1. Exact hex colors (#RRGGBB) for:
   - backgroundColor (main slide canvas/board color, e.g., #14532D for dark green board or #FFFFFF for white)
   - headerBgColor (top banner bar background color, or darker shade of backgroundColor if none)
   - headerTextColor (institute/brand title color in top banner)
   - classPillBg & classPillText (badge/pill color for class/subject if present, else primary accent)
   - chapterPillBg & chapterPillText (badge/pill color for chapter/topic if present, else accent)
   - questionColor (main heading or question text color — ensure high contrast against backgroundColor)
   - optionColor (MCQ options or body accent text color)
   - optionStyle: "inline" if options (A) (B) (C) (D) appear in a horizontal row, or "grid" if options are in boxes/cards or stacked
   - optionBoxBg (card/surface fill color subtly contrasting with backgroundColor)
   - answerColor (bright readable highlight color for answers/explanations)
   - teacherRibbonBg & teacherRibbonText (bottom-right teacher badge/ribbon color if visible)
   - footerBgColor & footerTextColor (bottom footer bar color & text color)
2. Visible branding text from the example slide (keep concise, or use clean placeholder like "{{institute_name}}" if none visible):
   - instituteName (e.g. "VIDYARTHI MATHEMATICS TUTORIALS" or "{{institute_name}}")
   - teacherName (e.g. "BY:- KRISHNA SIR" or "BY:- {{teacher_name}}")
   - footerText (e.g. address/tagline/phone visible in bottom strip, or "{{footer_text}}")
3. Layout booleans:
   - hasTopHeader (true if slide has a distinct top header banner)
   - hasTeacherRibbon (true if slide has a teacher name tag/ribbon)
   - hasFooterBar (true if slide has a bottom info bar)
4. suggestedName: a friendly 2-4 word template name (e.g. "Green Board Coaching" or "Modern Blue Classroom").
5. category: one of "MCQ presentation", "Chapter introduction", "Revision slides", "Coaching test", "Study notes".`,
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            suggestedName: { type: Type.STRING },
            category: { type: Type.STRING },
            style: {
              type: Type.OBJECT,
              properties: {
                backgroundColor: { type: Type.STRING },
                headerBgColor: { type: Type.STRING },
                headerTextColor: { type: Type.STRING },
                classPillBg: { type: Type.STRING },
                classPillText: { type: Type.STRING },
                chapterPillBg: { type: Type.STRING },
                chapterPillText: { type: Type.STRING },
                questionColor: { type: Type.STRING },
                optionColor: { type: Type.STRING },
                optionStyle: { type: Type.STRING },
                optionBoxBg: { type: Type.STRING },
                answerColor: { type: Type.STRING },
                teacherRibbonBg: { type: Type.STRING },
                teacherRibbonText: { type: Type.STRING },
                footerBgColor: { type: Type.STRING },
                footerTextColor: { type: Type.STRING },
                instituteName: { type: Type.STRING },
                teacherName: { type: Type.STRING },
                footerText: { type: Type.STRING },
                hasTopHeader: { type: Type.BOOLEAN },
                hasTeacherRibbon: { type: Type.BOOLEAN },
                hasFooterBar: { type: Type.BOOLEAN },
              },
              required: [
                'backgroundColor',
                'headerBgColor',
                'headerTextColor',
                'classPillBg',
                'classPillText',
                'chapterPillBg',
                'chapterPillText',
                'questionColor',
                'optionColor',
                'optionStyle',
                'optionBoxBg',
                'answerColor',
                'teacherRibbonBg',
                'teacherRibbonText',
                'footerBgColor',
                'footerTextColor',
                'instituteName',
                'teacherName',
                'footerText',
                'hasTopHeader',
                'hasTeacherRibbon',
                'hasFooterBar',
              ],
            },
          },
          required: ['suggestedName', 'category', 'style'],
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim());
    if (parsed.style) {
      parsed.style.optionStyle = parsed.style.optionStyle === 'inline' ? 'inline' : 'grid';
    }
    recordUsage({
      id: `job-${Date.now()}`,
      uid,
      operation: 'clone_template_image',
      model,
      inputTokens: response.usageMetadata?.promptTokenCount || 0,
      outputTokens: response.usageMetadata?.candidatesTokenCount || 0,
      durationMs: Date.now() - start,
      status: 'success',
      createdAt: new Date().toISOString(),
    });
    return parsed;
  } catch (error) {
    recordUsage({
      id: `job-${Date.now()}`,
      uid,
      operation: 'clone_template_image',
      model,
      inputTokens: 0,
      outputTokens: 0,
      durationMs: Date.now() - start,
      status: 'failed',
      errorMessage: error instanceof Error ? error.message : String(error),
      createdAt: new Date().toISOString(),
    });
    throw error;
  }
}

