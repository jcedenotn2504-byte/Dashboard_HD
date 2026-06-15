const pool = require('../db');

exports.crearEquipo = async (req, res) => {
    const { nombre, marca, modelo, serie } = req.body;

    const result = await pool.query(
        "INSERT INTO equipos(nombre, marca, modelo, serie) VALUES($1,$2,$3,$4) RETURNING *",
        [nombre, marca, modelo, serie]
    );

    res.json(result.rows[0]);
};

exports.obtenerEquipos = async (req, res) => {
    const result = await pool.query("SELECT * FROM equipos");
    res.json(result.rows);
};