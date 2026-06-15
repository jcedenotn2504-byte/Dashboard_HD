const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { execFile } = require('child_process');

const baseForHel08Path = path.join(
    __dirname,
    '..',
    'formatos-informes',
    'FOR_HEL_08_INFORME_DE_EVALUACION_DE_EQUIPOS_VER_4_27_08_2024.xlsx'
);
const generatedDir = path.join(__dirname, '..', 'generated-informes');
const scriptPath = path.join(__dirname, '..', 'scripts', 'fill-for-hel-08-xlsx.ps1');

function safeFilePart(value) {
    return String(value || '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 80);
}

function runPowerShell(args) {
    const powerShellBin = process.env.POWERSHELL_BIN
        || process.env.PWSH_BIN
        || (process.platform === 'win32' ? 'powershell.exe' : 'pwsh');
    const powerShellArgs = ['-NoProfile'];

    if (process.platform === 'win32' && powerShellBin.toLowerCase().includes('powershell')) {
        powerShellArgs.push('-ExecutionPolicy', 'Bypass');
    }

    powerShellArgs.push('-File', scriptPath, ...args);

    return new Promise((resolve, reject) => {
        execFile(
            powerShellBin,
            powerShellArgs,
            { windowsHide: true },
            (error, stdout, stderr) => {
                if (error) {
                    const detail = stderr || stdout || error.message;
                    reject(new Error('No se pudo generar el XLSX FOR HEL 8: ' + detail));
                    return;
                }

                resolve(stdout.trim());
            }
        );
    });
}

async function generarForHel08Xlsx({ tareaId, datos }) {
    await fs.access(baseForHel08Path);
    await fs.mkdir(generatedDir, { recursive: true });

    const suffix = crypto.randomUUID();
    const safeTarea = safeFilePart(tareaId) || 'sin-tarea';
    const jsonPath = path.join(generatedDir, `FOR_HEL_08_${safeTarea}_${suffix}.json`);
    const outputPath = path.join(generatedDir, `FOR_HEL_08_${safeTarea}_${suffix}.xlsx`);

    await fs.writeFile(jsonPath, JSON.stringify(datos || {}, null, 2), 'utf8');

    try {
        await runPowerShell([
            '-BasePath',
            baseForHel08Path,
            '-OutputPath',
            outputPath,
            '-JsonPath',
            jsonPath
        ]);
    } finally {
        await fs.rm(jsonPath, { force: true }).catch(() => {});
    }

    return {
        path: outputPath,
        filename: path.basename(outputPath),
        basePath: baseForHel08Path
    };
}

module.exports = {
    generarForHel08Xlsx
};
