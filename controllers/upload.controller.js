const pool = require('../db');

exports.subirFoto = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ msg: 'Debes seleccionar una imagen.' });
        }

        const { evaluacion_id, tipo } = req.body;

        if (!evaluacion_id || !tipo) {
            return res.status(400).json({ msg: 'evaluacion_id y tipo son obligatorios.' });
        }

        const result = await pool.query(
            "INSERT INTO fotos(evaluacion_id, tipo, ruta) VALUES($1,$2,$3) RETURNING *",
            [evaluacion_id, tipo, req.file.filename]
        );

        res.json({
            msg: 'Archivo subido',
            file: req.file.filename,
            foto: result.rows[0]
        });
    } catch (error) {
        res.status(500).json({ msg: 'No se pudo guardar la foto.', error: error.message });
    }
};

exports.obtenerFotos = async (req, res) => {
    try {
        const { evaluacion_id } = req.params;

        const result = await pool.query(
            "SELECT * FROM fotos WHERE evaluacion_id=$1 ORDER BY id DESC",
            [evaluacion_id]
        );

        res.json(result.rows);
    } catch (error) {
        res.status(500).json({ msg: 'No se pudieron consultar las fotos.', error: error.message });
    }
};
