import type { ChallengeSpec, Exercise, Targets } from "../src/challenges/metrics.ts";

export type Me = { id: string; username: string; isPro: boolean; units: string };

export type Challenge = {
  id: string;
  title: string;
  message: string;
  spec: ChallengeSpec;
  dueInDays: number;
  status: string;
  createdAt: string;
};

export type NewChallenge = {
  title: string;
  message: string;
  dueInDays: number;
  exercises: (Targets & { templateId: string })[];
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "You seem to be offline. Check your connection and try again.");
  }
  if (!res.ok) {
    const { error } = await res.json().catch(() => ({ error: null }));
    throw new ApiError(res.status, error ?? "Something went wrong. Please try again.");
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const api = {
  me: () => request<Me>("/api/me"),
  logout: () => request<void>("/auth/logout", {}),
  exercises: () => request<{ exercises: Exercise[] }>("/api/exercises").then((r) => r.exercises),
  challenges: () => request<{ sent: Challenge[] }>("/api/challenges").then((r) => r.sent),
  createChallenge: (challenge: NewChallenge) => request<Challenge>("/api/challenges", challenge),
};
