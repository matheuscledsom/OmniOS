export type WeeklyGoalHours = 10 | 14 | 20;

export type HunterClass = 'Estudioso' | 'Praticante' | 'Resiliente';

export type Rank = 'E' | 'D' | 'C' | 'B' | 'A' | 'S';

export type AttributeKey = 'INT' | 'AGI' | 'VIT' | 'PER' | 'DIS' | 'RET';

export interface HunterAttributes {
  INT: number;
  AGI: number;
  VIT: number;
  PER: number;
  DIS: number;
  RET: number;
}

export interface HunterProfile {
  user_id: string;
  display_name: string;
  hunter_class: HunterClass;
  global_level: number;
  weekly_hours_target: WeeklyGoalHours;
  attributes: HunterAttributes;
  updated_at?: string;
}

export interface Subject {
  id: string;
  user_id: string;
  name: string;
  target_goal: string;
  current_rank: Rank;
  subject_xp: number;
  subject_level: number;
  preferred_media?: string | null;
}

export type EvidenceType =
  | 'exercicio'
  | 'simulado_tri'
  | 'projeto_codigo'
  | 'redacao'
  | 'revisao_fsrs';

export interface StudyEvidence {
  id: string;
  user_id: string;
  subject_id: string;
  evidence_type: EvidenceType;
  xp_granted: number;
  attribute_boost: Partial<HunterAttributes>;
  notes?: string | null;
  score_achieved?: number | null;
  max_score?: number | null;
}

export type FlashcardState = 0 | 1 | 2 | 3;

export interface Flashcard {
  id: string;
  user_id: string;
  subject_id: string;
  front: string;
  back: string;
  source_origin: string;
  due_date: string;
  stability: number;
  difficulty: number;
  reps: number;
  state: FlashcardState;
  lapses: number;
  last_review: string | null;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
}

export type AvaLessonStatus = 'pendente' | 'concluido';
export type AvaVideoSource = 'youtube_api' | 'manual';

export interface AvaLesson {
  id: string;
  user_id: string;
  subject_id: string;
  order_index: number;
  title: string;
  status: AvaLessonStatus;
  duration_minutes: number;
  time_spent_seconds: number;
  video_source: AvaVideoSource | null;
  video_id: string | null;
  video_url: string | null;
  video_title: string | null;
  summary_md: string | null;
  dynamic_activity: Record<string, unknown> | null;
  last_accessed_at: string | null;
  completed_at: string | null;
  created_at?: string;
  updated_at?: string;
}

export type AvaQuestionFormat = 'objetiva' | 'aberta' | 'redacao' | 'codigo';
export type AvaQuestionDifficulty = 'facil' | 'media' | 'dificil';
export type AvaVerificationStatus = 'pending' | 'verified' | 'discarded';

export interface AvaQuestion {
  id: string;
  user_id: string;
  subject_id: string;
  lesson_id: string | null;
  format: AvaQuestionFormat;
  difficulty: AvaQuestionDifficulty;
  statement: string;
  options: Record<string, string> | null;
  correct_option: 'A' | 'B' | 'C' | 'D' | 'E' | null;
  rubric: Record<string, unknown> | null;
  explanation: string | null;
  verification_status: AvaVerificationStatus;
  created_at?: string;
}

export type AvaAssessmentKind = 'exercicio_aula' | 'simulado' | 'prova_avs';
export type AvaAssessmentStatus = 'em_andamento' | 'concluido';
export type AvaConfidence = 'certeza' | 'duvida' | 'chute';

export interface AvaAssessment {
  id: string;
  user_id: string;
  subject_id: string;
  lesson_id: string | null;
  kind: AvaAssessmentKind;
  title: string;
  status: AvaAssessmentStatus;
  score_achieved: number | null;
  max_score: number | null;
  evidence_id: string | null;
  scheduled_for: string | null;
  printed_at: string | null;
  started_at?: string;
  completed_at: string | null;
  created_at?: string;
}

export interface AvaAssessmentItem {
  id: string;
  user_id: string;
  assessment_id: string;
  question_id: string;
  position: number;
  is_review_topic: boolean;
  user_answer: string | null;
  confidence: AvaConfidence | null;
  is_correct: boolean | null;
  score: number | null;
  ai_feedback: string | null;
  answered_at: string | null;
}
