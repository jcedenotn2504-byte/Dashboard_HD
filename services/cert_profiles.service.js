const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const logger = require('./logger.service');

const processesCertPath = path.join(__dirname, '..', 'procesos_cert');
const profileFiles = {
    vpn: 'usuarios_vpn.xlsx',
    lan: 'usuarios_lan.xlsx'
};

const cache = new Map();

function normalizeText(value) {
    return String(value || '')
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .toLowerCase();
}

function assertSafeText(value, fieldName) {
    const text = String(value || '').trim();
    if (!text) {
        const error = new Error(`El campo ${fieldName} es obligatorio.`);
        error.statusCode = 400;
        throw error;
    }
    if (text.includes('..') || /[\\/]/.test(text)) {
        const error = new Error(`Valor invalido para ${fieldName}.`);
        error.statusCode = 400;
        throw error;
    }
    return text;
}

function assertProfileType(type) {
    const normalized = normalizeText(type);
    if (!Object.prototype.hasOwnProperty.call(profileFiles, normalized)) {
        const error = new Error('Tipo de perfil invalido. Usa vpn o lan.');
        error.statusCode = 400;
        throw error;
    }
    return normalized;
}

function xmlDecode(value) {
    return String(value || '')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&');
}

function findEndOfCentralDirectory(buffer) {
    for (let offset = buffer.length - 22; offset >= 0; offset -= 1) {
        if (buffer.readUInt32LE(offset) === 0x06054b50) {
            return offset;
        }
    }
    throw new Error('Archivo XLSX invalido: no se encontro el directorio central.');
}

function readZipEntries(filePath) {
    const buffer = fs.readFileSync(filePath);
    const eocdOffset = findEndOfCentralDirectory(buffer);
    const centralDirectorySize = buffer.readUInt32LE(eocdOffset + 12);
    const centralDirectoryOffset = buffer.readUInt32LE(eocdOffset + 16);
    const endOffset = centralDirectoryOffset + centralDirectorySize;
    const entries = new Map();
    let offset = centralDirectoryOffset;

    while (offset < endOffset) {
        if (buffer.readUInt32LE(offset) !== 0x02014b50) {
            break;
        }

        const compressionMethod = buffer.readUInt16LE(offset + 10);
        const compressedSize = buffer.readUInt32LE(offset + 20);
        const fileNameLength = buffer.readUInt16LE(offset + 28);
        const extraLength = buffer.readUInt16LE(offset + 30);
        const commentLength = buffer.readUInt16LE(offset + 32);
        const localHeaderOffset = buffer.readUInt32LE(offset + 42);
        const fileName = buffer.slice(offset + 46, offset + 46 + fileNameLength).toString('utf8');
        const localNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
        const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
        const raw = buffer.slice(dataStart, dataStart + compressedSize);
        let content;

        if (compressionMethod === 0) {
            content = raw;
        } else if (compressionMethod === 8) {
            content = zlib.inflateRawSync(raw);
        } else {
            throw new Error('Metodo de compresion XLSX no soportado: ' + compressionMethod);
        }

        entries.set(fileName.replace(/\\/g, '/'), content.toString('utf8'));
        offset += 46 + fileNameLength + extraLength + commentLength;
    }

    return entries;
}

function parseSharedStrings(xml) {
    const strings = [];
    const items = String(xml || '').match(/<si[\s\S]*?<\/si>/g) || [];
    for (const item of items) {
        const parts = [];
        const matches = item.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g);
        for (const match of matches) {
            parts.push(xmlDecode(match[1]));
        }
        strings.push(parts.join(''));
    }
    return strings;
}

function columnName(cellRef) {
    return String(cellRef || '').replace(/[0-9]/g, '');
}

function cellValue(cellXml, sharedStrings) {
    const typeMatch = cellXml.match(/\st="([^"]+)"/);
    const valueMatch = cellXml.match(/<v>([\s\S]*?)<\/v>/);
    const inlineMatch = cellXml.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/);
    if (inlineMatch) {
        return xmlDecode(inlineMatch[1]).trim();
    }
    if (!valueMatch) {
        return '';
    }
    const raw = xmlDecode(valueMatch[1]).trim();
    if (typeMatch && typeMatch[1] === 's') {
        return String(sharedStrings[Number(raw)] || '').trim();
    }
    return raw;
}

function parseSheetRows(xml, sharedStrings) {
    const rows = [];
    const rowMatches = String(xml || '').match(/<row[\s\S]*?<\/row>/g) || [];
    for (const rowXml of rowMatches) {
        const row = {};
        const cellMatches = rowXml.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g);
        for (const match of cellMatches) {
            const refMatch = match[1].match(/\sr="([^"]+)"/);
            const column = columnName(refMatch && refMatch[1]);
            row[column] = cellValue(match[0], sharedStrings);
        }
        if (Object.values(row).some(Boolean)) {
            rows.push(row);
        }
    }
    return rows;
}

function loadWorkbookRows(type) {
    const profileType = assertProfileType(type);
    const filePath = path.join(processesCertPath, profileFiles[profileType]);
    const resolved = path.resolve(filePath);
    const root = path.resolve(processesCertPath);
    if (!resolved.startsWith(root + path.sep)) {
        const error = new Error('Ruta de perfiles invalida.');
        error.statusCode = 400;
        throw error;
    }

    const stat = fs.statSync(resolved);
    const cacheKey = `${profileType}:${stat.mtimeMs}:${stat.size}`;
    if (cache.has(cacheKey)) {
        return cache.get(cacheKey);
    }

    const entries = readZipEntries(resolved);
    const sharedStrings = parseSharedStrings(entries.get('xl/sharedStrings.xml'));
    const rows = parseSheetRows(entries.get('xl/worksheets/sheet1.xml'), sharedStrings)
        .map((row) => ({
            department: String(row.A || '').trim(),
            profile: String(row.B || '').trim()
        }))
        .filter((row) => row.department && row.profile)
        .filter((row) => !['departamento', 'perfil'].includes(normalizeText(row.department)));

    cache.clear();
    cache.set(cacheKey, rows);
    return rows;
}

function getProfilesByDepartment({ department, type }) {
    const profileType = assertProfileType(type);
    const departmentText = assertSafeText(department, 'department');
    const normalizedDepartment = normalizeText(departmentText);
    const rows = loadWorkbookRows(profileType);
    const profiles = rows
        .filter((row) => {
            const rowDepartment = normalizeText(row.department);
            return rowDepartment.includes(normalizedDepartment) || normalizedDepartment.includes(rowDepartment);
        })
        .map((row) => row.profile)
        .filter(Boolean);
    const uniqueProfiles = [...new Set(profiles)];

    logger.logInfo('Busqueda de perfiles CERT', {
        type: profileType,
        department: departmentText,
        profiles_found: uniqueProfiles.length
    }).catch(() => {});

    if (!uniqueProfiles.length) {
        const error = new Error('No se encontraron perfiles para este departamento');
        error.statusCode = 404;
        error.profiles = [];
        throw error;
    }

    return {
        ok: true,
        department: normalizeText(departmentText),
        type: profileType,
        profiles: uniqueProfiles
    };
}

function assertProfileExists({ department, type, profile }) {
    const profileText = assertSafeText(profile, 'profile');
    const result = getProfilesByDepartment({ department, type });
    const selected = result.profiles.find((item) => normalizeText(item) === normalizeText(profileText));
    if (!selected) {
        const error = new Error('El perfil seleccionado no existe para este departamento');
        error.statusCode = 400;
        throw error;
    }
    return {
        ...result,
        profile: selected
    };
}

module.exports = {
    assertProfileExists,
    assertProfileType,
    getProfilesByDepartment,
    loadWorkbookRows,
    normalizeText,
    processesCertPath
};
