const fs = require('fs').promises;
const path = require('path');

function limpiarNombreArchivo(nombreArchivo) {
    return path
        .basename(nombreArchivo, path.extname(nombreArchivo))
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

exports.obtenerManuales = async (req, res) => {
    try {
        const manualsDir = path.join(__dirname, '..', 'manuales');
        const entries = await fs.readdir(manualsDir, { withFileTypes: true });
        const extensionesPermitidas = new Set(['.pdf', '.doc', '.docx']);

        const manuales = entries
            .filter((entry) => entry.isFile() && extensionesPermitidas.has(path.extname(entry.name).toLowerCase()))
            .map((entry) => ({
                nombre: limpiarNombreArchivo(entry.name),
                archivo: entry.name,
                tipo: path.extname(entry.name).replace('.', '').toUpperCase(),
                ruta: '/manuales/' + encodeURIComponent(entry.name)
            }))
            .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));

        res.json(manuales);
    } catch (error) {
        res.status(500).json({ msg: 'No se pudieron cargar los manuales.', error: error.message });
    }
};
