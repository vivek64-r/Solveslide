export type AspectRatio = '16:9' | '4:3' | 'A4';

export type ElementType = 'text' | 'shape' | 'table' | 'image' | 'line';

export interface CanvasElement {
  id: string;
  type: ElementType;
  x: number; // normalized in canvas px (e.g. 1280x720 for 16:9)
  y: number;
  width: number;
  height: number;
  rotation?: number;
  opacity?: number;
  locked?: boolean;
  groupId?: string;
  zIndex?: number;
  placeholderKey?: string; // e.g., "{{title}}", "{{question}}", "{{option_a}}"
  // Text properties
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: '400' | '500' | '600' | '700';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline' | 'line-through' | 'underline line-through';
  scriptVariant?: 'normal' | 'superscript' | 'subscript';
  highlightColor?: string;
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  verticalAlign?: 'top' | 'middle' | 'bottom';
  listType?: 'none' | 'bullet' | 'numbered';
  indentLevel?: number;
  autoFit?: 'none' | 'shrink' | 'resize';
  linkUrl?: string;
  color?: string;
  lineHeight?: number;
  // Shape / Line properties
  shapeType?: 'rectangle' | 'rounded' | 'circle' | 'line' | 'badge';
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  borderRadius?: number;
  shadow?: boolean;
  // Table properties
  tableRows?: string[][];
  headerFill?: string;
  headerColor?: string;
  // Image properties
  imageUrl?: string;
  imageAlt?: string;
  objectFit?: 'cover' | 'contain';
}

export type SlideLayoutType =
  | 'title'
  | 'introduction'
  | 'objectives'
  | 'content'
  | 'two_column'
  | 'comparison'
  | 'mcq'
  | 'question'
  | 'answer'
  | 'explanation'
  | 'numerical'
  | 'table'
  | 'diagram'
  | 'summary'
  | 'closing'
  | 'blank';

export interface CanonicalSlide {
  id: string;
  layoutType: SlideLayoutType;
  title: string;
  backgroundColor: string;
  backgroundGradient?: string;
  backgroundImage?: string;
  speakerNotes?: string;
  hidden?: boolean;
  elements: CanvasElement[];
}

export interface TemplateTheme {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  mutedTextColor: string;
  headingFont: string;
  bodyFont: string;
  gradient?: string;
}

export interface TemplateLayoutBlueprint {
  id: string;
  name: string;
  layoutType: SlideLayoutType;
  backgroundColor: string;
  backgroundGradient?: string;
  elements: CanvasElement[];
}

export interface SlideTemplate {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  domain: 'Education' | 'Business';
  category: string;
  aspectRatio: AspectRatio;
  isPremium: boolean;
  isPublic: boolean;
  previewImage?: string;
  theme: TemplateTheme;
  layouts: TemplateLayoutBlueprint[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PresentationDoc {
  id: string;
  ownerId: string;
  title: string;
  subject?: string;
  className?: string;
  language?: string;
  templateId?: string;
  aspectRatio: AspectRatio;
  slideCount: number;
  slides: CanonicalSlide[];
  favorite?: boolean;
  status: 'draft' | 'published' | 'archived';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ObjectiveQuestionType =
  | 'MCQ'
  | 'True/False'
  | 'Fill in the blanks'
  | 'Match the following'
  | 'One-word answer'
  | 'Multiple correct answers'
  | 'Assertion and Reason'
  | 'Sequence-based'
  | 'Statement-based'
  | 'Diagram-based objective';

export type SubjectiveQuestionType =
  | 'Very short answer'
  | 'Short answer'
  | 'Long answer'
  | 'Explain'
  | 'Define'
  | 'Differentiate'
  | 'Give reasons'
  | 'Describe'
  | 'Derive'
  | 'Numerical problem'
  | 'Diagram-based question'
  | 'Case-study question'
  | 'Application-based question';

export type QuestionProvenance =
  | 'ai_generated'
  | 'user_provided'
  | 'verified_pyq'
  | 'from_upload'
  | 'adapted';

export interface GeneratedQuestion {
  id: string;
  questionText: string;
  questionType: string;
  category: 'objective' | 'subjective';
  difficulty: 'Easy' | 'Medium' | 'Hard';
  marks: number;
  options?: string[];
  correctAnswer: string;
  explanation?: string;
  stepByStepSolution?: string[];
  markingScheme?: string;
  modelAnswerShort?: string;
  modelAnswerLong?: string;
  section?: string;
  internalChoice?: string;
  provenance: QuestionProvenance;
  sourceLabel?: string;
  qualityFlags?: string[];
  tags?: string[];
}

export interface QuestionSetDoc {
  id: string;
  ownerId: string;
  title: string;
  mode: 'ai' | 'upload' | 'combined' | 'paper';
  className?: string;
  board?: string;
  subject: string;
  chapter?: string;
  language: string;
  difficulty?: string;
  totalMarks?: number;
  durationMinutes?: number;
  institutionName?: string;
  instructions?: string[];
  questions: GeneratedQuestion[];
  favorite?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QuestionBankItemDoc {
  id: string;
  ownerId: string;
  questionText: string;
  questionType: string;
  category: 'objective' | 'subjective';
  className?: string;
  subject: string;
  chapter?: string;
  topic?: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  language: string;
  marks: number;
  options?: string[];
  correctAnswer?: string;
  explanation?: string;
  provenance: QuestionProvenance;
  tags?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  detectedIntent?: Record<string, unknown>;
  followUpSuggestions?: string[];
  generatedQuestions?: GeneratedQuestion[];
  generatedSlides?: CanonicalSlide[];
  readyToGenerate?: boolean;
  actionType?: 'questions' | 'presentation' | 'clarification';
}

export interface ConversationDoc {
  id: string;
  ownerId: string;
  title: string;
  messages: ChatMessage[];
  detectedIntent?: Record<string, unknown>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UploadedDocRecord {
  id: string;
  ownerId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  pageCount?: number;
  extractedText: string;
  uncertainSegments?: string[];
  ocrUsed?: boolean;
  status: 'processed' | 'review_needed' | 'failed';
  createdAt?: unknown;
}

export interface BookChapterDoc {
  id: string;
  board: string;
  className: string;
  subject: string;
  bookTitle?: string;
  chapterName: string;
  language: string;
  content: string;
  fileName?: string;
  isPublic: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfileDoc {
  uid: string;
  email: string;
  displayName: string;
  institution?: string;
  preferredLanguage?: 'English' | 'Hindi' | 'Hinglish';
  role: 'user' | 'premium' | 'institute' | 'admin' | 'super_admin';
  planId: 'free' | 'plus' | 'pro' | 'institute';
  credits: number;
  status: 'active' | 'suspended';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CreditCostConfig {
  mcqPer10: number;
  subjectivePer10: number;
  slidesPer10: number;
  regenerateSlide: number;
  documentOcrPerPage: number;
  chatTurn: number;
}

export interface SubscriptionPlanConfig {
  id: 'free' | 'plus' | 'pro' | 'institute';
  name: string;
  audience: string;
  monthlyPriceInr: number;
  annualPriceInr: number;
  monthlyCredits: number;
  maxProjects: number;
  maxUploadMb: number;
  adsEnabled: boolean;
  premiumTemplates: boolean;
  customTemplates: boolean;
  priorityProcessing: boolean;
  teamSeats: number;
  features: string[];
}

export interface AdConfig {
  enabled: boolean;
  provider: string;
  positions: string[];
  frequency: 'low' | 'medium';
  excludePremium: boolean;
}

export interface PlatformConfig {
  aiModel: string;
  maxOutputQuestions: number;
  maxOutputSlides: number;
  maintenanceMode: boolean;
  creditCosts: CreditCostConfig;
  plans: SubscriptionPlanConfig[];
  ads: AdConfig;
}

export interface QualityIssue {
  id: string;
  slideIndex: number;
  elementId?: string;
  severity: 'error' | 'warning' | 'info';
  code: string;
  message: string;
  autoFixable: boolean;
}

export interface QualityReport {
  score: number;
  advisoryNote: string;
  issues: QualityIssue[];
  checkedAt: string;
}

export function getCanvasDimensions(ratio: AspectRatio): { width: number; height: number; pptxW: number; pptxH: number } {
  if (ratio === '4:3') return { width: 1024, height: 768, pptxW: 10, pptxH: 7.5 };
  if (ratio === 'A4') return { width: 794, height: 1123, pptxW: 8.27, pptxH: 11.69 };
  return { width: 1280, height: 720, pptxW: 13.333, pptxH: 7.5 };
}
