param(
    [Parameter(Mandatory = $true)][string]$BasePath,
    [Parameter(Mandatory = $true)][string]$OutputPath,
    [Parameter(Mandatory = $true)][string]$JsonPath
)

$ErrorActionPreference = 'Stop'
$mainNs = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

function Read-ZipEntryText($archive, $name) {
    $entry = $archive.GetEntry($name)
    if (-not $entry) {
        throw "No existe la entrada $name dentro del XLSX."
    }

    $reader = [System.IO.StreamReader]::new($entry.Open())
    try {
        return $reader.ReadToEnd()
    } finally {
        $reader.Dispose()
    }
}

function Write-ZipEntryText($archive, $name, $content) {
    $entry = $archive.GetEntry($name)
    if ($entry) {
        $entry.Delete()
    }

    $newEntry = $archive.CreateEntry($name)
    $writer = [System.IO.StreamWriter]::new($newEntry.Open(), [System.Text.UTF8Encoding]::new($false))
    try {
        $writer.Write($content)
    } finally {
        $writer.Dispose()
    }
}

function Get-DataValue($data, $name) {
    $value = $data.$name
    if ($null -eq $value) {
        return ''
    }

    return [string]$value
}

function Set-InlineStringCell($sheet, $ns, $cellRef, $value) {
    $cell = $sheet.SelectSingleNode("//x:c[@r='$cellRef']", $ns)
    if (-not $cell) {
        throw "No se encontro la celda $cellRef en el formato FOR HEL 8."
    }

    while ($cell.FirstChild) {
        [void]$cell.RemoveChild($cell.FirstChild)
    }

    $textValue = [string]$value
    if ([string]::IsNullOrWhiteSpace($textValue)) {
        [void]$cell.RemoveAttribute('t')
        return
    }

    $cell.SetAttribute('t', 'inlineStr')
    $isNode = $sheet.CreateElement('is', $mainNs)
    $textNode = $sheet.CreateElement('t', $mainNs)
    $spaceAttr = $sheet.CreateAttribute('xml', 'space', 'http://www.w3.org/XML/1998/namespace')
    $spaceAttr.Value = 'preserve'
    [void]$textNode.Attributes.Append($spaceAttr)
    $textNode.InnerText = $textValue
    [void]$isNode.AppendChild($textNode)
    [void]$cell.AppendChild($isNode)
}

function Set-CheckedCell($sheet, $ns, $cellRef, $checked) {
    Set-InlineStringCell $sheet $ns $cellRef ($(if ($checked) { 'X' } else { '' }))
}

function Is-HardwareChecked($data, $name) {
    if ($null -eq $data.hardware) {
        return $false
    }

    foreach ($item in $data.hardware) {
        if ($item.nombre -eq $name -and $item.checked) {
            return $true
        }
    }

    return $false
}

if (-not (Test-Path -LiteralPath $BasePath)) {
    throw "No existe el XLSX base: $BasePath"
}

$data = Get-Content -Raw -LiteralPath $JsonPath | ConvertFrom-Json
$outputDir = Split-Path -Parent $OutputPath
New-Item -ItemType Directory -Force -Path $outputDir | Out-Null
Copy-Item -LiteralPath $BasePath -Destination $OutputPath -Force

$archive = [System.IO.Compression.ZipFile]::Open($OutputPath, [System.IO.Compression.ZipArchiveMode]::Update)

try {
    [xml]$sheet = Read-ZipEntryText $archive 'xl/worksheets/sheet1.xml'
    $ns = [System.Xml.XmlNamespaceManager]::new($sheet.NameTable)
    $ns.AddNamespace('x', $mainNs)

    $fecha = Get-DataValue $data 'fecha'
    $fechaObj = [DateTime]::MinValue
    if ([DateTime]::TryParse($fecha, [ref]$fechaObj)) {
        Set-InlineStringCell $sheet $ns 'O5' $fechaObj.ToString('dd')
        Set-InlineStringCell $sheet $ns 'Q5' $fechaObj.ToString('MM')
        Set-InlineStringCell $sheet $ns 'S5' $fechaObj.ToString('yyyy')
    }

    Set-InlineStringCell $sheet $ns 'D5' (Get-DataValue $data 'tarea')
    Set-InlineStringCell $sheet $ns 'D10' (Get-DataValue $data 'nombre')
    Set-InlineStringCell $sheet $ns 'L10' (Get-DataValue $data 'marca')
    Set-InlineStringCell $sheet $ns 'D12' (Get-DataValue $data 'area')
    Set-InlineStringCell $sheet $ns 'L12' (Get-DataValue $data 'modelo')
    Set-InlineStringCell $sheet $ns 'D14' (Get-DataValue $data 'departamento')
    Set-InlineStringCell $sheet $ns 'L14' (Get-DataValue $data 'serie')
    Set-InlineStringCell $sheet $ns 'D16' (Get-DataValue $data 'ciudad')

    Set-CheckedCell $sheet $ns 'B22' (Is-HardwareChecked $data 'Desktop')
    Set-CheckedCell $sheet $ns 'F22' (Is-HardwareChecked $data 'Teclado USB')
    Set-CheckedCell $sheet $ns 'B23' (Is-HardwareChecked $data 'Monitor')
    Set-CheckedCell $sheet $ns 'B24' (Is-HardwareChecked $data 'Laptop')
    Set-CheckedCell $sheet $ns 'B25' (Is-HardwareChecked $data 'Impresora')
    Set-CheckedCell $sheet $ns 'B26' (Is-HardwareChecked $data 'Tablet/Celular')
    Set-CheckedCell $sheet $ns 'B27' (Is-HardwareChecked $data 'Adaptador AC/DC')
    Set-CheckedCell $sheet $ns 'F27' (Is-HardwareChecked $data 'Otros')
    Set-CheckedCell $sheet $ns 'B28' (Is-HardwareChecked $data 'Mouse USB')

    Set-InlineStringCell $sheet $ns 'B31' (Get-DataValue $data 'detalle')
    Set-InlineStringCell $sheet $ns 'B35' (Get-DataValue $data 'trabajo')
    Set-InlineStringCell $sheet $ns 'B39' (Get-DataValue $data 'partes')
    Set-InlineStringCell $sheet $ns 'B44' (Get-DataValue $data 'informacion')
    Set-InlineStringCell $sheet $ns 'B55' (Get-DataValue $data 'observaciones')

    $rowIndex = 80
    foreach ($row in @($data.evaluacion)) {
        if ($rowIndex -gt 83) {
            break
        }

        Set-InlineStringCell $sheet $ns "C$rowIndex" ([string]$row.parte)
        Set-InlineStringCell $sheet $ns "G$rowIndex" ([string]$row.estado)
        Set-InlineStringCell $sheet $ns "I$rowIndex" ([string]$row.novedades)
        $rowIndex += 1
    }

    $xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + $sheet.DocumentElement.OuterXml
    Write-ZipEntryText $archive 'xl/worksheets/sheet1.xml' $xml
} finally {
    $archive.Dispose()
}

Write-Output $OutputPath
