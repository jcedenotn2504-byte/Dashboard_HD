const fs = require('fs');
const path = require('path');

function getEnvFilePath() {
    const configured = process.env.DASHBOARD_ENV_FILE || '.env';
    return path.isAbsolute(configured)
        ? configured
        : path.join(__dirname, '..', configured);
}

function assertValidKey(key) {
    if (!/^[A-Z0-9_]+$/.test(String(key || ''))) {
        throw new Error('Variable de entorno invalida: ' + key);
    }
}

function serializeValue(value) {
    const text = String(value === undefined || value === null ? '' : value);
    if (/[\r\n]/.test(text)) {
        throw new Error('El valor de entorno no puede contener saltos de linea.');
    }
    return text;
}

function setEnvValues(values, filePath = getEnvFilePath()) {
    const entries = Object.entries(values || {});
    if (entries.length === 0) {
        return;
    }

    entries.forEach(([key]) => assertValidKey(key));

    const existing = fs.existsSync(filePath)
        ? fs.readFileSync(filePath, 'utf8').split(/\r?\n/)
        : [];
    const lines = [...existing];

    for (const [key, value] of entries) {
        const serialized = serializeValue(value);
        const index = lines.findIndex((line) => line.startsWith(key + '='));

        if (index >= 0) {
            lines[index] = key + '=' + serialized;
        } else {
            lines.push(key + '=' + serialized);
        }

        process.env[key] = serialized;
    }

    fs.writeFileSync(filePath, lines.join('\n').replace(/\n+$/, '') + '\n', 'utf8');
}

module.exports = {
    getEnvFilePath,
    setEnvValues
};
