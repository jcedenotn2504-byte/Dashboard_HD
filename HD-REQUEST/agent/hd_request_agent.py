from __future__ import annotations

import json
import logging
import os
import platform
import socket
import subprocess
import base64
import io
import threading
import time
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import psutil
import requests
import websocket

try:
    from PIL import ImageGrab
except ImportError:  # pragma: no cover - optional screenshot support.
    ImageGrab = None

try:
    import win32api
    import win32con
except ImportError:  # pragma: no cover - only available with pywin32 on Windows.
    win32api = None
    win32con = None

try:
    import winreg
except ImportError:  # pragma: no cover - only available on Windows.
    winreg = None


LOGGER = logging.getLogger("hd-request-agent")
GB = 1024**3


@dataclass(frozen=True)
class AgentConfig:
    server_url: str = "http://localhost:8000"
    heartbeat_interval_seconds: int = 30
    inventory_interval_seconds: int = 21600
    monitoring_interval_seconds: int = 60
    command_poll_interval_seconds: int = 10
    remote_enabled: bool = True
    request_timeout_seconds: int = 10
    command_timeout_seconds: int = 120
    powershell_bin: str = "powershell.exe"
    allow_reboot_shutdown: bool = True


def configure_logging() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    )


def load_config(path: Path | None = None) -> AgentConfig:
    config_path = path or Path(os.getenv("HD_REQUEST_AGENT_CONFIG", "agent_config.json"))
    if not config_path.exists():
        return AgentConfig(
            server_url=os.getenv("HD_REQUEST_SERVER_URL", "http://localhost:8000")
        )

    data = json.loads(config_path.read_text(encoding="utf-8"))
    return AgentConfig(
        server_url=os.getenv("HD_REQUEST_SERVER_URL") or data.get("server_url", "http://localhost:8000"),
        heartbeat_interval_seconds=int(data.get("heartbeat_interval_seconds", 30)),
        inventory_interval_seconds=int(data.get("inventory_interval_seconds", 21600)),
        monitoring_interval_seconds=int(data.get("monitoring_interval_seconds", 60)),
        command_poll_interval_seconds=int(data.get("command_poll_interval_seconds", 10)),
        remote_enabled=bool(data.get("remote_enabled", True)),
        request_timeout_seconds=int(data.get("request_timeout_seconds", 10)),
        command_timeout_seconds=int(data.get("command_timeout_seconds", 120)),
        powershell_bin=str(data.get("powershell_bin", "powershell.exe")),
        allow_reboot_shutdown=bool(data.get("allow_reboot_shutdown", True)),
    )


def state_path() -> Path:
    override = os.getenv("HD_REQUEST_STATE_PATH")
    if override:
        return Path(override)
    program_data = os.getenv("ProgramData")
    if program_data:
        return Path(program_data) / "HD-REQUEST" / "agent_state.json"
    return Path(__file__).with_name("agent_state.json")


def get_or_create_agent_id() -> str:
    path = state_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        data = json.loads(path.read_text(encoding="utf-8"))
        agent_id = data.get("agent_id")
        if agent_id:
            return str(agent_id)

    agent_id = str(uuid.uuid4())
    path.write_text(json.dumps({"agent_id": agent_id}, indent=2), encoding="utf-8")
    return agent_id


def local_ip() -> str | None:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.settimeout(2)
            sock.connect(("8.8.8.8", 80))
            return sock.getsockname()[0]
    except OSError:
        try:
            return socket.gethostbyname(socket.gethostname())
        except OSError:
            return None


def disk_root() -> str:
    system_drive = os.getenv("SystemDrive")
    if system_drive:
        return f"{system_drive}\\"
    return "C:\\" if os.name == "nt" else "/"


def collect_hardware() -> dict[str, Any]:
    disk = psutil.disk_usage(disk_root())
    memory = psutil.virtual_memory()
    return {
        "hostname": socket.gethostname(),
        "ip_address": local_ip(),
        "cpu_model": platform.processor() or platform.machine(),
        "ram_total_gb": round(memory.total / GB, 2),
        "disk_total_gb": round(disk.total / GB, 2),
        "disk_free_gb": round(disk.free / GB, 2),
        "operating_system": platform.system(),
        "windows_version": platform.platform(),
        "architecture": platform.machine(),
    }


def collect_heartbeat(agent_id: str) -> dict[str, Any]:
    memory = psutil.virtual_memory()
    disk = psutil.disk_usage(disk_root())
    return {
        "agent_id": agent_id,
        "ip_address": local_ip(),
        "cpu_usage_percent": psutil.cpu_percent(interval=1),
        "ram_usage_percent": memory.percent,
        "disk_usage_percent": disk.percent,
    }


def collect_processes(limit: int = 250) -> list[dict[str, Any]]:
    processes: list[dict[str, Any]] = []
    for process in psutil.process_iter(["pid", "name", "username", "status", "cpu_percent", "memory_percent"]):
        try:
            info = process.info
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
        processes.append(
            {
                "pid": int(info.get("pid") or 0),
                "name": info.get("name"),
                "username": info.get("username"),
                "status": info.get("status"),
                "cpu_percent": float(info.get("cpu_percent") or 0),
                "memory_percent": float(info.get("memory_percent") or 0),
            }
        )
    return sorted(processes, key=lambda item: item.get("memory_percent") or 0, reverse=True)[:limit]


def collect_services() -> list[dict[str, Any]]:
    if not hasattr(psutil, "win_service_iter"):
        return []
    services: list[dict[str, Any]] = []
    for service in psutil.win_service_iter():
        try:
            info = service.as_dict()
        except Exception:
            continue
        services.append(
            {
                "name": info.get("name") or "",
                "display_name": info.get("display_name"),
                "status": info.get("status"),
                "start_type": info.get("start_type"),
            }
        )
    return services


def collect_monitoring(agent_id: str) -> dict[str, Any]:
    memory = psutil.virtual_memory()
    disk = psutil.disk_usage(disk_root())
    return {
        "agent_id": agent_id,
        "cpu_usage_percent": psutil.cpu_percent(interval=1),
        "ram_usage_percent": memory.percent,
        "disk_usage_percent": disk.percent,
        "disk_free_gb": round(disk.free / GB, 2),
        "processes": collect_processes(),
        "services": collect_services(),
    }


def _registry_values(key: Any) -> dict[str, str | None]:
    fields = {
        "DisplayName": "name",
        "DisplayVersion": "version",
        "Publisher": "publisher",
        "InstallDate": "install_date",
        "UninstallString": "uninstall_string",
    }
    values: dict[str, str | None] = {target: None for target in fields.values()}
    for registry_name, target_name in fields.items():
        try:
            value, _ = winreg.QueryValueEx(key, registry_name)
            values[target_name] = str(value).strip() if value is not None else None
        except OSError:
            continue
    return values


def collect_installed_software() -> list[dict[str, str | None]]:
    if winreg is None:
        return []

    uninstall_paths = [
        (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
        (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
        (winreg.HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
    ]
    software: list[dict[str, str | None]] = []
    seen: set[tuple[str, str, str]] = set()

    for hive, path in uninstall_paths:
        try:
            root = winreg.OpenKey(hive, path)
        except OSError:
            continue

        with root:
            for index in range(winreg.QueryInfoKey(root)[0]):
                try:
                    subkey_name = winreg.EnumKey(root, index)
                    with winreg.OpenKey(root, subkey_name) as subkey:
                        item = _registry_values(subkey)
                except OSError:
                    continue

                name = (item.get("name") or "").strip()
                if not name:
                    continue
                identity = (
                    name.lower(),
                    (item.get("version") or "").lower(),
                    (item.get("publisher") or "").lower(),
                )
                if identity in seen:
                    continue
                seen.add(identity)
                item["source"] = path
                software.append(item)

    return software


class HDRequestClient:
    def __init__(self, config: AgentConfig) -> None:
        self.config = config
        self.session = requests.Session()
        self.base_url = config.server_url.rstrip("/")

    def post(self, path: str, payload: dict[str, Any]) -> requests.Response:
        response = self.session.post(
            f"{self.base_url}{path}",
            json=payload,
            timeout=self.config.request_timeout_seconds,
        )
        response.raise_for_status()
        return response

    def get(self, path: str) -> requests.Response:
        response = self.session.get(
            f"{self.base_url}{path}",
            timeout=self.config.request_timeout_seconds,
        )
        response.raise_for_status()
        return response

    def register(self, agent_id: str) -> None:
        payload = {"agent_id": agent_id, **collect_hardware()}
        self.post("/agents/register", payload)
        LOGGER.info("Agent registered: %s", agent_id)

    def send_inventory(self, agent_id: str) -> None:
        payload = {
            "agent_id": agent_id,
            **collect_hardware(),
            "software": collect_installed_software(),
        }
        response = self.post("/agents/inventory", payload)
        LOGGER.info("Inventory sent: %s", response.json())

    def send_heartbeat(self, agent_id: str) -> None:
        self.post("/agents/heartbeat", collect_heartbeat(agent_id))
        LOGGER.info("Heartbeat sent")

    def send_monitoring(self, agent_id: str) -> None:
        self.post("/monitoring", collect_monitoring(agent_id))
        LOGGER.info("Monitoring snapshot sent")

    def pending_commands(self, agent_id: str) -> list[dict[str, Any]]:
        response = self.get(f"/commands/pending/{agent_id}")
        return list(response.json())

    def send_command_result(
        self,
        command_id: int,
        agent_id: str,
        exit_code: int | None,
        stdout: str | None,
        stderr: str | None,
    ) -> None:
        self.post(
            "/commands/result",
            {
                "command_id": command_id,
                "agent_id": agent_id,
                "exit_code": exit_code,
                "stdout": stdout,
                "stderr": stderr,
            },
        )


def _run_subprocess(command: list[str], timeout: int) -> tuple[int, str, str]:
    completed = subprocess.run(
        command,
        capture_output=True,
        text=True,
        timeout=timeout,
        check=False,
        encoding="utf-8",
        errors="replace",
    )
    return completed.returncode, completed.stdout[-20000:], completed.stderr[-20000:]


def execute_command(command: dict[str, Any], config: AgentConfig) -> tuple[int, str, str]:
    command_type = command.get("command_type")
    payload = command.get("payload") or ""

    if command_type == "cmd":
        return _run_subprocess(["cmd.exe", "/c", payload], config.command_timeout_seconds)

    if command_type == "powershell":
        return _run_subprocess(
            [
                config.powershell_bin,
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-Command",
                payload,
            ],
            config.command_timeout_seconds,
        )

    if command_type == "reboot":
        if not config.allow_reboot_shutdown:
            return 2, "", "Reboot command is disabled by agent configuration"
        return _run_subprocess(["shutdown.exe", "/r", "/t", "0"], 15)

    if command_type == "shutdown":
        if not config.allow_reboot_shutdown:
            return 2, "", "Shutdown command is disabled by agent configuration"
        return _run_subprocess(["shutdown.exe", "/s", "/t", "0"], 15)

    return 1, "", f"Unsupported command type: {command_type}"


def process_pending_commands(client: HDRequestClient, agent_id: str, config: AgentConfig) -> None:
    for command in client.pending_commands(agent_id):
        command_id = int(command["id"])
        LOGGER.info("Executing command %s (%s)", command_id, command.get("command_type"))
        try:
            exit_code, stdout, stderr = execute_command(command, config)
        except subprocess.TimeoutExpired as exc:
            exit_code = 124
            stdout = (exc.stdout or "") if isinstance(exc.stdout, str) else ""
            stderr = f"Command timed out after {config.command_timeout_seconds} seconds"
        except Exception as exc:
            exit_code = 1
            stdout = ""
            stderr = str(exc)

        client.send_command_result(command_id, agent_id, exit_code, stdout, stderr)
        LOGGER.info("Command %s reported with exit code %s", command_id, exit_code)


def ws_url(server_url: str, agent_id: str) -> str:
    base = server_url.rstrip("/")
    if base.startswith("https://"):
        base = "wss://" + base[len("https://") :]
    elif base.startswith("http://"):
        base = "ws://" + base[len("http://") :]
    return f"{base}/ws/agent/{agent_id}/remote"


def capture_screenshot_data_url() -> str | None:
    if ImageGrab is None:
        return None
    image = ImageGrab.grab()
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=55)
    encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
    return f"data:image/jpeg;base64,{encoded}"


def remote_mouse_click(x: int, y: int) -> str:
    if win32api is None or win32con is None:
        return "pywin32 remote mouse control is not available"
    win32api.SetCursorPos((int(x), int(y)))
    win32api.mouse_event(win32con.MOUSEEVENTF_LEFTDOWN, int(x), int(y), 0, 0)
    win32api.mouse_event(win32con.MOUSEEVENTF_LEFTUP, int(x), int(y), 0, 0)
    return "ok"


def remote_type_text(text: str) -> str:
    if win32api is None:
        return "pywin32 remote keyboard control is not available"
    for char in text[:500]:
        vk = win32api.VkKeyScan(char)
        if vk == -1:
            continue
        key_code = vk & 0xFF
        shift_state = (vk >> 8) & 0xFF
        if shift_state & 1 and win32con is not None:
            win32api.keybd_event(win32con.VK_SHIFT, 0, 0, 0)
        win32api.keybd_event(key_code, 0, 0, 0)
        win32api.keybd_event(key_code, 0, 2, 0)
        if shift_state & 1 and win32con is not None:
            win32api.keybd_event(win32con.VK_SHIFT, 0, 2, 0)
    return "ok"


def start_remote_socket(agent_id: str, config: AgentConfig) -> None:
    if not config.remote_enabled:
        return

    def on_message(ws_app: websocket.WebSocketApp, raw_message: str) -> None:
        try:
            message = json.loads(raw_message)
            message_type = message.get("type")
            if message_type == "screenshot_request":
                image = capture_screenshot_data_url()
                ws_app.send(json.dumps({"type": "screenshot_frame", "image": image, "agent_id": agent_id}))
            elif message_type == "mouse_click":
                result = remote_mouse_click(int(message.get("x", 0)), int(message.get("y", 0)))
                ws_app.send(json.dumps({"type": "control_ack", "action": "mouse_click", "result": result}))
            elif message_type == "key_text":
                result = remote_type_text(str(message.get("text", "")))
                ws_app.send(json.dumps({"type": "control_ack", "action": "key_text", "result": result}))
        except Exception as exc:
            ws_app.send(json.dumps({"type": "remote_error", "message": str(exc)}))

    def runner() -> None:
        while True:
            try:
                app = websocket.WebSocketApp(ws_url(config.server_url, agent_id), on_message=on_message)
                app.run_forever(ping_interval=30, ping_timeout=10)
            except Exception:
                LOGGER.exception("Remote websocket failed")
            time.sleep(5)

    thread = threading.Thread(target=runner, name="hd-request-remote", daemon=True)
    thread.start()


def run_forever() -> None:
    configure_logging()
    config = load_config()
    agent_id = get_or_create_agent_id()
    client = HDRequestClient(config)
    start_remote_socket(agent_id, config)

    last_inventory = 0.0
    last_command_poll = 0.0
    last_monitoring = 0.0
    while True:
        try:
            client.register(agent_id)
            now = time.monotonic()
            if now - last_inventory >= config.inventory_interval_seconds:
                client.send_inventory(agent_id)
                last_inventory = now
            if now - last_command_poll >= config.command_poll_interval_seconds:
                process_pending_commands(client, agent_id, config)
                last_command_poll = now
            if now - last_monitoring >= config.monitoring_interval_seconds:
                client.send_monitoring(agent_id)
                last_monitoring = now
            client.send_heartbeat(agent_id)
        except requests.HTTPError as exc:
            LOGGER.error("HTTP error: %s", exc)
        except Exception:
            LOGGER.exception("Agent cycle failed")
        time.sleep(config.heartbeat_interval_seconds)


if __name__ == "__main__":
    run_forever()
