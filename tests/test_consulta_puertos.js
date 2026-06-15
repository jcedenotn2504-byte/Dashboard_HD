const assert = require('node:assert/strict');
const test = require('node:test');
const consultaPuertos = require('../services/consulta_puertos.service');

test('lista ubicaciones y switches configurados desde el catalogo', () => {
    const ubicaciones = consultaPuertos.listarUbicaciones();
    assert.ok(ubicaciones.some((item) => item.codigo === 'GYE'));

    const switches = consultaPuertos.listarSwitches('UIO');
    assert.ok(switches.some((item) => item.nombre === 'Switch GOSEAL'));
});

test('parsePortStatus lee columnas Cisco show interfaces status', () => {
    const raw = [
        'Port      Name               Status       Vlan       Duplex  Speed Type',
        'Gi1/0/1   Usuario Uno        connected    10         a-full a-100 10/100/1000BaseTX',
        'Gi1/0/2                      notconnect   1          auto   auto  10/100/1000BaseTX',
        'Te1/1/1   Uplink Core        connected    trunk      full   10G   SFP-10GBase-SR'
    ].join('\n');

    const rows = consultaPuertos.parsePortStatus(raw);
    assert.equal(rows.length, 3);
    assert.equal(rows[0].puerto, 'Gi1/0/1');
    assert.equal(rows[0].nombre, 'Usuario Uno');
    assert.equal(rows[0].status, 'connected');
    assert.equal(rows[1].status, 'notconnect');
    assert.equal(rows[2].vlan, 'trunk');
});
