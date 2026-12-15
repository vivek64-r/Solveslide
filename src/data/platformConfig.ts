import type {
  ObjectiveQuestionType,
  PlatformConfig,
  SubjectiveQuestionType,
} from '../types/canonical.ts';

export const OBJECTIVE_QUESTION_TYPES: ObjectiveQuestionType[] = [
  'MCQ',
  'True/False',
  'Fill in the blanks',
  'Match the following',
  'One-word answer',
  'Multiple correct answers',
  'Assertion and Reason',
  'Sequence-based',
  'Statement-based',
  'Diagram-based objective',
];

export const SUBJECTIVE_QUESTION_TYPES: SubjectiveQuestionType[] = [
  'Very short answer',
  'Short answer',
  'Long answer',
  'Explain',
  'Define',
  'Differentiate',
  'Give reasons',
  'Describe',
  'Derive',
  'Numerical problem',
  'Diagram-based question',
  'Case-study question',
  'Application-based question',
];

export const INDIAN_BOARDS = [
  'CBSE',
  'ICSE / ISC',
  'NCERT',
  'UP Board',
  'Bihar Board (BSEB)',
  'MP Board',
  'RBSE (Rajasthan)',
  'Maharashtra State Board',
  'JEE Main / Advanced',
  'NEET UG',
  'CUET',
  'UPSC / SSC',
  'University / College',
  'Corporate Training',
];

export const CLASS_LEVELS = [
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
  'Undergraduate',
  'Postgraduate',
  'Competitive Exam',
  'Executive / Corporate',
];

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  aiModel: 'gemini-4-hydrogen',
  maxOutputQuestions: 100,
  maxOutputSlides: 40,
  maintenanceMode: false,
  creditCosts: {
    mcqPer10: 2,
    subjectivePer10: 4,
    slidesPer10: 5,
    regenerateSlide: 1,
    documentOcrPerPage: 1,
    chatTurn: 1,
  },
  ads: {
    enabled: false,
    provider: 'None configured',
    positions: ['dashboard_footer'],
    frequency: 'low',
    excludePremium: true,
  },
  plans: [
    {
      id: 'free',
      name: 'Free',
      audience: 'For students and individual evaluation',
      monthlyPriceInr: 0,
      annualPriceInr: 0,
      monthlyCredits: 50,
      maxProjects: 15,
      maxUploadMb: 5,
      adsEnabled: true,
      premiumTemplates: false,
      customTemplates: false,
      priorityProcessing: false,
      teamSeats: 1,
      features: [
        '50 AI credits per month',
        'Hindi, English & Hinglish generation',
        'Core education templates',
        'Online slide editor & PPTX/PDF export',
        'Up to 15 saved projects',
      ],
    },
    {
      id: 'plus',
      name: 'Plus',
      audience: 'For school teachers & active learners',
      monthlyPriceInr: 399,
      annualPriceInr: 3990,
      monthlyCredits: 350,
      maxProjects: 100,
      maxUploadMb: 15,
      adsEnabled: false,
      premiumTemplates: true,
      customTemplates: true,
      priorityProcessing: false,
      teamSeats: 1,
      features: [
        '350 AI credits per month',
        'Zero advertisements',
        'All Education & Business templates',
        'Custom Template Studio with placeholders',
        'PDF / Image OCR & DOCX question extraction',
        'Question Paper Builder + Separate Answer Key',
      ],
    },
    {
      id: 'pro',
      name: 'Pro',
      audience: 'For educators, creators & business pros',
      monthlyPriceInr: 999,
      annualPriceInr: 9990,
      monthlyCredits: 1200,
      maxProjects: 500,
      maxUploadMb: 25,
      adsEnabled: false,
      premiumTemplates: true,
      customTemplates: true,
      priorityProcessing: true,
      teamSeats: 1,
      features: [
        '1,200 AI credits per month',
        'Priority AI processing queue',
        'Up to 100 questions or 40 slides per batch',
        'Full Quality Checker + Auto-Fix exports',
        'Unlimited searchable Question Bank',
        'High-resolution PPTX + Print-Ready PDF',
      ],
    },
    {
      id: 'institute',
      name: 'Institute',
      audience: 'For coaching centers, schools & colleges',
      monthlyPriceInr: 3499,
      annualPriceInr: 34990,
      monthlyCredits: 5000,
      maxProjects: 2500,
      maxUploadMb: 50,
      adsEnabled: false,
      premiumTemplates: true,
      customTemplates: true,
      priorityProcessing: true,
      teamSeats: 15,
      features: [
        '5,000 pooled AI credits per month',
        'Up to 15 faculty seats & shared bank',
        'Custom institute branding & watermarks',
        'Shared locked templates for brand parity',
        'Centralized GST billing & admin controls',
        'Dedicated onboarding support',
      ],
    },
  ],
};

export function estimateQuestionCredits(
  count: number,
  category: 'objective' | 'subjective' | 'mixed',
  costs = DEFAULT_PLATFORM_CONFIG.creditCosts,
): number {
  const safeCount = Math.max(1, Math.min(100, count));
  if (category === 'objective') {
    return Math.max(1, Math.ceil((safeCount / 10) * costs.mcqPer10));
  }
  if (category === 'subjective') {
    return Math.max(2, Math.ceil((safeCount / 10) * costs.subjectivePer10));
  }
  return Math.max(2, Math.ceil((safeCount / 10) * ((costs.mcqPer10 + costs.subjectivePer10) / 2)));
}

export function estimatePresentationCredits(
  slideCount: number,
  costs = DEFAULT_PLATFORM_CONFIG.creditCosts,
): number {
  const safeSlides = Math.max(1, Math.min(40, slideCount));
  return Math.max(2, Math.ceil((safeSlides / 10) * costs.slidesPer10));
}
