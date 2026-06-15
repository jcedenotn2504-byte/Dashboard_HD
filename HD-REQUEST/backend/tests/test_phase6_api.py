import os

os.environ["DATABASE_URL"] = "sqlite+pysqlite:///:memory:"

from fastapi.testclient import TestClient

from app.db.session import SessionLocal, engine
from app.main import app
from app.models import Base
from app.services.bootstrap import seed_security


client = TestClient(app)


def setup_module() -> None:
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_security(db)


def auth_headers() -> dict[str, str]:
    response = client.post("/auth/login", json={"username": "admin", "password": "admin123"})
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def register_agent(agent_id: str = "11111111-1111-4111-8111-111111111111") -> str:
    response = client.post(
        "/agents/register",
        json={
            "agent_id": agent_id,
            "hostname": "PC-LAB-01",
            "ip_address": "192.168.10.25",
            "cpu_model": "Intel Core i5",
            "ram_total_gb": 16,
            "disk_total_gb": 512,
            "disk_free_gb": 250,
            "operating_system": "Windows",
            "windows_version": "Windows 11 Pro",
            "architecture": "AMD64",
        },
    )
    assert response.status_code == 201
    return agent_id


def test_inventory_auth_and_software_flow() -> None:
    agent_id = register_agent()
    headers = auth_headers()

    inventory_response = client.post(
        "/agents/inventory",
        json={
            "agent_id": agent_id,
            "cpu_model": "Intel Core i5",
            "ram_total_gb": 16,
            "disk_total_gb": 512,
            "disk_free_gb": 250,
            "operating_system": "Windows",
            "windows_version": "Windows 11 Pro",
            "architecture": "AMD64",
            "software": [
                {"name": "Google Chrome", "version": "126.0", "publisher": "Google LLC"},
                {"name": "7-Zip", "version": "24.08", "publisher": "Igor Pavlov"},
            ],
        },
    )
    assert inventory_response.status_code == 200

    assert client.get("/agents").status_code == 401
    agents_response = client.get("/agents", headers=headers)
    assert agents_response.status_code == 200
    assert agents_response.json()[0]["software_count"] == 2

    software_response = client.get(f"/software?agent_id={agent_id}", headers=headers)
    assert software_response.status_code == 200
    assert {item["name"] for item in software_response.json()} == {"Google Chrome", "7-Zip"}


def test_remote_command_lifecycle_and_audit() -> None:
    agent_id = register_agent("22222222-2222-4222-8222-222222222222")
    headers = auth_headers()

    empty_command = client.post("/commands", json={"agent_id": agent_id, "command_type": "cmd", "payload": ""}, headers=headers)
    assert empty_command.status_code == 422

    command_response = client.post(
        "/commands",
        json={"agent_id": agent_id, "command_type": "cmd", "payload": "hostname"},
        headers=headers,
    )
    assert command_response.status_code == 201
    command_id = command_response.json()["id"]

    pending_response = client.get(f"/commands/pending/{agent_id}")
    assert pending_response.status_code == 200
    assert pending_response.json()[0]["status"] == "running"

    result_response = client.post(
        "/commands/result",
        json={"command_id": command_id, "agent_id": agent_id, "exit_code": 0, "stdout": "PC-CMD-01", "stderr": ""},
    )
    assert result_response.status_code == 202

    history_response = client.get(f"/commands?agent_id={agent_id}", headers=headers)
    assert history_response.status_code == 200
    assert history_response.json()[0]["status"] == "completed"

    audit_response = client.get("/audit-logs", headers=headers)
    assert audit_response.status_code == 200
    assert any(item["action"] == "command.create" for item in audit_response.json())


def test_monitoring_generates_and_resolves_alerts() -> None:
    agent_id = register_agent("33333333-3333-4333-8333-333333333333")
    headers = auth_headers()

    high_response = client.post(
        "/monitoring",
        json={
            "agent_id": agent_id,
            "cpu_usage_percent": 95,
            "ram_usage_percent": 91,
            "disk_usage_percent": 92,
            "disk_free_gb": 10,
            "processes": [{"pid": 100, "name": "proc.exe", "cpu_percent": 10, "memory_percent": 5}],
            "services": [{"name": "Spooler", "display_name": "Print Spooler", "status": "running", "start_type": "auto"}],
        },
    )
    assert high_response.status_code == 202

    alerts_response = client.get("/alerts?active=true", headers=headers)
    assert alerts_response.status_code == 200
    assert len(alerts_response.json()) >= 3

    summary_response = client.get(f"/monitoring/{agent_id}", headers=headers)
    assert summary_response.status_code == 200
    assert summary_response.json()["metric"]["cpu_usage_percent"] == 95

    normal_response = client.post(
        "/monitoring",
        json={"agent_id": agent_id, "cpu_usage_percent": 10, "ram_usage_percent": 20, "disk_usage_percent": 30},
    )
    assert normal_response.status_code == 202

    active_alerts = [item for item in client.get("/alerts?active=true", headers=headers).json() if item["agent_id"] == agent_id]
    assert active_alerts == []
