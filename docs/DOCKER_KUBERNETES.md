# Docker y Kubernetes para Dashboard HD

## Para que sirve cada cosa

Docker empaqueta el dashboard con todo lo que necesita para correr: Node.js, dependencias npm, Python para `consulta_puertos`, PowerShell 7 para generar el XLSX FOR HEL 08 y las variables de entorno que le pases. La ventaja es que no dependes de tener todo instalado igual en cada maquina.

Docker Compose levanta el entorno local completo con un comando: el dashboard, PostgreSQL y volumenes persistentes para `data`, `uploads`, `generated-informes` y `logs`.

Kubernetes sirve para desplegar esa misma imagen como servicio administrado: mantiene el pod vivo, expone el dashboard por un Service, guarda archivos en PVC y permite actualizar la version con rollout.

## Archivos agregados

- `Dockerfile`: construye la imagen Linux del dashboard.
- `.dockerignore`: evita meter secretos, `node_modules`, logs y ZIPs pesados en la imagen.
- `docker-compose.yml`: entorno local con dashboard y PostgreSQL.
- `k8s/`: manifiestos para Namespace, ConfigMap, Secret, PostgreSQL, PVC, Deployment y Services.
- `k8s/07-office-nodeport.yaml`: publica el dashboard por `NodePort` en el puerto `30080`.
- `scripts/deploy_k8s.ps1`: construye la imagen, crea el Secret desde `.env`, aplica Kubernetes y muestra la URL de oficina.

## Ejecutar con Docker Compose

Desde la raiz del proyecto:

```powershell
docker compose up -d --build
```

Luego abre:

```text
http://localhost:3000
```

Comandos utiles:

```powershell
docker compose logs -f dashboard
docker compose ps
docker compose stop
docker compose down
```

Los datos quedan en volumenes Docker, no dentro del contenedor. PostgreSQL se publica en tu maquina como `localhost:5433` para no chocar con un PostgreSQL local en `5432`.

Dentro de Docker Compose el dashboard usa `DB_HOST=postgres`. Si necesitas apuntarlo a otra base, define `COMPOSE_DB_HOST` antes de levantarlo.

## Ejecutar con Kubernetes local o servidor de oficina

Primero verifica que `kubectl` tenga un contexto activo:

```powershell
kubectl config get-contexts
kubectl config current-context
```

Si no aparece ningun contexto, activa Kubernetes en Docker Desktop o selecciona el contexto de tu cluster:

```powershell
kubectl config use-context docker-desktop
```

Luego despliega todo con el script:

```powershell
.\scripts\deploy_k8s.ps1
```

El script hace esto en orden:

- construye `dashboard-hd:local`
- crea el namespace `dashboard-hd`
- crea `dashboard-hd-secret` desde tu `.env`
- aplica ConfigMap, PostgreSQL, PVC, Deployment y Services
- publica el dashboard por `NodePort` en `30080`
- muestra la URL para la oficina

Para revisar el estado:

```powershell
kubectl get pods -n dashboard-hd
kubectl get svc -n dashboard-hd
```

La URL de Kubernetes para la oficina queda asi:

```text
http://IP_DEL_SERVIDOR:30080
```

En Windows, si otras PCs no pueden abrir la URL, revisa el Firewall y permite entrada TCP para `30080` solo en perfiles `Domain` o `Private`. Para el dashboard local sin Kubernetes, el puerto equivalente es `3000`.

En esta maquina puedes obtener la IP principal con:

```powershell
Get-NetRoute -DestinationPrefix 0.0.0.0/0 | Sort-Object RouteMetric | Select-Object -First 1
Get-NetIPAddress -AddressFamily IPv4
```

Si Docker Desktop no publica el `NodePort` hacia otras PCs de la red, usa port-forward escuchando en todas las interfaces:

```powershell
kubectl port-forward --address 0.0.0.0 -n dashboard-hd svc/dashboard-hd 3000:80
```

Mientras esa ventana este abierta, la oficina puede entrar por:

```text
http://IP_DEL_SERVIDOR:3000
```

## Secretos y variables reales

El archivo `k8s/02-secret.yaml` trae valores locales de ejemplo. Para usar tu `.env` real en Kubernetes sin escribir secretos a mano, usa el script:

```powershell
.\scripts\deploy_k8s.ps1
```

Si prefieres hacerlo manual, no apliques `kubectl apply -f k8s` despues de crear el Secret real, porque `k8s/02-secret.yaml` podria reemplazarlo con valores de ejemplo. Aplica los archivos en este orden:

```powershell
kubectl apply -f k8s/00-namespace.yaml
kubectl create secret generic dashboard-hd-secret --from-env-file=.env -n dashboard-hd --dry-run=client -o yaml | kubectl apply -f -
kubectl apply -f k8s/01-configmap.yaml
kubectl apply -f k8s/03-postgres.yaml
kubectl apply -f k8s/04-storage.yaml
kubectl apply -f k8s/05-deployment.yaml
kubectl apply -f k8s/06-service.yaml
kubectl apply -f k8s/07-office-nodeport.yaml
kubectl rollout restart deployment/dashboard-hd -n dashboard-hd
```

Para produccion, cambia como minimo:

- `JWT_SECRET`
- `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- tokens de `TASKS_API`, `TELCOS`, `REPAIR_API`
- variables `PUERTOS_*` si usaras consulta de puertos

## Notas importantes

- No metas `.env` dentro de la imagen. Docker Compose lo lee desde tu maquina con `env_file`.
- Kubernetes usa `ConfigMap` para configuracion no sensible y `Secret` para claves.
- Los manifiestos incluyen PostgreSQL local para pruebas. En produccion puedes cambiar `DB_HOST` en `k8s/01-configmap.yaml` y apuntarlo a una base externa.
- El proyecto crea algunas tablas al vuelo, pero las tablas historicas como `usuarios`, `equipos` y `evaluaciones` deben existir si vas a usar esos modulos.
