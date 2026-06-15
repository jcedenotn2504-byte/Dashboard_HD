param(
    [string]$ImageName = "dashboard-hd:local",
    [string]$Namespace = "dashboard-hd",
    [switch]$SkipBuild,
    [switch]$SkipSecret,
    [switch]$NoWait,
    [switch]$PortForward,
    [int]$LocalPort = 3000
)

$ErrorActionPreference = "Stop"

$ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $ProjectRoot

function Require-Command {
    param([string]$Name)

    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "No encuentro '$Name'. Instalalo o agregalo al PATH antes de continuar."
    }
}

function Get-OfficeIp {
    if (Get-Command Get-NetRoute -ErrorAction SilentlyContinue) {
        $route = Get-NetRoute -DestinationPrefix "0.0.0.0/0" -ErrorAction SilentlyContinue |
            Sort-Object RouteMetric, InterfaceMetric |
            Select-Object -First 1

        if ($route) {
            $ip = Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $route.InterfaceIndex -ErrorAction SilentlyContinue |
                Where-Object { $_.IPAddress -notlike "127.*" -and $_.AddressState -in @("Preferred", "Deprecated") } |
                Select-Object -First 1 -ExpandProperty IPAddress

            if ($ip) {
                return $ip
            }
        }
    }

    return "<IP_DEL_SERVIDOR>"
}

Require-Command kubectl

if (-not $SkipBuild) {
    Require-Command docker
}

$context = (& kubectl config current-context 2>$null)
if (-not $context) {
    throw "kubectl no tiene contexto activo. Activa Kubernetes en Docker Desktop o ejecuta: kubectl config use-context <contexto>"
}

Write-Host "Kubernetes context: $context"

if (-not $SkipBuild) {
    Write-Host "Construyendo imagen $ImageName ..."
    & docker build -t $ImageName .
}

& kubectl apply -f k8s/00-namespace.yaml

if (-not $SkipSecret) {
    if (Test-Path ".env") {
        Write-Host "Creando Secret dashboard-hd-secret desde .env ..."
        & kubectl create secret generic dashboard-hd-secret `
            --from-env-file=.env `
            -n $Namespace `
            --dry-run=client `
            -o yaml |
            & kubectl apply -f -
    } else {
        Write-Warning "No existe .env. Se aplicara k8s/02-secret.yaml con valores de ejemplo."
        & kubectl apply -f k8s/02-secret.yaml
    }
}

$manifestFiles = @(
    "k8s/01-configmap.yaml",
    "k8s/03-postgres.yaml",
    "k8s/04-storage.yaml",
    "k8s/05-deployment.yaml",
    "k8s/06-service.yaml",
    "k8s/07-office-nodeport.yaml"
)

foreach ($file in $manifestFiles) {
    & kubectl apply -f $file
}

& kubectl set image deployment/dashboard-hd dashboard=$ImageName seed-storage=$ImageName -n $Namespace

if (-not $NoWait) {
    & kubectl rollout status deployment/dashboard-hd -n $Namespace --timeout=180s
}

$nodePort = (& kubectl get svc dashboard-hd-office -n $Namespace -o jsonpath='{.spec.ports[0].nodePort}')
$officeIp = Get-OfficeIp

Write-Host ""
Write-Host "Dashboard Kubernetes para oficina:"
Write-Host "  http://$($officeIp):$nodePort"
Write-Host ""
Write-Host "Si ese puerto no abre desde otra PC, deja corriendo este port-forward:"
Write-Host "  kubectl port-forward --address 0.0.0.0 -n $Namespace svc/dashboard-hd $($LocalPort):80"
Write-Host "  http://$($officeIp):$LocalPort"

if ($PortForward) {
    Write-Host ""
    Write-Host "Port-forward activo. Deja esta ventana abierta."
    $forwardSpec = "$($LocalPort):80"
    & kubectl port-forward --address 0.0.0.0 -n $Namespace svc/dashboard-hd $forwardSpec
}
