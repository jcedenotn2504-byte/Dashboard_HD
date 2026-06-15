const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs/promises');
const path = require('path');
const foroService = require('../services/foro.service');

const testFile = path.join(__dirname, '..', 'data', 'foro_test.txt');

test.beforeEach(async () => {
    process.env.FORO_CONVERSACIONES_FILE = testFile;
    await fs.rm(testFile, { force: true });
});

test.afterEach(async () => {
    await fs.rm(testFile, { force: true });
    delete process.env.FORO_CONVERSACIONES_FILE;
});

test('crearMensaje guarda y listarMensajes lee conversaciones desde txt', async () => {
    const creado = await foroService.crearMensaje({
        usuario: 'JCEDENO',
        titulo: 'Cambio de turno',
        mensaje: 'Se revisaron tareas pausadas.'
    });

    assert.equal(creado.usuario, 'jcedeno');
    assert.equal(creado.titulo, 'Cambio de turno');

    const result = await foroService.listarMensajes({ limit: 10 });

    assert.equal(result.archivo, 'data/foro_test.txt');
    assert.equal(result.total, 1);
    assert.equal(result.mensajes[0].id, creado.id);
    assert.equal(result.mensajes[0].mensaje, 'Se revisaron tareas pausadas.');
});

test('listarMensajes agrupa respuestas debajo del tema principal', async () => {
    const tema = await foroService.crearMensaje({
        usuario: 'mlomas',
        titulo: 'Revision CERT',
        mensaje: 'Queda abierta la validacion inicial.'
    });

    const respuesta = await foroService.crearMensaje({
        usuario: 'pvillegas',
        titulo: 'Re: Revision CERT',
        mensaje: 'Agrego seguimiento sin abrir otro tema.',
        parentId: tema.id
    });

    const result = await foroService.listarMensajes({ limit: 10 });

    assert.equal(result.total, 1);
    assert.equal(result.totalEntradas, 2);
    assert.equal(result.mensajes[0].id, tema.id);
    assert.equal(result.mensajes[0].respuestas.length, 1);
    assert.equal(result.mensajes[0].respuestas[0].id, respuesta.id);
    assert.equal(result.mensajes[0].respuestas[0].parentId, tema.id);
});

test('crearMensaje exige usuario y mensaje', async () => {
    await assert.rejects(
        () => foroService.crearMensaje({ usuario: '', mensaje: 'hola' }),
        /usuario/
    );

    await assert.rejects(
        () => foroService.crearMensaje({ usuario: 'mlomas', mensaje: '' }),
        /mensaje/
    );
});
