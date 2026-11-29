export type WeeklyGoalHours = 10 | 14 | 20;

export type StartingClass = 'estudioso' | 'praticante' | 'resiliente';

export type Rank = 'E' | 'D' | 'C' | 'B' | 'A' | 'S';

export type SubjectSlug = 'enem-2027' | 'ads' | 'ingles' | 'filosofia';

export interface HunterProfile {
  user_id: string;
  hunter_name: string;
  weekly_goal_hours: WeeklyGoalHours;
  starting_class: StartingClass;
  global_level: number;
  global_xp: number;
  rank: Rank;
  int: number;
  agi: number;
  vit: number;
  per: number;
  dis: number;
  ret: number;
  created_at?: string;
  updated_at?: string;
}

export interface Subject {
  id: string;
  user_id: string;
  slug: string;
  name: string;
  active: boolean;
  level: number;
  xp: number;
  rank: Rank;
  created_at?: string;
}

export interface Evidence {
  id: string;
  user_id: string;
  subject_id: string;
  note: string;
  xp_gained: number;
  created_at?: string;
}
