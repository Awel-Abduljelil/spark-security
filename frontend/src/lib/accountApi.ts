import axios from "axios";

export interface AccountUser {
  id: number;
  email: string;
  fullName: string;
  phone: string;
}

export interface AccountEnrollment {
  id: number;
  reference: string;
  status: string;
  amount: number;
  createdAt: number;
  course: { title: string; slug: string };
  cohort: { id: number; label: string | null; startDate: string | null } | null;
  progress: { completedWeeks: number; totalWeeks: number };
}

export interface AccountEnrollmentDetail extends AccountEnrollment {
  decidedAt: number | null;
  accessNote: string | null;
  weeks: Array<{
    id: string;
    title: string;
    topics: string[];
    completed: boolean;
  }>;
}

export interface AccountNotification {
  id: number;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: number | null;
  createdAt: number;
}

export class AccountApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "AccountApiError";
    this.status = status;
  }
}

const accountApi = axios.create({
  baseURL:
    import.meta.env.MODE === "test"
      ? (import.meta.env.VITE_API_URL?.replace(/\/+$/, "") ?? "")
      : "",
  withCredentials: true,
  headers: { "X-Requested-With": "spark" },
});

accountApi.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const url = error.config?.url ?? "";
      if (!/\/(login|register|me)(?:\?|$)/.test(url)) {
        const next = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        window.location.assign(`/login?next=${encodeURIComponent(next)}`);
      }
    }
    return Promise.reject(error);
  },
);

function normalizedError(error: unknown): Error {
  if (axios.isAxiosError(error)) {
    const body: unknown = error.response?.data;
    const message =
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      typeof body.error === "string"
        ? body.error
        : "The account request failed. Please try again.";
    return new AccountApiError(error.response?.status ?? 0, message);
  }
  return new AccountApiError(0, "The account request failed. Please try again.");
}

async function request<T>(operation: () => Promise<{ data: T }>): Promise<T> {
  try {
    return (await operation()).data;
  } catch (error) {
    throw normalizedError(error);
  }
}

export function getMe(): Promise<{ user: AccountUser }> {
  return request(() => accountApi.get("/api/app/account/me"));
}

export function loginAccount(
  email: string,
  password: string,
): Promise<{ user: AccountUser }> {
  return request(() =>
    accountApi.post("/api/app/account/login", { email, password }),
  );
}

export function registerAccount(input: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
}): Promise<{ user: AccountUser }> {
  return request(() => accountApi.post("/api/app/account/register", input));
}

export function logoutAccount(): Promise<{ ok: true }> {
  return request(() => accountApi.post("/api/app/account/logout"));
}

export function updateProfile(input: {
  fullName: string;
  phone: string;
}): Promise<{ user: AccountUser }> {
  return request(() => accountApi.patch("/api/app/account/me", input));
}

export function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: true }> {
  return request(() => accountApi.post("/api/app/account/password", input));
}

export function listAccountEnrollments(): Promise<{ items: AccountEnrollment[] }> {
  return request(() => accountApi.get("/api/app/account/enrollments"));
}

export function getAccountEnrollment(
  id: number,
): Promise<AccountEnrollmentDetail> {
  return request(() => accountApi.get(`/api/app/account/enrollments/${id}`));
}

export function setWeekProgress(
  id: number,
  weekId: string,
  completed: boolean,
): Promise<AccountEnrollmentDetail> {
  return request(() =>
    accountApi.patch(`/api/app/account/enrollments/${id}/progress`, {
      weekId,
      completed,
    }),
  );
}

export function listNotifications(): Promise<{
  items: AccountNotification[];
  unreadCount: number;
}> {
  return request(() => accountApi.get("/api/app/account/notifications"));
}

export function markNotificationRead(id: number): Promise<{ ok: true }> {
  return request(() =>
    accountApi.post(`/api/app/account/notifications/${id}/read`),
  );
}

export function markAllNotificationsRead(): Promise<{ ok: true }> {
  return request(() => accountApi.post("/api/app/account/notifications/read-all"));
}
