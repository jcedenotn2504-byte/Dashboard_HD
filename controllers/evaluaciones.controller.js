const pool = require('../db');

exports.crearEvaluacion = async (req, res) => {
    const { equipo_id, detalle, trabajo_realizado } = req.body;

    const result = await pool.query(
        "INSERT INTO evaluaciones(equipo_id, detalle, trabajo_realizado) VALUES($1,$2,$3) RETURNING *",
        [equipo_id, detalle, trabajo_realizado]
    );

    res.json(result.rows[0]);
};

exports.obtenerEvaluaciones = async (req, res) => {
    const result = await pool.query("SELECT * FROM evaluaciones");
    res.json(result.rows);
};
