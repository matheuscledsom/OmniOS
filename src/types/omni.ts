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
