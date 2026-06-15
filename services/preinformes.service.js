const pool = require('../db');
const fs = require('fs').promises;
const path = require('path');

let tableReady = false;
let fileFallback = false;
const fallbackPath = path.join(__dirname, '..', 'data', 'preinformes.json');

async function ensureFallbackFile() {
    await fs.mkdir(path.dirname(fallbackPath), { recursive: true });

    try {
        await fs.access(fallbackPath);
    } catch {
        await fs.writeFile(fallbackPath, '[]', 'utf8');
    }
}

async function ensureTable() {
    if (tableReady || fileFallback) {
        return;
    }

    try {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS preinformes (
                id SERIAL PRIMARY KEY,
                tarea_id TEXT NOT NULL,
                usuario TEXT,
                tipo_formulario TEXT NOT NULL DEFAULT 'FOR_HEL_08',
                estado TEXT NOT NULL DEFAULT 'BORRADOR',
                datos JSONB NOT NULL DEFAULT '{}'::jsonb,
                observacion TEXT,
                guardado_en TIMESTAMPTZ,
                pausado_en TIMESTAMPTZ,
                cerrado_en TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (tarea_id, tipo_formulario)
            )
        `);

        tableReady = true;
    } catch {
        fileFallback = true;
        await ensureFallbackFile();
    }
}

function normalizeRow(row) {
    if (!row) {
        return null;
    }

    return {
        id: row.id,
        tareaId: row.tarea_id,
        usuario: row.usuario,
        tipoFormulario: row.tipo_formulario,
        estado: row.estado,
        datos: row.datos,
        observacion: row.observacion,
        guardadoEn: row.guardado_en,
        pausadoEn: row.pausado_en,
        cerradoEn: row.cerrado_en,
        creadoEn: row.created_at,
        actualizadoEn: row.updated_at
    };
}

function normalizeFallbackRow(row) {
    if (!row) {
        return null;
    }

    return {
        id: row.id,
        tareaId: row.tareaId,
        usuario: row.usuario,
        tipoFormulario: row.tipoFormulario,
        estado: row.estado,
        datos: row.datos,
        observacion: row.observacion,
        guardadoEn: row.guardadoEn,
        pausadoEn: row.pausadoEn,
        cerradoEn: row.cerradoEn,
        creadoEn: row.creadoEn,
        actualizadoEn: row.actualizadoEn
    };
}

async function readFallbackRows() {
    await ensureFallbackFile();
    const content = await fs.readFile(fallbackPath, 'utf8');
    return JSON.parse(content || '[]');
}

async function writeFallbackRows(rows) {
    await ensureFallbackFile();
    await fs.writeFile(fallbackPath, JSON.stringify(rows, null, 2), 'utf8');
}

async function obtenerPreinforme(tareaId, tipoFormulario = 'FOR_HEL_08') {
    await ensureTable();

    if (fileFallback) {
        const rows = await readFallbackRows();
        return normalizeFallbackRow(rows.find((row) => row.tareaId === tareaId && row.tipoFormulario === tipoFormulario));
    }

    const result = await pool.query(
        'SELECT * FROM preinformes WHERE tarea_id=$1 AND tipo_formulario=$2',
        [tareaId, tipoFormulario]
    );

    return normalizeRow(result.rows[0]);
}

async function guardarPreinforme({ tareaId, usuario, tipoFormulario = 'FOR_HEL_08', estado = 'GUARDADO', datos = {}, observacion = '' }) {
    await ensureTable();

    if (fileFallback) {
        const rows = await readFallbackRows();
        const now = new Date().toISOString();
        const index = rows.findIndex((row) => row.tareaId === tareaId && row.tipoFormulario === tipoFormulario);
        const previous = index >= 0 ? rows[index] : {};
        const row = {
            id: previous.id || Date.now(),
            tareaId,
            usuario,
            tipoFormulario,
            estado,
            datos,
            observacion,
            guardadoEn: ['GUARDADO', 'PAUSADO', 'CERRADO'].includes(estado) ? now : previous.guardadoEn,
            pausadoEn: estado === 'PAUSADO' ? now : previous.pausadoEn,
            cerradoEn: estado === 'CERRADO' ? now : previous.cerradoEn,
            creadoEn: previous.creadoEn || now,
            actualizadoEn: now
        };

        if (index >= 0) {
            rows[index] = row;
        } else {
            rows.push(row);
        }

        await writeFallbackRows(rows);
        return normalizeFallbackRow(row);
    }

    const result = await pool.query(
        `
        INSERT INTO preinformes (
            tarea_id,
            usuario,
            tipo_formulario,
            estado,
            datos,
            observacion,
            guardado_en,
            pausado_en,
            cerrado_en,
            updated_at
        )
        VALUES (
            $1,
            $2,
            $3,
            $4,
            $5::jsonb,
            $6,
            CASE WHEN $4 IN ('GUARDADO', 'PAUSADO', 'CERRADO') THEN NOW() ELSE NULL END,
            CASE WHEN $4='PAUSADO' THEN NOW() ELSE NULL END,
            CASE WHEN $4='CERRADO' THEN NOW() ELSE NULL END,
            NOW()
        )
        ON CONFLICT (tarea_id, tipo_formulario)
        DO UPDATE SET
            usuario=EXCLUDED.usuario,
            estado=EXCLUDED.estado,
            datos=EXCLUDED.datos,
            observacion=EXCLUDED.observacion,
            guardado_en=CASE WHEN EXCLUDED.estado IN ('GUARDADO', 'PAUSADO', 'CERRADO') THEN NOW() ELSE preinformes.guardado_en END,
            pausado_en=CASE WHEN EXCLUDED.estado='PAUSADO' THEN NOW() ELSE preinformes.pausado_en END,
            cerrado_en=CASE WHEN EXCLUDED.estado='CERRADO' THEN NOW() ELSE preinformes.cerrado_en END,
            updated_at=NOW()
        RETURNING *
        `,
        [
            tareaId,
            usuario,
            tipoFormulario,
            estado,
            JSON.stringify(datos || {}),
            observacion
        ]
    );

    return normalizeRow(result.rows[0]);
}

module.exports = {
    guardarPreinforme,
    obtenerPreinforme
};
