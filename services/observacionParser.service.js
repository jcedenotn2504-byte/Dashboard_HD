function compactSpaces(value) {
    return String(value || '').replace(/\s+/g, ' ').trim();
}

function stripAccents(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function findLabeledValue(text, label) {
    const normalizedLabel = stripAccents(label).toUpperCase();
    const lines = String(text || '').split(/\r?\n/);

    for (const line of lines) {
        const normalizedLine = stripAccents(line).toUpperCase();
        if (normalizedLine.startsWith(normalizedLabel + ':')) {
            return compactSpaces(line.slice(line.indexOf(':') + 1));
        }
    }

    const expression = new RegExp(label + '\\s*:\\s*([^\\r\\n]+)', 'i');
    const match = String(text || '').match(expression);
    return match ? compactSpaces(match[1]) : '';
}

function escapeRegExp(value) {
    return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findFlexibleLabeledValue(text, labels) {
    const source = String(text || '');

    for (const label of labels) {
        const strictValue = findLabeledValue(source, label);
        if (strictValue) {
            return strictValue;
        }
    }

    const normalizedSource = stripAccents(source);

    for (const label of labels) {
        const normalizedLabel = escapeRegExp(stripAccents(label));
        const expression = new RegExp(
            '(?:^|\\n|\\r|\\s)' + normalizedLabel + '\\s*:?[\\t ]*([^\\r\\n,;]+)',
            'i'
        );
        const match = normalizedSource.match(expression);

        if (match) {
            return compactSpaces(match[1]);
        }
    }

    return '';
}

function findAssignedUser(text) {
    const source = String(text || '');
    const match = source.match(/asignad[ao]\s+a\s+(.+?)(?:,|\.|\r?\n|$)/i)
        || source.match(/usuario\s*:?\s*(.+?)(?:,|\.|\r?\n|$)/i);

    if (!match) {
        return '';
    }

    return compactSpaces(match[1]).replace(/\s+(?:la|el)\s+.+$/i, '');
}

function extractEquipoText(text) {
    const cleanText = compactSpaces(text);
    const match = cleanText.match(/(?:revision|revisi\S*n|reparacion|reparaci\S*n|mantenimiento)\s+(?:de\s+la|del|de)\s+(.+?)(?:\s+asignad[ao]\s+a|\s+USUARIO\s*:|\s+SERIE\s*:|\s+NUMERO\s+DE\s+SERIE|\s+N[UÚ]MERO\s+DE\s+SERIE|\s+DEPARTAMENTO\s*:|,|$)/i)
        || cleanText.match(/(?:revision|revisi\S*n|reparacion|reparaci\S*n|mantenimiento)\s+(?:de\s+la|del|de)\s+(.+?)(?:\s+asignad[ao]\s+a|\s+USUARIO\s*:|\s+SERIE\s*:|\s+NUMERO\s+DE\s+SERIE|\s+N[UÚ]MERO\s+DE\s+SERIE|\s+DEPARTAMENTO\s*:|,|$)/i);

    return match ? compactSpaces(match[1]) : '';
}

function splitBrandModel(equipoText) {
    const tokens = compactSpaces(equipoText).split(' ').filter(Boolean);

    if (tokens.length === 0) {
        return { marca: '', modelo: '' };
    }

    const genericFirstWords = new Set([
        'ADAPTADOR',
        'CABLEMASTER',
        'CAUTIN',
        'CELULAR',
        'CORTADORA',
        'CPU',
        'EQUIPO',
        'FUSIONADORA',
        'IMPRESORA',
        'KIT',
        'LAPTOP',
        'LLAVE',
        'MONITOR',
        'MOUSE',
        'MULTIMETER',
        'ODOMETRO',
        'PINZA',
        'POWER',
        'TABLET',
        'TALADRO',
        'TECLADO',
        'VFL'
    ]);

    const first = stripAccents(tokens[0]).toUpperCase();

    if (genericFirstWords.has(first) && tokens.length > 1) {
        return {
            marca: tokens[1],
            modelo: compactSpaces([tokens[0], ...tokens.slice(2)].join(' '))
        };
    }

    return {
        marca: tokens[0],
        modelo: compactSpaces(tokens.slice(1).join(' '))
    };
}

function inferMarcaFromModel(modelo) {
    const normalized = stripAccents(modelo).toUpperCase();

    if (/^SM-[A-Z0-9-]+/.test(normalized) || normalized.includes('GALAXY')) {
        return 'SAMSUNG';
    }

    return '';
}

function parseObservacionEquipo(text) {
    const observacion = String(text || '');
    const nombreEquipo = extractEquipoText(observacion);
    const brandModel = splitBrandModel(nombreEquipo);
    const modelo = findFlexibleLabeledValue(observacion, ['MODELO', 'MODEL']) || brandModel.modelo;
    const marca = findFlexibleLabeledValue(observacion, ['MARCA', 'BRAND']) || inferMarcaFromModel(modelo) || brandModel.marca;

    return {
        usuarioFinal: findLabeledValue(observacion, 'USUARIO') || findAssignedUser(observacion),
        serie: findFlexibleLabeledValue(observacion, ['NUMERO DE SERIE', 'NRO DE SERIE', 'NO DE SERIE', 'SERIE', 'SERIAL', 'S/N', 'SN']),
        imei: findFlexibleLabeledValue(observacion, ['IMEI']),
        departamento: findLabeledValue(observacion, 'DEPARTAMENTO'),
        nombreEquipo,
        marca,
        modelo
    };
}

module.exports = {
    parseObservacionEquipo
};
