DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'agent_status') THEN
    CREATE TYPE agent_status AS ENUM ('online', 'offline');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'command_status') THEN
    CREATE TYPE command_status AS ENUM ('pending', 'running', 'completed', 'failed', 'cancelled');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'command_type') THEN
    CREATE TYPE command_type AS ENUM ('cmd', 'powershell', 'reboot', 'shutdown', 'screenshot');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'alert_severity') THEN
    CREATE TYPE alert_severity AS ENUM ('info', 'warning', 'critical');
  END IF;
END $$;

ALTER TYPE command_type ADD VALUE IF NOT EXISTS 'screenshot';

CREATE TABLE IF NOT EXISTS roles (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  description VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  username VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  role_id BIGINT REFERENCES roles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agents (
  id VARCHAR(36) PRIMARY KEY,
  hostname VARCHAR(255) NOT NULL,
  ip_address VARCHAR(64),
  operating_system VARCHAR(255),
  windows_version VARCHAR(255),
  status agent_status NOT NULL DEFAULT 'offline',
  first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agent_inventory (
  id BIGSERIAL PRIMARY KEY,
  agent_id VARCHAR(36) NOT NULL UNIQUE REFERENCES agents(id) ON DELETE CASCADE,
  cpu_model VARCHAR(255),
  ram_total_gb DOUBLE PRECISION,
  disk_total_gb DOUBLE PRECISION,
  disk_free_gb DOUBLE PRECISION,
  operating_system VARCHAR(255),
  windows_version VARCHAR(255),
  architecture VARCHAR(80),
  raw_data JSONB,
  collected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agent_software (
  id BIGSERIAL PRIMARY KEY,
  agent_id VARCHAR(36) NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  version VARCHAR(120),
  publisher VARCHAR(255),
  install_date VARCHAR(32),
  uninstall_string TEXT,
  source VARCHAR(255),
  observed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_agent_software_identity UNIQUE (agent_id, name, version, publisher)
);

CREATE TABLE IF NOT EXISTS heartbeats (
  id BIGSERIAL PRIMARY KEY,
  agent_id VARCHAR(36) NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  ip_address VARCHAR(64),
  cpu_usage_percent DOUBLE PRECISION,
  ram_usage_percent DOUBLE PRECISION,
  disk_usage_percent DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agent_metrics (
  id BIGSERIAL PRIMARY KEY,
  agent_id VARCHAR(36) NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  cpu_usage_percent DOUBLE PRECISION,
  ram_usage_percent DOUBLE PRECISION,
  disk_usage_percent DOUBLE PRECISION,
  disk_free_gb DOUBLE PRECISION,
  process_count INTEGER,
  service_count INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agent_processes (
  id BIGSERIAL PRIMARY KEY,
  agent_id VARCHAR(36) NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  pid INTEGER NOT NULL,
  name VARCHAR(255),
  username VARCHAR(255),
  status VARCHAR(80),
  cpu_percent DOUBLE PRECISION,
  memory_percent DOUBLE PRECISION,
  observed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agent_services (
  id BIGSERIAL PRIMARY KEY,
  agent_id VARCHAR(36) NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  display_name VARCHAR(255),
  status VARCHAR(80),
  start_type VARCHAR(80),
  observed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS commands (
  id BIGSERIAL PRIMARY KEY,
  agent_id VARCHAR(36) NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  command_type command_type NOT NULL,
  payload TEXT,
  status command_status NOT NULL DEFAULT 'pending',
  requested_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS command_results (
  id BIGSERIAL PRIMARY KEY,
  command_id BIGINT NOT NULL UNIQUE REFERENCES commands(id) ON DELETE CASCADE,
  agent_id VARCHAR(36) NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  exit_code INTEGER,
  stdout TEXT,
  stderr TEXT,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS alerts (
  id BIGSERIAL PRIMARY KEY,
  agent_id VARCHAR(36) REFERENCES agents(id) ON DELETE CASCADE,
  severity alert_severity NOT NULL DEFAULT 'info',
  alert_type VARCHAR(120) NOT NULL,
  message TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT REFERENCES users(id),
  action VARCHAR(160) NOT NULL,
  entity_type VARCHAR(120),
  entity_id VARCHAR(120),
  ip_address VARCHAR(64),
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_agents_hostname ON agents(hostname);
CREATE INDEX IF NOT EXISTS ix_agents_ip_address ON agents(ip_address);
CREATE INDEX IF NOT EXISTS ix_agents_status ON agents(status);
CREATE INDEX IF NOT EXISTS ix_agents_last_seen ON agents(last_seen);
CREATE INDEX IF NOT EXISTS ix_agent_inventory_agent_id ON agent_inventory(agent_id);
CREATE INDEX IF NOT EXISTS ix_agent_software_agent_id ON agent_software(agent_id);
CREATE INDEX IF NOT EXISTS ix_agent_software_name ON agent_software(name);
CREATE INDEX IF NOT EXISTS ix_heartbeats_agent_id ON heartbeats(agent_id);
CREATE INDEX IF NOT EXISTS ix_heartbeats_created_at ON heartbeats(created_at);
CREATE INDEX IF NOT EXISTS ix_agent_metrics_agent_id ON agent_metrics(agent_id);
CREATE INDEX IF NOT EXISTS ix_agent_metrics_created_at ON agent_metrics(created_at);
CREATE INDEX IF NOT EXISTS ix_agent_processes_agent_id ON agent_processes(agent_id);
CREATE INDEX IF NOT EXISTS ix_agent_processes_observed_at ON agent_processes(observed_at);
CREATE INDEX IF NOT EXISTS ix_agent_services_agent_id ON agent_services(agent_id);
CREATE INDEX IF NOT EXISTS ix_agent_services_status ON agent_services(status);
CREATE INDEX IF NOT EXISTS ix_agent_services_observed_at ON agent_services(observed_at);
CREATE INDEX IF NOT EXISTS ix_commands_agent_id ON commands(agent_id);
CREATE INDEX IF NOT EXISTS ix_commands_status ON commands(status);
CREATE INDEX IF NOT EXISTS ix_command_results_agent_id ON command_results(agent_id);
CREATE INDEX IF NOT EXISTS ix_alerts_agent_id ON alerts(agent_id);
CREATE INDEX IF NOT EXISTS ix_alerts_is_active ON alerts(is_active);
CREATE INDEX IF NOT EXISTS ix_alerts_severity ON alerts(severity);
