export type QuestionType = 'choice' | 'fill' | 'solution';
export type Difficulty = 'basic' | 'medium';
export type PracticeMode = 'fast' | 'deep';

export interface QuestionOption {
  label: 'A' | 'B' | 'C' | 'D';
  latex: string;
}

export interface Question {
  id: string;
  module: string;
  knowledge_point: string;
  type: QuestionType;
  difficulty: Difficulty;
  stem_latex: string;
  options?: QuestionOption[];
  answer: string;
  answer_alternatives?: string[];
  hints: [string, string, string];
  image?: string;
  source: string;
}

export interface AttemptRecord {
  id: string;
  questionId: string;
  mode: PracticeMode;
  userAnswer: string;
  isCorrect: boolean;
  overridden: boolean;
  hintsUsed: number; // 0 - 3
  durationMs: number;
  aiReason?: string;
  timestamp: number;
}

export type AIProvider = 'openai_compatible' | 'gemini' | 'claude' | 'mock';

export type FastFillStrategy = 'wait_ai' | 'self_check_async';

export interface AppSettings {
  provider: AIProvider;
  baseUrl: string;
  apiKey: string;
  model: string;
  gradingRules: string;
  soundEnabled: boolean;
  vibrateEnabled: boolean;
  fastFillStrategy: FastFillStrategy;
}

export interface RecognitionResult {
  latex: string;
  latencyMs: number;
  raw?: string;
}

export interface GradeResult {
  isCorrect: boolean;
  method: 'rule' | 'numeric' | 'ai' | 'self';
  reason: string;
  latencyMs: number;
}
