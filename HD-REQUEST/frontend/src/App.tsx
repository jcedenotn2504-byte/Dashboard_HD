import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  FormControl,
  InputLabel,
  LinearProgress,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography
} from "@mui/material";
import AssessmentIcon from "@mui/icons-material/Assessment";
import DevicesIcon from "@mui/icons-material/Devices";
import HistoryIcon from "@mui/icons-material/History";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import LoginIcon from "@mui/icons-material/Login";
import MonitorHeartIcon from "@mui/icons-material/MonitorHeart";
import PowerSettingsNewIcon from "@mui/icons-material/PowerSettingsNew";
import RefreshIcon from "@mui/icons-material/Refresh";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import ScreenshotMonitorIcon from "@mui/icons-material/ScreenshotMonitor";
import SecurityIcon from "@mui/icons-material/Security";
import SendIcon from "@mui/icons-material/Send";
import TerminalIcon from "@mui/icons-material/Terminal";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { api, getToken, setToken } from "./api";
import type {
  Agent,
  AlertItem,
  AuditLogItem,
  CommandItem,
  CommandStatus,
  CommandType,
  MeResponse,
  MonitoringSummary,
  SoftwareItem
} from "./types";

type View = "agents" | "inventory" | "monitoring" | "commands" | "remote" | "alerts" | "audit";

const navItems: Array<{ value: View; label: string; icon: ReactNode }> = [
  { value: "agents", label: "Equipos", icon: <DevicesIcon /> },
  { value: "inventory", label: "Inventario", icon: <Inventory2Icon /> },
  { value: "monitoring", label: "Monitoreo", icon: <MonitorHeartIcon /> },
  { value: "commands", label: "Comandos", icon: <TerminalIcon /> },
  { value: "remote", label: "Remoto", icon: <ScreenshotMonitorIcon /> },
  { value: "alerts", label: "Alertas", icon: <WarningAmberIcon /> },
  { value: "audit", label: "Auditoria", icon: <HistoryIcon /> }
];

function formatDate(value: string | null): string {
  if (!value) return "Sin datos";
  return new Intl.DateTimeFormat("es-EC", { dateStyle: "short", timeStyle: "medium" }).format(new Date(value));
}

function valueOrDash(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "-";
  return String(value);
}

function statusChip(status: Agent["status"]) {
  return <Chip size="small" label={status === "online" ? "Online" : "Offline"} color={status === "online" ? "success" : "default"} />;
}

function severityChip(severity: AlertItem["severity"]) {
  const color = severity === "critical" ? "error" : severity === "warning" ? "warning" : "info";
  return <Chip size="small" label={severity} color={color} variant="outlined" />;
}

function commandStatusChip(status: CommandStatus) {
  const color = status === "completed" ? "success" : status === "failed" ? "error" : status === "running" ? "warning" : "default";
  return <Chip size="small" label={status} color={color} variant="outlined" />;
}

function commandIcon(type: CommandType) {
  if (type === "reboot") return <RestartAltIcon fontSize="small" />;
  if (type === "shutdown") return <PowerSettingsNewIcon fontSize="small" />;
  if (type === "screenshot") return <ScreenshotMonitorIcon fontSize="small" />;
  return <TerminalIcon fontSize="small" />;
}

function wsRemoteUrl(agentId: string): string {
  const base = api.baseUrl.replace(/\/$/, "");
  const wsBase = base.startsWith("https://") ? `wss://${base.slice(8)}` : `ws://${base.replace(/^http:\/\//, "")}`;
  return `${wsBase}/ws/dashboard/${agentId}/remote?token=${encodeURIComponent(getToken() ?? "")}`;
}

function canOperate(user: MeResponse | null) {
  return user?.role === "administrador" || user?.role === "operador";
}

export default function App() {
  const [view, setView] = useState<View>("agents");
  const [user, setUser] = useState<MeResponse | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [agents, setAgents] = useState<Agent[]>([]);
  const [software, setSoftware] = useState<SoftwareItem[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [commands, setCommands] = useState<CommandItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [monitoring, setMonitoring] = useState<MonitoringSummary | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState("");
  const [commandType, setCommandType] = useState<CommandType>("cmd");
  const [commandPayload, setCommandPayload] = useState("");
  const [search, setSearch] = useState("");
  const [remoteImage, setRemoteImage] = useState<string | null>(null);
  const [remoteConnected, setRemoteConnected] = useState(false);
  const [remoteText, setRemoteText] = useState("");
  const [remoteX, setRemoteX] = useState(100);
  const [remoteY, setRemoteY] = useState(100);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const selectedAgent = useMemo(
    () => agents.find((agent) => agent.id === selectedAgentId) ?? agents[0],
    [agents, selectedAgentId]
  );

  async function login() {
    setLoading(true);
    setError(null);
    try {
      const response = await api.login(username, password);
      setToken(response.access_token);
      setUser({ username: response.username, role: response.role });
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesion");
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    setToken(null);
    setUser(null);
    wsRef.current?.close();
    wsRef.current = null;
  }

  async function refreshAll() {
    if (!getToken()) return;
    setLoading(true);
    setError(null);
    try {
      const [agentsData, alertsData, commandsData] = await Promise.all([api.agents(), api.alerts(), api.commands()]);
      setAgents(agentsData);
      setAlerts(alertsData);
      setCommands(commandsData);
      if (!selectedAgentId && agentsData[0]) setSelectedAgentId(agentsData[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo consultar la API");
    } finally {
      setLoading(false);
    }
  }

  async function refreshSoftware(agentId = selectedAgent?.id, term = search) {
    if (!agentId) return setSoftware([]);
    setLoading(true);
    try {
      setSoftware(await api.software(agentId, term));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo consultar el software");
    } finally {
      setLoading(false);
    }
  }

  async function refreshMonitoring(agentId = selectedAgent?.id) {
    if (!agentId) return setMonitoring(null);
    setLoading(true);
    try {
      setMonitoring(await api.monitoring(agentId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo consultar el monitoreo");
    } finally {
      setLoading(false);
    }
  }

  async function refreshAudit() {
    setLoading(true);
    try {
      setAuditLogs(await api.auditLogs());
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo consultar auditoria");
    } finally {
      setLoading(false);
    }
  }

  async function sendCommand() {
    if (!selectedAgent || !canOperate(user)) return;
    const requiresPayload = commandType === "cmd" || commandType === "powershell";
    const payload = commandPayload.trim();
    if (requiresPayload && !payload) {
      setError("El comando requiere contenido para ejecutarse");
      return;
    }
    if ((commandType === "reboot" || commandType === "shutdown") && !window.confirm(`Confirmar ${commandType}`)) return;

    setLoading(true);
    try {
      await api.createCommand({
        agent_id: selectedAgent.id,
        command_type: commandType,
        payload: requiresPayload ? payload : null
      });
      if (requiresPayload) setCommandPayload("");
      setCommands(await api.commands());
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar el comando");
    } finally {
      setLoading(false);
    }
  }

  function connectRemote() {
    if (!selectedAgent || wsRef.current) return;
    const socket = new WebSocket(wsRemoteUrl(selectedAgent.id));
    socket.onopen = () => setRemoteConnected(true);
    socket.onclose = () => {
      setRemoteConnected(false);
      wsRef.current = null;
    };
    socket.onerror = () => setError("No se pudo abrir el canal remoto");
    socket.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.type === "screenshot_frame" && message.image) setRemoteImage(message.image);
      if (message.type === "remote_status") setRemoteConnected(Boolean(message.connected));
      if (message.type === "remote_error") setError(message.message);
    };
    wsRef.current = socket;
  }

  function sendRemote(message: Record<string, unknown>) {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify(message));
  }

  useEffect(() => {
    const token = getToken();
    if (!token) return;
    api.me()
      .then(setUser)
      .then(refreshAll)
      .catch(() => setToken(null));
  }, []);

  useEffect(() => {
    if (view === "inventory") refreshSoftware();
    if (view === "monitoring") refreshMonitoring();
    if (view === "audit" && user?.role === "administrador") refreshAudit();
  }, [view, selectedAgent?.id]);

  useEffect(() => {
    if (!user) return;
    const timer = window.setInterval(refreshAll, 30000);
    return () => window.clearInterval(timer);
  }, [user]);

  const onlineCount = agents.filter((agent) => agent.status === "online").length;
  const activeAlerts = alerts.filter((alert) => alert.is_active).length;
  const metric = monitoring?.metric;

  if (!user) {
    return (
      <Box className="classic-login">
        <Paper className="classic-login-panel" square>
          <Stack spacing={2}>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <SecurityIcon color="primary" />
              <Box>
                <Typography variant="h1">HD-REQUEST</Typography>
                <Typography variant="body2" color="text.secondary">SKYNET</Typography>
              </Box>
            </Stack>
            {loading && <LinearProgress />}
            {error && <Alert severity="error">{error}</Alert>}
            <TextField size="small" label="Usuario" value={username} onChange={(event) => setUsername(event.target.value)} />
            <TextField
              size="small"
              label="Clave"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") login();
              }}
            />
            <Button variant="contained" startIcon={<LoginIcon />} onClick={login}>Ingresar</Button>
          </Stack>
        </Paper>
      </Box>
    );
  }

  return (
    <Box className="classic-shell">
      <Box className="classic-titlebar">
        <Stack direction="row" spacing={1.5} alignItems="center">
          <AssessmentIcon />
          <Typography variant="h1">HD-REQUEST</Typography>
          <Chip size="small" label={user.role} variant="outlined" />
        </Stack>
        <Stack direction="row" spacing={1}>
          <Tooltip title="Actualizar">
            <Button size="small" variant="outlined" startIcon={<RefreshIcon />} onClick={refreshAll}>Actualizar</Button>
          </Tooltip>
          <Button size="small" onClick={logout}>Salir</Button>
        </Stack>
      </Box>

      <Box className="classic-body">
        <Paper className="classic-sidebar" square>
          <List dense>
            {navItems.filter((item) => item.value !== "audit" || user.role === "administrador").map((item) => (
              <ListItemButton key={item.value} selected={view === item.value} onClick={() => setView(item.value)}>
                <ListItemIcon>{item.icon}</ListItemIcon>
                <ListItemText primary={item.label} />
              </ListItemButton>
            ))}
          </List>
          <Divider />
          <Box sx={{ p: 1.5 }}>
            <FormControl size="small" fullWidth>
              <InputLabel id="agent-select-label">Equipo</InputLabel>
              <Select
                labelId="agent-select-label"
                value={selectedAgent?.id ?? ""}
                label="Equipo"
                onChange={(event) => setSelectedAgentId(event.target.value)}
              >
                {agents.map((agent) => (
                  <MenuItem key={agent.id} value={agent.id}>{agent.hostname}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        </Paper>

        <Box className="classic-content">
          {loading && <LinearProgress />}
          {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}

          <Box className="classic-metrics">
            <Paper square><span>Equipos</span><strong>{agents.length}</strong></Paper>
            <Paper square><span>Online</span><strong>{onlineCount}</strong></Paper>
            <Paper square><span>Alertas</span><strong>{activeAlerts}</strong></Paper>
            <Paper square><span>Comandos</span><strong>{commands.length}</strong></Paper>
          </Box>

          {view === "agents" && (
            <TableContainer component={Paper} square>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Nombre</TableCell><TableCell>IP</TableCell><TableCell>SO</TableCell><TableCell>Estado</TableCell><TableCell>CPU</TableCell><TableCell>RAM</TableCell><TableCell>Ultima conexion</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {agents.map((agent) => (
                    <TableRow key={agent.id} hover>
                      <TableCell><strong>{agent.hostname}</strong><br /><small>{agent.id}</small></TableCell>
                      <TableCell>{valueOrDash(agent.ip_address)}</TableCell>
                      <TableCell>{valueOrDash(agent.windows_version ?? agent.operating_system)}</TableCell>
                      <TableCell>{statusChip(agent.status)}</TableCell>
                      <TableCell>{valueOrDash(agent.cpu_model)}</TableCell>
                      <TableCell>{agent.ram_total_gb ? `${agent.ram_total_gb} GB` : "-"}</TableCell>
                      <TableCell>{formatDate(agent.last_seen)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}

          {view === "inventory" && (
            <Stack spacing={1}>
              <Paper square sx={{ p: 1 }}>
                <Stack direction={{ xs: "column", md: "row" }} spacing={1}>
                  <TextField size="small" label="Buscar software" value={search} onChange={(event) => setSearch(event.target.value)} />
                  <Button size="small" variant="contained" startIcon={<RefreshIcon />} onClick={() => refreshSoftware()}>Consultar</Button>
                </Stack>
              </Paper>
              <TableContainer component={Paper} square>
                <Table size="small">
                  <TableHead><TableRow><TableCell>Aplicacion</TableCell><TableCell>Version</TableCell><TableCell>Fabricante</TableCell><TableCell>Instalacion</TableCell><TableCell>Observado</TableCell></TableRow></TableHead>
                  <TableBody>
                    {software.map((item) => (
                      <TableRow key={item.id} hover><TableCell>{item.name}</TableCell><TableCell>{valueOrDash(item.version)}</TableCell><TableCell>{valueOrDash(item.publisher)}</TableCell><TableCell>{valueOrDash(item.install_date)}</TableCell><TableCell>{formatDate(item.observed_at)}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Stack>
          )}

          {view === "monitoring" && (
            <Stack spacing={1}>
              <Paper square sx={{ p: 1 }}>
                <Stack direction="row" spacing={1}>
                  <Button size="small" variant="contained" startIcon={<RefreshIcon />} onClick={() => refreshMonitoring()}>Actualizar</Button>
                  <Chip size="small" label={`CPU ${valueOrDash(metric?.cpu_usage_percent)}%`} />
                  <Chip size="small" label={`RAM ${valueOrDash(metric?.ram_usage_percent)}%`} />
                  <Chip size="small" label={`Disco ${valueOrDash(metric?.disk_usage_percent)}%`} />
                </Stack>
              </Paper>
              <Box className="classic-split">
                <TableContainer component={Paper} square>
                  <Table size="small">
                    <TableHead><TableRow><TableCell>PID</TableCell><TableCell>Proceso</TableCell><TableCell>CPU</TableCell><TableCell>RAM</TableCell><TableCell>Estado</TableCell></TableRow></TableHead>
                    <TableBody>
                      {(monitoring?.processes ?? []).map((process) => (
                        <TableRow key={`${process.pid}-${process.name}`} hover><TableCell>{process.pid}</TableCell><TableCell>{valueOrDash(process.name)}</TableCell><TableCell>{valueOrDash(process.cpu_percent)}</TableCell><TableCell>{valueOrDash(process.memory_percent)}</TableCell><TableCell>{valueOrDash(process.status)}</TableCell></TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
                <TableContainer component={Paper} square>
                  <Table size="small">
                    <TableHead><TableRow><TableCell>Servicio</TableCell><TableCell>Nombre</TableCell><TableCell>Estado</TableCell><TableCell>Inicio</TableCell></TableRow></TableHead>
                    <TableBody>
                      {(monitoring?.services ?? []).map((service) => (
                        <TableRow key={service.name} hover><TableCell>{service.name}</TableCell><TableCell>{valueOrDash(service.display_name)}</TableCell><TableCell>{valueOrDash(service.status)}</TableCell><TableCell>{valueOrDash(service.start_type)}</TableCell></TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            </Stack>
          )}

          {view === "commands" && (
            <Stack spacing={1}>
              <Paper square sx={{ p: 1 }}>
                <Stack direction={{ xs: "column", lg: "row" }} spacing={1}>
                  <FormControl size="small" sx={{ minWidth: 170 }}>
                    <InputLabel id="command-type-label">Tipo</InputLabel>
                    <Select labelId="command-type-label" value={commandType} label="Tipo" onChange={(event) => setCommandType(event.target.value as CommandType)}>
                      <MenuItem value="cmd">{commandIcon("cmd")} CMD</MenuItem>
                      <MenuItem value="powershell">{commandIcon("powershell")} PowerShell</MenuItem>
                      <MenuItem value="reboot">{commandIcon("reboot")} Reinicio</MenuItem>
                      <MenuItem value="shutdown">{commandIcon("shutdown")} Apagado</MenuItem>
                    </Select>
                  </FormControl>
                  <TextField size="small" label="Comando" value={commandPayload} onChange={(event) => setCommandPayload(event.target.value)} disabled={commandType === "reboot" || commandType === "shutdown"} sx={{ flex: 1 }} />
                  <Button size="small" variant="contained" startIcon={<SendIcon />} disabled={!canOperate(user)} onClick={sendCommand}>Enviar</Button>
                </Stack>
              </Paper>
              <TableContainer component={Paper} square>
                <Table size="small">
                  <TableHead><TableRow><TableCell>Equipo</TableCell><TableCell>Tipo</TableCell><TableCell>Estado</TableCell><TableCell>Comando</TableCell><TableCell>Resultado</TableCell><TableCell>Fecha</TableCell></TableRow></TableHead>
                  <TableBody>
                    {commands.map((command) => (
                      <TableRow key={command.id} hover>
                        <TableCell>{valueOrDash(command.hostname ?? command.agent_id)}</TableCell>
                        <TableCell>{command.command_type}</TableCell>
                        <TableCell>{commandStatusChip(command.status)}</TableCell>
                        <TableCell sx={{ maxWidth: 280, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{valueOrDash(command.payload)}</TableCell>
                        <TableCell sx={{ maxWidth: 360, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{command.exit_code === null ? "-" : `Exit ${command.exit_code}`}{command.stderr || command.stdout ? `\n${command.stderr || command.stdout}` : ""}</TableCell>
                        <TableCell>{formatDate(command.created_at)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Stack>
          )}

          {view === "remote" && (
            <Stack spacing={1}>
              <Paper square sx={{ p: 1 }}>
                <Stack direction={{ xs: "column", md: "row" }} spacing={1}>
                  <Button size="small" variant="contained" onClick={connectRemote} disabled={!canOperate(user) || !selectedAgent || remoteConnected}>Conectar</Button>
                  <Button size="small" variant="outlined" onClick={() => sendRemote({ type: "screenshot_request" })} disabled={!remoteConnected}>Capturar</Button>
                  <TextField size="small" type="number" label="X" value={remoteX} onChange={(event) => setRemoteX(Number(event.target.value))} sx={{ width: 90 }} />
                  <TextField size="small" type="number" label="Y" value={remoteY} onChange={(event) => setRemoteY(Number(event.target.value))} sx={{ width: 90 }} />
                  <Button size="small" variant="outlined" onClick={() => sendRemote({ type: "mouse_click", x: remoteX, y: remoteY })} disabled={!remoteConnected}>Click</Button>
                  <TextField size="small" label="Texto" value={remoteText} onChange={(event) => setRemoteText(event.target.value)} />
                  <Button size="small" variant="outlined" onClick={() => sendRemote({ type: "key_text", text: remoteText })} disabled={!remoteConnected}>Teclear</Button>
                  <Chip size="small" label={remoteConnected ? "Conectado" : "Desconectado"} color={remoteConnected ? "success" : "default"} />
                </Stack>
              </Paper>
              <Paper square className="remote-stage">
                {remoteImage ? <img src={remoteImage} alt="Captura remota" /> : <Typography color="text.secondary">Sin captura</Typography>}
              </Paper>
            </Stack>
          )}

          {view === "alerts" && (
            <TableContainer component={Paper} square>
              <Table size="small">
                <TableHead><TableRow><TableCell>Severidad</TableCell><TableCell>Tipo</TableCell><TableCell>Mensaje</TableCell><TableCell>Estado</TableCell><TableCell>Fecha</TableCell></TableRow></TableHead>
                <TableBody>
                  {alerts.map((alert) => (
                    <TableRow key={alert.id} hover><TableCell>{severityChip(alert.severity)}</TableCell><TableCell>{alert.alert_type}</TableCell><TableCell>{alert.message}</TableCell><TableCell>{alert.is_active ? "Activa" : "Resuelta"}</TableCell><TableCell>{formatDate(alert.created_at)}</TableCell></TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}

          {view === "audit" && (
            <TableContainer component={Paper} square>
              <Table size="small">
                <TableHead><TableRow><TableCell>Usuario</TableCell><TableCell>Accion</TableCell><TableCell>Entidad</TableCell><TableCell>IP</TableCell><TableCell>Fecha</TableCell></TableRow></TableHead>
                <TableBody>
                  {auditLogs.map((log) => (
                    <TableRow key={log.id} hover><TableCell>{valueOrDash(log.username)}</TableCell><TableCell>{log.action}</TableCell><TableCell>{valueOrDash(log.entity_type)} {valueOrDash(log.entity_id)}</TableCell><TableCell>{valueOrDash(log.ip_address)}</TableCell><TableCell>{formatDate(log.created_at)}</TableCell></TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Box>
      </Box>
    </Box>
  );
}
