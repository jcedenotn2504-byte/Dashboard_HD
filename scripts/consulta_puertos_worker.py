import json
import os
import sys
import time


def fail(message, detail=None, code=1):
    payload = {"ok": False, "error": message}
    if detail:
        payload["detail"] = str(detail)
    print(json.dumps(payload, ensure_ascii=True))
    sys.exit(code)


try:
    import paramiko
except Exception as exc:
    fail("Falta instalar paramiko para consulta de puertos.", exc)

try:
    from cryptography.fernet import Fernet
except Exception:
    Fernet = None


def read_payload():
    try:
        return json.loads(sys.stdin.read() or "{}")
    except Exception as exc:
        fail("Payload invalido para consulta de puertos.", exc)


def get_switch_password():
    plain = os.getenv("PUERTOS_SWITCH_PASSWORD")
    if plain:
        return plain

    encrypted = os.getenv("PUERTOS_SWITCH_PASSWORD_ENCRYPTED") or os.getenv("SWITCH_PASSWORD_ENCRYPTED")
    key = os.getenv("PUERTOS_FERNET_KEY") or os.getenv("FERNET_KEY")
    if not encrypted or not key:
        fail("Falta configurar PUERTOS_SWITCH_PASSWORD o PUERTOS_SWITCH_PASSWORD_ENCRYPTED + PUERTOS_FERNET_KEY.")
    if Fernet is None:
        fail("Falta instalar cryptography para descifrar la clave del switch.")

    return Fernet(key.encode()).decrypt(encrypted.encode()).decode()


def read_until(shell, expected=None, timeout=15):
    buffer = ""
    started = time.time()

    while True:
        if shell.recv_ready():
            chunk = shell.recv(65535).decode(errors="ignore")
            buffer += chunk
            lower = buffer.lower()
            if expected and expected.lower() in lower:
                break
            if not expected and any(prompt in buffer for prompt in ["#", ">", "$"]):
                break

        if time.time() - started > timeout:
            break

        time.sleep(0.2)

    return buffer


def connect_jump(host, username, password):
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(
        hostname=host,
        username=username,
        password=password,
        look_for_keys=False,
        allow_agent=False,
        timeout=int(os.getenv("PUERTOS_JUMP_TIMEOUT", "15")),
    )
    return client


def connect_switch(shell, ip, switch_password):
    switch_user = os.getenv("PUERTOS_SWITCH_USER", "telcoadmin")
    ssh_options = os.getenv(
        "PUERTOS_SWITCH_SSH_OPTIONS",
        "-oKexAlgorithms=+diffie-hellman-group1-sha1 -oHostKeyAlgorithms=+ssh-rsa -oCiphers=+aes128-cbc",
    )
    shell.send(f"ssh {ssh_options} {switch_user}@{ip}\n")
    output = read_until(shell, timeout=12)

    if "continue connecting" in output.lower():
        shell.send("yes\n")
        output += read_until(shell, timeout=12)

    if "password" in output.lower():
        shell.send(switch_password + "\n")
        output += read_until(shell, timeout=12)

    output += read_until(shell, timeout=12)
    shell.send("terminal length 0\n")
    read_until(shell, timeout=5)
    return output


def run_commands(payload, commands):
    host = os.getenv("PUERTOS_JUMP_HOST")
    username = str(payload.get("usuarioServidor") or "").strip()
    password = str(payload.get("passwordServidor") or "")
    ip = str(payload.get("ip") or "").strip()

    if not host:
        fail("Falta configurar PUERTOS_JUMP_HOST.")
    if not username or not password or not ip:
        fail("Faltan credenciales o IP para consulta de puertos.")

    switch_password = get_switch_password()
    client = None

    try:
        client = connect_jump(host, username, password)
        shell = client.invoke_shell(term="vt100")
        time.sleep(1.5)
        read_until(shell, timeout=8)
        connect_switch(shell, ip, switch_password)

        results = {}
        command_timeout = int(os.getenv("PUERTOS_COMMAND_TIMEOUT", "25"))
        for command in commands:
            shell.send(command + "\n")
            results[command] = read_until(shell, timeout=command_timeout).strip()

        shell.send("exit\n")
        return results
    except paramiko.AuthenticationException:
        fail("Usuario o clave del servidor de salto incorrectos.")
    except Exception as exc:
        fail("Error ejecutando consulta de puertos.", exc)
    finally:
        if client:
            client.close()


def parse_hostname(output, ip):
    for line in str(output or "").splitlines():
        clean = line.strip()
        if clean.lower().startswith("hostname "):
            return clean.split(None, 1)[1].strip()
    return ip.replace(".", "_")


def main():
    payload = read_payload()
    action = str(payload.get("action") or "").strip().lower()

    if action == "status":
        command = "show interfaces status"
        results = run_commands(payload, [command])
        print(json.dumps({"ok": True, "raw": results.get(command, "")}, ensure_ascii=True))
        return

    if action == "backup":
        commands = [
            "show running-config | include hostname",
            "show running-config",
            "show version",
            "show inventory",
        ]
        results = run_commands(payload, commands)
        hostname = parse_hostname(results.get(commands[0], ""), str(payload.get("ip") or "switch"))
        raw = (
            "===== HOSTNAME =====\n"
            + hostname
            + "\n\n===== SHOW RUNNING-CONFIG =====\n"
            + results.get(commands[1], "")
            + "\n\n===== SHOW VERSION =====\n"
            + results.get(commands[2], "")
            + "\n\n===== SHOW INVENTORY =====\n"
            + results.get(commands[3], "")
        )
        print(json.dumps({"ok": True, "hostname": hostname, "raw": raw}, ensure_ascii=True))
        return

    fail("Accion no soportada para consulta de puertos.")


if __name__ == "__main__":
    main()
