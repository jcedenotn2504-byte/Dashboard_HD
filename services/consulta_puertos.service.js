const { spawn } = require('child_process');
const fs = require('fs/promises');
const path = require('path');

const projectRoot = path.join(__dirname, '..');
const catalogPath = path.join(projectRoot, 'data', 'consulta_puertos_switches.json');
const workerPath = path.join(projectRoot, 'scripts', 'consulta_puertos_worker.py');
const backupDir = path.join(projectRoot, 'generated-informes', 'consulta-puertos');
const DEFAULT_TIMEOUT_MS = 75000;

let cachedCatalog = null;

function readCatalog() {
    if (cachedCatalog) {
        return cachedCatalog;
    }

    cachedCatalog = require(catalogPath);
    return cachedCatalog;
}

function normalizeKey(value) {
    return String(value || '').trim().toUpperCase();
}

function badRequest(message) {
    const error = new Error(message);
    error.statusCode = 400;
    return error;
}

function unavailable(message) {
    const error = new Error(message);
    error.statusCode = 503;
    return error;
}

function listarUbicaciones() {
    return (readCatalog().ubicaciones || []).map((item) => ({
        codigo: item.codigo,
        nombre: item.nombre,
        totalSwitches: Array.isArray(item.switches) ? item.switches.length : 0
    }));
}

function getUbicacion(ubicacion) {
    const key = normalizeKey(ubicacion);
    const item = (readCatalog().ubicaciones || []).find((entry) => normalizeKey(entry.codigo) === key);
    if (!item) {
        throw badRequest('Ubicacion no configurada para consulta de puertos.');
    }
    return item;
}

function listarSwitches(ubicacion) {
    const item = getUbicacion(ubicacion);
    return (item.switches || []).map((entry) => ({
        nombre: entry.nombre,
        ip: entry.ip,
        ubicacion: item.codigo
    }));
}

function getSwitch(ubicacion, switchNombre) {
    const switches = listarSwitches(ubicacion);
    const requested = String(switchNombre || '').trim();
    const found = switches.find((entry) => entry.nombre === requested || entry.ip === requested);
    if (!found) {
        throw badRequest('Switch no configurado para la ubicacion seleccionada.');
    }
    return found;
}

function assertCredentials(payload) {
    if (!String(payload.usuarioServidor || '').trim()) {
        throw badRequest('Ingresa el usuario del servidor de salto.');
    }
    if (!String(payload.passwordServidor || '').trim()) {
        throw badRequest('Ingresa la clave del servidor de salto.');
    }
}

function getPythonBin() {
    return process.env.PUERTOS_PYTHON_BIN || process.env.PYTHON_BIN || 'python';
}

function parseWorkerOutput(stdout, stderr, code) {
    const clean = String(stdout || '').trim();
    let parsed = null;

    if (clean) {
        try {
            parsed = JSON.parse(clean);
        } catch {
            parsed = null;
        }
    }

    if (!parsed) {
        const detail = String(stderr || clean || '').trim();
        throw unavailable(detail || 'El worker de consulta de puertos no devolvio una respuesta valida.');
    }

    if (code !== 0 || parsed.ok === false) {
        const error = unavailable(parsed.error || 'No se pudo ejecutar la consulta de puertos.');
        error.detail = parsed.detail || stderr;
        throw error;
    }

    return parsed;
}

function runWorker(payload) {
    return new Promise((resolve, reject) => {
        const child = spawn(getPythonBin(), [workerPath], {
            cwd: projectRoot,
            env: process.env,
            windowsHide: true,
            stdio: ['pipe', 'pipe', 'pipe']
        });

        let stdout = '';
        let stderr = '';
        let settled = false;

        const timeout = setTimeout(() => {
            if (!settled) {
                settled = true;
                child.kill('SIGTERM');
                reject(unavailable('Timeout ejecutando la consulta de puertos.'));
            }
        }, Number.parseInt(process.env.PUERTOS_WORKER_TIMEOUT_MS, 10) || DEFAULT_TIMEOUT_MS);

        child.stdout.on('data', (chunk) => {
            stdout += chunk.toString('utf8');
        });

        child.stderr.on('data', (chunk) => {
            stderr += chunk.toString('utf8');
        });

        child.on('error', (error) => {
            if (settled) {
                return;
            }
            settled = true;
            clearTimeout(timeout);
            if (error.code === 'ENOENT') {
                reject(unavailable('No se encontro Python. Configura PUERTOS_PYTHON_BIN o PYTHON_BIN.'));
                return;
            }
            reject(error);
        });

        child.on('close', (code) => {
            if (settled) {
                return;
            }
            settled = true;
            clearTimeout(timeout);
            try {
                resolve(parseWorkerOutput(stdout, stderr, code));
            } catch (error) {
                reject(error);
            }
        });

        child.stdin.end(JSON.stringify(payload));
    });
}

function sliceColumn(line, start, end) {
    if (start < 0) {
        return '';
    }
    return String(line || '').slice(start, end > start ? end : undefined).trim();
}

function parseByHeader(lines, headerIndex) {
    const header = lines[headerIndex];
    const indexes = {
        name: header.indexOf('Name'),
        status: header.indexOf('Status'),
        vlan: header.indexOf('Vlan'),
        duplex: header.indexOf('Duplex'),
        speed: header.indexOf('Speed'),
        type: header.indexOf('Type')
    };

    if (Object.values(indexes).some((index) => index < 0)) {
        return [];
    }

    return lines.slice(headerIndex + 1)
        .map((line) => line.replace(/--More--/g, '').trimEnd())
        .filter((line) => line && !line.startsWith('#') && !line.startsWith('>'))
        .map((line) => ({
            puerto: sliceColumn(line, 0, indexes.name),
            nombre: sliceColumn(line, indexes.name, indexes.status),
            status: sliceColumn(line, indexes.status, indexes.vlan),
            vlan: sliceColumn(line, indexes.vlan, indexes.duplex).replace(/^vlan/i, ''),
            duplex: sliceColumn(line, indexes.duplex, indexes.speed),
            speed: sliceColumn(line, indexes.speed, indexes.type),
            tipo: sliceColumn(line, indexes.type)
        }))
        .filter((row) => row.puerto && row.status);
}

function parseFallback(lines) {
    return lines
        .map((line) => line.trim())
        .filter((line) => line && !/^Port\s+/i.test(line))
        .map((line) => {
            const parts = line.split(/\s+/);
            if (parts.length < 4) {
                return null;
            }
            return {
                puerto: parts[0],
                nombre: parts.length > 6 ? parts.slice(1, parts.length - 5).join(' ') : parts[1],
                status: parts.length > 6 ? parts[parts.length - 5] : parts[2],
                vlan: parts.length > 6 ? parts[parts.length - 4] : parts[3],
                duplex: parts.length > 6 ? parts[parts.length - 3] : '',
                speed: parts.length > 6 ? parts[parts.length - 2] : '',
                tipo: parts.length > 6 ? parts[parts.length - 1] : ''
            };
        })
        .filter(Boolean);
}

function parsePortStatus(raw) {
    const lines = String(raw || '').split(/\r?\n/);
    const headerIndex = lines.findIndex((line) => /\bPort\b/.test(line) && /\bStatus\b/.test(line) && /\bVlan\b/i.test(line));
    const parsed = headerIndex >= 0 ? parseByHeader(lines, headerIndex) : [];
    return parsed.length ? parsed : parseFallback(lines);
}

function sanitizeFilePart(value) {
    return String(value || '')
        .trim()
        .replace(/[^a-z0-9._-]+/gi, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 80) || 'switch';
}

function timestampForFile() {
    return new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '_');
}

async function consultarEstadoPuertos(payload) {
    assertCredentials(payload);
    const selectedSwitch = getSwitch(payload.ubicacion, payload.switchNombre || payload.ip);
    const workerResult = await runWorker({
        action: 'status',
        usuarioServidor: payload.usuarioServidor,
        passwordServidor: payload.passwordServidor,
        ip: selectedSwitch.ip
    });
    const puertos = parsePortStatus(workerResult.raw || '');

    return {
        ok: true,
        switch: selectedSwitch,
        total: puertos.length,
        puertos,
        raw: workerResult.raw || '',
        generatedAt: new Date().toISOString()
    };
}

async function generarBackupSwitch(payload) {
    assertCredentials(payload);
    const selectedSwitch = getSwitch(payload.ubicacion, payload.switchNombre || payload.ip);
    const workerResult = await runWorker({
        action: 'backup',
        usuarioServidor: payload.usuarioServidor,
        passwordServidor: payload.passwordServidor,
        ip: selectedSwitch.ip
    });

    const hostname = sanitizeFilePart(workerResult.hostname || selectedSwitch.nombre || selectedSwitch.ip);
    const fileName = `${hostname}_backup_${timestampForFile()}.txt`;
    const filePath = path.join(backupDir, fileName);
    await fs.mkdir(backupDir, { recursive: true });
    await fs.writeFile(filePath, workerResult.raw || '', 'utf8');

    return {
        ok: true,
        switch: selectedSwitch,
        hostname,
        fileName,
        downloadUrl: 'generated-informes/consulta-puertos/' + encodeURIComponent(fileName),
        generatedAt: new Date().toISOString()
    };
}

module.exports = {
    consultarEstadoPuertos,
    generarBackupSwitch,
    listarSwitches,
    listarUbicaciones,
    parsePortStatus
};
