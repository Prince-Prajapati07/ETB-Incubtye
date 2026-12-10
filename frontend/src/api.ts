export type User = {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
};
export type Session = { token: string; user: User };
export type Category = "concert" | "conference" | "sports" | "theatre";
export type Event = {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  ticketPrice: number;
  seatsAvailable: number;
};
export type Booking = {
  id: string;
  tickets: number;
  totalPrice: number;
  status: "confirmed" | "cancelled";
  bookedAt: string;
  event: Event;
};
const key = "gather-session";
export function readSession(): Session | null {
  try {
    const value = JSON.parse(
      localStorage.getItem(key) || "null",
    ) as Session | null;
    return value?.token &&
      value.user?.id &&
      ["user", "admin"].includes(value.user.role)
      ? value
      : null;
  } catch {
    return null;
  }
}
export function saveSession(value: Session | null) {
  if (value) localStorage.setItem(key, JSON.stringify(value));
  else localStorage.removeItem(key);
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = readSession()?.token;
  const headers = new Headers(options.headers);
  if (options.body) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", "Bearer " + token);
  const response = await fetch(
    (import.meta.env.VITE_API_URL || "/api") + path,
    { ...options, headers },
  );
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/auth/")) {
      saveSession(null);
      window.location.assign("/login");
    }
    throw new ApiError(
      response.status,
      body?.error?.message || "Request failed. Please try again.",
    );
  }
  return body as T;
}
export const message = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";
export const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
export const dateTime = (value: string) =>
  new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
