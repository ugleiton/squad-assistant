export class ApiError extends Error {
  /** `code` is translated by the UI (`errors.<code>`); `text` is a message from the server. */
  constructor(public status: number, public code: string, public text?: string) {
    super(text ?? code);
  }
}

/** Fired when the session ended or a temporary password must be replaced. */
export const AUTH_EVENT = "squad:auth";

async function toError(res: Response): Promise<ApiError> {
  const detail = await res.json().then((b) => b?.detail, () => undefined);
  if (detail?.code) return new ApiError(res.status, detail.code);
  if (typeof detail === "string") return new ApiError(res.status, "generic", detail);
  return new ApiError(res.status, res.status === 422 ? "validation" : res.status >= 500 ? "server" : "generic");
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => { throw new ApiError(0, "network"); });
  if (!res.ok) {
    const error = await toError(res);
    if (path !== "/auth/me" && ["not_authenticated", "password_change_required"].includes(error.code)) {
      window.dispatchEvent(new Event(AUTH_EVENT));
    }
    throw error;
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const api = {
  get: <T,>(p: string) => request<T>("GET", p),
  post: <T,>(p: string, b?: unknown) => request<T>("POST", p, b),
  put: <T,>(p: string, b: unknown) => request<T>("PUT", p, b),
  del: (p: string) => request<void>("DELETE", p),
};

export type Role = "admin" | "editor";
export type User = {
  id: number; name: string; username: string; role: Role; active: boolean;
  must_change_password: boolean; last_login_at: string | null;
};
export type ChatConnection = {
  id: number; name: string; provider: "slack" | "mattermost"; base_url?: string | null;
  bot_user_id?: string | null; has_token: boolean;
};
export type GitLabConnection = { id: number; name: string; base_url: string; has_token: boolean };
export type Member = {
  id: number; name: string; chat_user_id?: string | null; chat_username?: string | null;
  gitlab_username?: string | null;
};
export type Squad = { id: number; name: string; member_ids: number[] };
export type ReviewAssistant = {
  id: number; name: string; enabled: boolean; language: string; chat_connection_id: number;
  channel_id: string; gitlab_connection_id: number; gitlab_projects: string[]; squad_ids: number[];
  scan_interval_minutes: number; scan_lookback_hours: number; emojis: Record<string, string>;
  features: Record<string, boolean>; webhook_url: string;
};
export type ReviewThread = {
  id: number; gitlab_project: string; mr_iid: number; mr_url: string; state: string;
  last_pipeline_status: string | null; updated_at: string;
};
export type Schedule = { weekday: number; time: string };
export type DailyAssistant = {
  id: number; name: string; enabled: boolean; language: string; timezone: string;
  delivery: "bot" | "webhook"; chat_connection_id?: number | null; channel_id?: string | null;
  webhook_platform?: ChatConnection["provider"] | null;
  webhook_url?: string | null; has_webhook_url?: boolean; lead_time_minutes: number;
  rotation_mode: "none" | "daily" | "weekly"; meeting_url?: string | null;
  message_template?: string | null; schedules: Schedule[];
  participants: { member_id: number; order: number; active: boolean }[];
  current_facilitator_id?: number | null;
};
export type Meta = {
  version: string; languages: string[]; default_language: string;
  review_emojis: Record<string, string>; review_features: Record<string, boolean>;
};
