const fs = require('fs').promises;
const path = require('path');

function getLinksPath() {
    const configured = process.env.LINKS_INTERES_FILE || 'data/links_interes.txt';
    return path.isAbsolute(configured)
        ? configured
        : path.join(__dirname, '..', configured);
}

function parseLinkLine(line, index) {
    const parts = line.split('|').map((part) => part.trim());
    const nombre = parts[0] || '';
    const url = parts[1] || parts[0] || '';
    const categoria = parts[2] || 'General';

    return {
        id: index + 1,
        nombre: nombre || url,
        url,
        categoria
    };
}

exports.obtenerLinks = async (req, res) => {
    try {
        const linksPath = getLinksPath();
        const content = await fs.readFile(linksPath, 'utf8').catch(() => '');
        const links = content
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line) => line && !line.startsWith('#'))
            .map(parseLinkLine)
            .filter((link) => /^https?:\/\//i.test(link.url));

        res.json({
            archivo: path.relative(path.join(__dirname, '..'), linksPath).replace(/\\/g, '/'),
            total: links.length,
            links
        });
    } catch (error) {
        res.status(500).json({ msg: 'No se pudieron cargar los links de interés.', error: error.message });
    }
};
