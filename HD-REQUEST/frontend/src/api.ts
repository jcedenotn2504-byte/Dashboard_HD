import type {
  Agent,
  AlertItem,
  AuditLogItem,
  CommandCreateRequest,
  CommandItem,
  MeResponse,
  MonitoringSummary,
  SoftwareItem,
  TokenResponse
} from "./types";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";
const TOKEN_KEY = "hd_request_token";

export function getToken() {
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) {
    window.localStorage.setItem(TOKEN_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {})
    },
    ...init
  });
  if (!response.ok) {
    throw new Error(`API ${response.status}: ${response.statusText}`);
  }
  return response.json() as Promise<T>;
}

export const api = {
  baseUrl: API_BASE_URL,
  login: (username: string, password: string) =>
    request<TokenResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password })
    }),
  me: () => request<MeResponse>("/auth/me"),
  agents: () => request<Agent[]>("/agents"),
  agent: (agentId: string) => request<Agent>(`/agents/${encodeURIComponent(agentId)}`),
  software: (agentId?: string, search?: string) => {
    const params = new URLSearchParams();
    if (agentId) params.set("agent_id", agentId);
    if (search) params.set("search", search);
    const query = params.toString();
    return request<SoftwareItem[]>(`/software${query ? `?${query}` : ""}`);
  },
  alerts: () => request<AlertItem[]>("/alerts"),
  commands: (agentId?: string) => {
    const query = agentId ? `?agent_id=${encodeURIComponent(agentId)}` : "";
    return request<CommandItem[]>(`/commands${query}`);
  },
  createCommand: (payload: CommandCreateRequest) =>
    request<CommandItem>("/commands", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  monitoring: (agentId: string) => request<MonitoringSummary>(`/monitoring/${encodeURIComponent(agentId)}`),
  remoteStatus: (agentId: string) => request<{ agent_id: string; connected: boolean }>(`/remote/${encodeURIComponent(agentId)}/status`),
  auditLogs: () => request<AuditLogItem[]>("/audit-logs")
};
