import type { ChallengeResult, ChallengeSpec, Exercise, Friend, Sharing, Targets } from "../src/challenges/metrics.ts";

export type Me = { id: string; username: string; isPro: boolean; units: string };

export type Challenge = {
  id: string;
  title: string;
  message: string;
  spec: ChallengeSpec;
  dueInMinutes: number;
  status: string;
  createdAt: string;
};

export type InviteLink = { token: string; expiresAt: string };
type Progress = { dueAt: string | null; completedAt: string | null; result: ChallengeResult | null; place: number | null };
export type ReceivedChallenge = Challenge & Progress & { sender: string; starter: boolean };
export type SentChallenge = Challenge & Progress & { needsSlot: boolean; recipient: string | null; invite: InviteLink | null; sentTo: string | null };
export type ChallengeRequest = Challenge & { sender: string; token: string };
export type Challenges = { sent: SentChallenge[]; requests: ChallengeRequest[]; received: ReceivedChallenge[]; deliveryError: "reconnect" | "hevy" | "full" | null };
export type Forecast = { forecast: "has_slot" | "room" | "full" };

export type Invite =
  | { state: "taken" }
  | { state: "expired" }
  | {
      state: "open" | "own" | "accepted";
      sender: string;
      /** Sent by the app itself, for practice. */
      starter: boolean;
      units: string;
      challenge: Pick<Challenge, "title" | "message" | "spec" | "dueInMinutes">;
    };

export type SharingWith = { pairId: string; sender: string; sharing: Sharing };

export type NewChallenge = {
  toUserId?: string;
  title: string;
  message: string;
  dueInMinutes: number;
  exercises: (Targets & { templateId: string })[];
};

export type Notification = { id: string; title: string; body: string; createdAt: string; readAt: string | null };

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
  challenges: () => request<Challenges>("/api/challenges"),
  createChallenge: (challenge: NewChallenge) => request<Challenge>("/api/challenges", challenge),
  renewInvite: (challengeId: string) => request<InviteLink>(`/api/challenges/${challengeId}/invite`, {}),
  deleteChallenge: (challengeId: string) => request<void>(`/api/challenges/${challengeId}/delete`, {}),
  invite: (token: string) => request<Invite>(`/api/invites/${encodeURIComponent(token)}`),
  acceptInvite: (token: string, sharing: Sharing) =>
    request<void>(`/api/invites/${encodeURIComponent(token)}/accept`, {
      sharing,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  notifications: () => request<{ items: Notification[] }>("/api/notifications").then((r) => r.items),
  markRead: (ids: string[]) => request<void>("/api/notifications/read", { ids }),
  pushKey: () => request<{ publicKey: string }>("/api/push/key"),
  subscribe: (subscription: PushSubscriptionJSON) => request<void>("/api/push/subscribe", subscription),
  unsubscribe: (endpoint: string) => request<void>("/api/push/unsubscribe", { endpoint }),
  declineInvite: (token: string) => request<void>(`/api/invites/${encodeURIComponent(token)}/decline`, {}),
  friends: () => request<{ friends: Friend[] }>("/api/friends").then((r) => r.friends),
  deleteAccount: () => request<{ routineEmptied: boolean }>("/api/account/delete", {}),
  forecast: () => request<Forecast>("/api/delivery"),
  retryDelivery: () => request<void>("/api/delivery/retry", {}),
  decline: (challengeId: string) => request<void>(`/api/challenges/${challengeId}/decline`, {}),
  doNext: (challengeId: string) => request<void>(`/api/challenges/${challengeId}/next`, {}),
  sharing: () => request<{ sharing: SharingWith[] }>("/api/sharing").then((r) => r.sharing),
  setSharing: (pairId: string, sharing: Sharing) => request<void>(`/api/sharing/${pairId}`, { sharing }),
};
