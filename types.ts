
export interface UserProfile {
  name: string;
  mobile: string;
  password?: string; // Optional for legacy support, but required for new accounts
  monthlyIncome: number;
  country: string;
  profilePicture?: string; // Base64 string
}

export interface Expense {
  id: string;
  amount: number;
  category: string;
  date: string; // ISO format
  description: string;
}

export interface Subscription {
  id: string;
  name: string;
  amount: number;
  lastUsedDate: string;
  category: string;
  isEssential: boolean;
}

export interface PendingPurchase {
  id: string;
  name: string;
  amount: number;
  createdAt: string; // ISO
  description: string;
}

export interface ViceGoal {
  goalName: string;
  targetAmount: number;
  currentSavings: number;
  viceName: string;
  vicePrice: number;
}

export interface UserStats {
  points: number;
  level: number;
  badges: string[];
}

export interface Reward {
  id: string;
  name: string;
  description: string;
  cost: number;
  icon: string;
  category: 'badge' | 'perk' | 'theme' | 'feature';
}

export enum AppTab {
  DASHBOARD = 'dashboard',
  HISTORY = 'history',
  PLANNER = 'planner',
  SCANNER = 'scanner',
  EDITOR = 'editor',
  SETTINGS = 'settings',
  REWARDS = 'rewards',
  ADVISOR = 'advisor',
  TRAVEL = 'travel'
}

export type AppFeature = 'voice' | 'splitter' | 'advisor' | 'planner' | 'editor' | 'daily_bonus' | 'travel';

export interface AppSettings {
  weeklyLimit: number;
  travelWeeklyLimit: number;
  phoneNumber: string;
  monthlyIncome: number;
  country: string;
  currencySymbol: string;
  language: string;
  theme: 'light' | 'dark';
  seasonalTheme: 'spring' | 'summer' | 'autumn' | 'winter';
}

export interface CountryConfig {
  name: string;
  code: string;
  flag: string;
  currency: string;
  symbol: string;
  callingCode: string;
  locale: string;
  translations: Record<string, string>;
}
