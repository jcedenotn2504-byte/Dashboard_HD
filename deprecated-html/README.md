# HTML obsoleto

`dashboard_principal.html` se movio aqui porque duplicaba el dashboard principal (`index.html`) y solo contenia accesos estaticos/placeholder.

Referencias verificadas antes de moverlo:

- Express sirve `index.html` en `/`.
- `helpdesk_final_mejorado.html` vuelve a `index.html`.
- `index.html` ya no enlaza a `dashboard_principal.html`.
- `manuales/index.html` vuelve a `../index.html`.

Se conserva temporalmente por trazabilidad y para evitar perdida de trabajo historico.
