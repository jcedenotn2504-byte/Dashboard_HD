export type AgentStatus = "online" | "offline";

export interface Agent {
  id: string;
  hostname: string;
  ip_address: string | null;
  operating_system: string | null;
  windows_version: string | null;
  status: AgentStatus;
  first_seen: string;
  last_seen: string | null;
  cpu_model: string | null;
  ram_total_gb: number | null;
  disk_total_gb: number | null;
  disk_free_gb: number | null;
  software_count: number;
}

export interface SoftwareItem {
  id: number;
  agent_id: string;
  hostname: string | null;
  name: string;
  version: string | null;
  publisher: string | null;
  install_date: string | null;
  source: string | null;
  observed_at: string;
}

export interface AlertItem {
  id: number;
  agent_id: string | null;
  severity: "info" | "warning" | "critical";
  alert_type: string;
  message: string;
  is_active: boolean;
  created_at: string;
  resolved_at: string | null;
}

export type CommandType = "cmd" | "powershell" | "reboot" | "shutdown" | "screenshot";
export type CommandStatus = "pending" | "running" | "completed" | "failed" | "cancelled";

export interface CommandCreateRequest {
  agent_id: string;
  command_type: CommandType;
  payload?: string | null;
}

export interface CommandItem {
  id: number;
  agent_id: string;
  hostname: string | null;
  command_type: CommandType;
  payload: string | null;
  status: CommandStatus;
  created_at: string;
  updated_at: string | null;
  exit_code: number | null;
  stdout: string | null;
  stderr: string | null;
  completed_at: string | null;
}

export interface ProcessItem {
  pid: number;
  name: string | null;
  username: string | null;
  status: string | null;
  cpu_percent: number | null;
  memory_percent: number | null;
}

export interface ServiceItem {
  name: string;
  display_name: string | null;
  status: string | null;
  start_type: string | null;
}

export interface MetricItem {
  id: number;
  agent_id: string;
  cpu_usage_percent: number | null;
  ram_usage_percent: number | null;
  disk_usage_percent: number | null;
  disk_free_gb: number | null;
  process_count: number | null;
  service_count: number | null;
  created_at: string;
}

export interface MonitoringSummary {
  agent_id: string;
  metric: MetricItem | null;
  processes: ProcessItem[];
  services: ServiceItem[];
}

export interface TokenResponse {
  access_token: string;
  token_type: "bearer";
  username: string;
  role: string;
}

export interface MeResponse {
  username: string;
  role: string;
}

export interface AuditLogItem {
  id: number;
  username: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  ip_address: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}
