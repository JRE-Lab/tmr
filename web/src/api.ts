// src/api.ts
// Typed client for the TMR Fastify API. The deterministic engine is the source
// of truth: these types mirror the JSON shapes the server returns verbatim
// (src/server/app.ts). The UI only *displays* what comes back here — it never
// recomputes a score.

// ---------------------------------------------------------------------------
// Shared primitives
// ---------------------------------------------------------------------------

export interface Address {
  line1: string;
  city: string;
  state: string;
  zip: string;
}

export type QuadrantKey =
  | "golden_handcuffs"
  | "hot_both"
  | "distress_retail"
  | "cold";

export type Confidence = "high" | "medium" | "low";

export interface Band {
  key: string;
  label: string;
  min: number;
  blurb: string;
}

export interface QuadrantMeta {
  label: string;
  blurb: string;
  tone: "sage" | "brass" | "ember" | "muted";
}

// ---------------------------------------------------------------------------
// GET /api/overview
// ---------------------------------------------------------------------------

export interface OverviewRun {
  id?: string;
  farmName: string;
  zips: string[];
  dataMode: string;
  llmMode: string;
  model?: string;
  startedAt: string;
}

export interface Counts {
  scanned: number;
  scored: number;
  contacted: number;
}

export interface ScatterPoint {
  propertyId: string;
  address: Address;
  estimatedValue: number | null;
  traditional: number;
  creative: number;
  topSignal: string | null;
  quadrant: QuadrantKey;
}

export type QuadrantMix = Record<QuadrantKey, number>;

export interface Pick {
  propertyId: string;
  address: Address;
  owner?: string;
  traditional: number;
  creative: number;
  priority: number;
  primary: boolean;
  contactable: boolean;
  phones: string[];
  emails: string[];
}

export interface Guide {
  traditionalBands: Band[];
  creativeLevels: Band[];
  quadrants: Record<QuadrantKey, QuadrantMeta>;
}

export interface Overview {
  run: OverviewRun | null;
  counts: Counts;
  scatter: ScatterPoint[];
  quadrantMix: QuadrantMix;
  picks: Pick[];
  guide: Guide;
}

// ---------------------------------------------------------------------------
// GET /api/leads
// ---------------------------------------------------------------------------

export interface LeadRow {
  propertyId: string;
  rank: number;
  // Geocoded position from the engine's lead.geo; null when not geocoded. Used
  // by the Map tab to plot the farm. Display-only — the engine owns the value.
  lat: number | null;
  lng: number | null;
  address: Address;
  owner: string;
  entityType: "person" | "llc" | "trust" | "unknown";
  traditional: number;
  creative: number;
  topSignal: string | null;
  structures: string[];
  hasPhone: boolean;
  hasEmail: boolean;
  estimatedValue: number | null;
  band: string;
  creativeLevel: string;
  quadrant: QuadrantKey;
  confidence: Confidence;
}

// ---------------------------------------------------------------------------
// GET /api/movers
// ---------------------------------------------------------------------------

export interface Mover {
  propertyId: string;
  address: Address;
  traditional: number;
  creative: number;
  traditionalDelta: number;
  creativeDelta: number;
  isNew: boolean;
  newSignals: string[];
  topSignal: string | null;
}

export interface MoversResponse {
  from: string | null;
  to: string | null;
  movers: Mover[];
}

// ---------------------------------------------------------------------------
// GET /api/leads/:id
// ---------------------------------------------------------------------------

export interface Signal {
  key: string;
  label: string;
  weight: number;
  evidence: string;
}

export interface ScoredLead {
  propertyId: string;
  address: Address;
  owner: {
    names: string[];
    entityType: "person" | "llc" | "trust" | "unknown";
    absentee: boolean;
    mailingZip?: string;
  };
  property: {
    estimatedValue?: number;
    yearBuilt?: number;
    ownershipYears?: number;
    equityPercent?: number;
    wildfireRiskScore?: number;
  };
  loan?: {
    balance?: number;
    estimatedRate?: number;
    estimatedMonthlyPayment?: number;
    loanType: "conventional" | "fha" | "va" | "usda" | "unknown";
    hasOpenLien: boolean;
    assumable?: boolean;
  };
  signals: Signal[];
  scores: { traditional: number; creative: number };
  topSignals: string[];
  creativeStructures?: string[];
  contact?: { phones: string[]; emails: string[]; dncFiltered: boolean };
  comps?: Array<{ address: string; soldPrice: number; soldDate: string }>;
}

export interface ScoreFactor {
  key: string;
  label: string;
  weight: number;
  points: number;
  evidence: string;
}

export interface ScoreBreakdown {
  traditional: {
    total: number;
    rawTotal: number;
    cap: number;
    pointsPerWeight: number;
    sumWeights: number;
    factors: ScoreFactor[];
  };
  creative: {
    total: number;
    structures: string[];
    hasLowRateLockIn: boolean;
  };
}

export interface LeadQuality {
  completeness: number;
  confidence: Confidence;
  contactable: boolean;
}

export interface Contact {
  phones: string[];
  phoneDetails?: Array<{ number: string; type?: string }>;
  emails: string[];
  dncFiltered: boolean;
}

export interface Comp {
  address: string;
  soldPrice: number;
  soldDate: string;
}

export interface Brief {
  whyNow: string;
  ownerStory: string;
  recommendedApproach: string;
  suggestedStructure: string;
  openingScript: string;
  riskFlags: string[];
}

export interface CadenceStep {
  step: number;
  offsetDays: number;
  channel: "mail" | "email" | "sms" | "call";
  purpose: string;
}

export interface Cadence {
  track: string;
  quadrant: QuadrantKey;
  steps: CadenceStep[];
}

export interface Outreach {
  directMail: string;
  sms: string;
  email: string;
  cadence?: Cadence;
}

export interface Deal {
  structure: string;
  math: Record<string, number>;
  offerDraft: string;
  homeownerPitch: string;
}

export interface LeadDetail {
  lead: ScoredLead;
  breakdown: ScoreBreakdown;
  quality: LeadQuality;
  contact: Contact | null;
  comps: Comp[];
  brief: Brief | null;
  outreach: Outreach | null;
  deal: Deal | null;
}

// ---------------------------------------------------------------------------
// POST /api/runs
// ---------------------------------------------------------------------------

export interface RunResult {
  ok: boolean;
  runId: string;
  counts: Counts | null;
  startedAt: string | null;
}

// POST /api/leads/:id/outcome
export type OutcomeStatus = "contacted" | "listed" | "closed" | "dead";

// ---------------------------------------------------------------------------
// Fetch helpers
// ---------------------------------------------------------------------------

import { getToken, clearSession, notifyUnauthorized } from "./lib/auth";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export interface LoginResult {
  token: string;
  user: string;
  expiresIn: number;
}

async function errorDetail(res: Response, fallback: string): Promise<string> {
  try {
    const body = await res.json();
    if (body && typeof body === "object" && "error" in body) {
      return String((body as { error: unknown }).error);
    }
  } catch {
    // non-JSON error body — keep fallback
  }
  return fallback;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const res = await fetch(path, {
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  if (!res.ok) {
    // Session expired / not logged in: drop the session and let the shell show login.
    if (res.status === 401) {
      clearSession();
      notifyUnauthorized();
    }
    throw new ApiError(await errorDetail(res, res.statusText), res.status);
  }
  return (await res.json()) as T;
}

// Login is intentionally NOT routed through request(): a 401 here means "wrong
// password", handled inline by the form — it must not trip the global redirect.
async function login(username: string, password: string): Promise<LoginResult> {
  const res = await fetch("/api/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) {
    throw new ApiError(await errorDetail(res, "Login failed"), res.status);
  }
  return (await res.json()) as LoginResult;
}

export const api = {
  login,
  overview: () => request<Overview>("/api/overview"),
  leads: () => request<LeadRow[]>("/api/leads"),
  movers: () => request<MoversResponse>("/api/movers"),
  lead: (id: string) => request<LeadDetail>(`/api/leads/${encodeURIComponent(id)}`),
  run: () => request<RunResult>("/api/runs", { method: "POST" }),
  // The outcome endpoint may not exist yet — callers tolerate a 404.
  outcome: (id: string, status: OutcomeStatus, note: string) =>
    request<{ ok: boolean }>(`/api/leads/${encodeURIComponent(id)}/outcome`, {
      method: "POST",
      body: JSON.stringify({ status, note }),
    }),
};
