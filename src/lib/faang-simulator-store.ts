export type RoleTrack =
  | "sde-intern"
  | "sde-1"
  | "sde-2"
  | "backend"
  | "frontend"
  | "system-design";

export type BillingPlan = "free" | "pro";

export interface InterviewSnapshot {
  id: string;
  date: string;
  roleTrack: RoleTrack;
  overallScore: number;
  communicationScore: number;
  technicalScore: number;
  confidenceScore: number;
  weakAreas: string[];
  strengths: string[];
  improvementPercentage: number;
}

export interface DailyChallenge {
  date: string;
  title: string;
  prompt: string;
  focusArea: string;
}

export interface SimulatorProfile {
  activeTrack: RoleTrack;
  billingPlan: BillingPlan;
  level: number;
  xp: number;
  streak: number;
  lastActiveDate: string;
  interviewsThisWeek: number;
  weaknessCounts: Record<string, number>;
  skillTrend: {
    communication: number[];
    technical: number[];
    confidence: number[];
  };
  interviewHistory: InterviewSnapshot[];
  dailyChallenge: DailyChallenge | null;
}

const PROFILE_KEY = "career-compass.faangSimulatorProfile";
const FREE_WEEKLY_INTERVIEW_LIMIT = 3;

const DEFAULT_PROFILE: SimulatorProfile = {
  activeTrack: "sde-intern",
  billingPlan: "free",
  level: 1,
  xp: 0,
  streak: 0,
  lastActiveDate: "",
  interviewsThisWeek: 0,
  weaknessCounts: {},
  skillTrend: {
    communication: [],
    technical: [],
    confidence: [],
  },
  interviewHistory: [],
  dailyChallenge: null,
};

function canUseStorage() {
  return typeof window !== "undefined" && !!window.localStorage;
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function normalizeTrack(value: unknown): RoleTrack {
  const allowed: RoleTrack[] = ["sde-intern", "sde-1", "sde-2", "backend", "frontend", "system-design"];
  return allowed.includes(value as RoleTrack) ? (value as RoleTrack) : "sde-intern";
}

function normalizePlan(value: unknown): BillingPlan {
  return value === "pro" ? "pro" : "free";
}

function normalizeNumberArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is number => typeof item === "number" && Number.isFinite(item)).slice(-12) : [];
}

function normalizeProfile(raw: unknown): SimulatorProfile {
  if (!raw || typeof raw !== "object") return DEFAULT_PROFILE;
  const source = raw as Partial<SimulatorProfile>;

  return {
    activeTrack: normalizeTrack(source.activeTrack),
    billingPlan: normalizePlan(source.billingPlan),
    level: typeof source.level === "number" && source.level > 0 ? source.level : 1,
    xp: typeof source.xp === "number" && source.xp >= 0 ? source.xp : 0,
    streak: typeof source.streak === "number" && source.streak >= 0 ? source.streak : 0,
    lastActiveDate: typeof source.lastActiveDate === "string" ? source.lastActiveDate : "",
    interviewsThisWeek: typeof source.interviewsThisWeek === "number" && source.interviewsThisWeek >= 0 ? source.interviewsThisWeek : 0,
    weaknessCounts: source.weaknessCounts && typeof source.weaknessCounts === "object" ? source.weaknessCounts : {},
    skillTrend: {
      communication: normalizeNumberArray(source.skillTrend?.communication),
      technical: normalizeNumberArray(source.skillTrend?.technical),
      confidence: normalizeNumberArray(source.skillTrend?.confidence),
    },
    interviewHistory: Array.isArray(source.interviewHistory) ? source.interviewHistory.slice(-50) as InterviewSnapshot[] : [],
    dailyChallenge: source.dailyChallenge && typeof source.dailyChallenge === "object"
      ? {
        date: typeof source.dailyChallenge.date === "string" ? source.dailyChallenge.date : todayKey(),
        title: typeof source.dailyChallenge.title === "string" ? source.dailyChallenge.title : "Daily Interview Challenge",
        prompt: typeof source.dailyChallenge.prompt === "string" ? source.dailyChallenge.prompt : "Explain a project you built and quantify its impact.",
        focusArea: typeof source.dailyChallenge.focusArea === "string" ? source.dailyChallenge.focusArea : "impact",
      }
      : null,
  };
}

function readProfile(): SimulatorProfile {
  if (!canUseStorage()) return DEFAULT_PROFILE;
  const value = window.localStorage.getItem(PROFILE_KEY);
  if (!value) return DEFAULT_PROFILE;

  try {
    return normalizeProfile(JSON.parse(value));
  } catch {
    return DEFAULT_PROFILE;
  }
}

function writeProfile(profile: SimulatorProfile) {
  if (!canUseStorage()) return;
  window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

function getWeeklyCount(history: InterviewSnapshot[]) {
  const now = Date.now();
  const weekAgo = now - (7 * 24 * 60 * 60 * 1000);
  return history.filter((item) => new Date(item.date).getTime() >= weekAgo).length;
}

function computeDailyChallenge(profile: SimulatorProfile): DailyChallenge {
  const topWeakArea = Object.entries(profile.weaknessCounts)
    .sort((a, b) => b[1] - a[1])[0]?.[0] || "impact";

  const trackLabel = {
    "sde-intern": "SDE Intern",
    "sde-1": "SDE 1",
    "sde-2": "SDE 2",
    backend: "Backend",
    frontend: "Frontend",
    "system-design": "System Design",
  }[profile.activeTrack];

  return {
    date: todayKey(),
    title: `${trackLabel} Daily Challenge`,
    prompt: `Practice a ${topWeakArea}-focused answer for your ${trackLabel} path. Use one project, one decision, and one measurable outcome.`,
    focusArea: topWeakArea,
  };
}

function updateStreak(profile: SimulatorProfile) {
  const today = todayKey();
  if (!profile.lastActiveDate) {
    profile.streak = 1;
    profile.lastActiveDate = today;
    return;
  }

  const diffDays = Math.floor((new Date(today).getTime() - new Date(profile.lastActiveDate).getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays <= 0) return;
  profile.streak = diffDays === 1 ? profile.streak + 1 : 1;
  profile.lastActiveDate = today;
}

export const faangSimulatorStore = {
  getProfile() {
    const profile = normalizeProfile(readProfile());
    if (!profile.dailyChallenge || profile.dailyChallenge.date !== todayKey()) {
      profile.dailyChallenge = computeDailyChallenge(profile);
      writeProfile(profile);
    }
    return profile;
  },
  setActiveTrack(track: RoleTrack) {
    const profile = this.getProfile();
    profile.activeTrack = track;
    profile.dailyChallenge = computeDailyChallenge(profile);
    writeProfile(profile);
    return profile;
  },
  setBillingPlan(plan: BillingPlan) {
    const profile = this.getProfile();
    profile.billingPlan = plan;
    writeProfile(profile);
    return profile;
  },
  canStartInterview() {
    const profile = this.getProfile();
    const weeklyCount = getWeeklyCount(profile.interviewHistory);
    if (profile.billingPlan === "pro") {
      return { allowed: true, remaining: null as number | null };
    }
    return {
      allowed: weeklyCount < FREE_WEEKLY_INTERVIEW_LIMIT,
      remaining: Math.max(0, FREE_WEEKLY_INTERVIEW_LIMIT - weeklyCount),
    };
  },
  recordInterview(snapshot: Omit<InterviewSnapshot, "id" | "date" | "improvementPercentage">) {
    const profile = this.getProfile();
    const lastScore = profile.interviewHistory[profile.interviewHistory.length - 1]?.overallScore ?? snapshot.overallScore;
    const improvementPercentage = lastScore === 0 ? 0 : Math.round(((snapshot.overallScore - lastScore) / Math.max(lastScore, 1)) * 100);

    const item: InterviewSnapshot = {
      ...snapshot,
      id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `interview-${Date.now()}`,
      date: new Date().toISOString(),
      improvementPercentage,
    };

    profile.interviewHistory = [...profile.interviewHistory.slice(-49), item];
    profile.skillTrend.communication = [...profile.skillTrend.communication.slice(-11), snapshot.communicationScore];
    profile.skillTrend.technical = [...profile.skillTrend.technical.slice(-11), snapshot.technicalScore];
    profile.skillTrend.confidence = [...profile.skillTrend.confidence.slice(-11), snapshot.confidenceScore];
    profile.interviewsThisWeek = getWeeklyCount(profile.interviewHistory);

    snapshot.weakAreas.forEach((area) => {
      profile.weaknessCounts[area] = (profile.weaknessCounts[area] || 0) + 1;
    });

    profile.xp += Math.max(10, Math.round(snapshot.overallScore / 4));
    profile.level = Math.max(1, Math.floor(profile.xp / 100) + 1);
    updateStreak(profile);
    profile.dailyChallenge = computeDailyChallenge(profile);

    writeProfile(profile);
    return profile;
  },
  clear() {
    if (!canUseStorage()) return;
    window.localStorage.removeItem(PROFILE_KEY);
  },
};
