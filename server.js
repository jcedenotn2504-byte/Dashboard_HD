const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config({ override: true });

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use(express.static(__dirname));
app.use('/uploads', express.static('uploads'));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/healthz', (req, res) => {
    res.json({ ok: true });
});

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/equipos', require('./routes/equipos.routes'));
app.use('/api/evaluaciones', require('./routes/evaluaciones.routes'));
app.use('/api/upload', require('./routes/upload.routes'));
app.use('/api/manuales', require('./routes/manuales.routes'));
app.use('/api/links-interes', require('./routes/links.routes'));
app.use('/api/foro', require('./routes/foro.routes'));
app.use('/api/tareas', require('./routes/tareas.routes'));
app.use('/api/tareas-automaticas', require('./routes/tareasAutomaticas.routes'));
app.use('/api/admin-special-tasks', require('./routes/admin_special_tasks.routes'));
app.use('/api/cert-profiles', require('./routes/cert_profiles.routes'));
app.use('/api/series-validator', require('./routes/series_validator.routes'));
app.use('/api/preinformes', require('./routes/preinformes.routes'));
app.use('/api/consulta-puertos', require('./routes/consulta_puertos.routes'));

app.listen(PORT, () => {
    console.log("Servidor corriendo en puerto " + PORT);
});
