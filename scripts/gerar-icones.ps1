# Gera os ícones PNG do app (PWA) desenhando a mesma etiqueta do public/favicon.svg.
# Uso (na pasta do projeto):  powershell -ExecutionPolicy Bypass -File scripts\gerar-icones.ps1
Add-Type -AssemblyName System.Drawing

$pasta = Join-Path $PSScriptRoot '..\public'
$escuro = [System.Drawing.ColorTranslator]::FromHtml('#111111')

function Novo-Retangulo-Arredondado([single]$x, [single]$y, [single]$l, [single]$a, [single]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $l - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $l - $d, $y + $a - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $a - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

# $escala: quanto da largura a etiqueta ocupa (menor no ícone "maskable", que o Android recorta em círculo).
function Desenhar-Icone([int]$tamanho, [single]$escala, [string]$arquivo, [bool]$cantosArredondados) {
  $bmp = New-Object System.Drawing.Bitmap $tamanho, $tamanho
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)
  $fundo = New-Object System.Drawing.SolidBrush $escuro
  $branco = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)

  if ($cantosArredondados) {
    $g.FillPath($fundo, (Novo-Retangulo-Arredondado 0 0 $tamanho $tamanho ($tamanho * 0.2)))
  } else {
    $g.FillRectangle($fundo, 0, 0, $tamanho, $tamanho)
  }

  # Etiqueta de 56 x 40 unidades (mesma proporção do favicon.svg), centralizada.
  $u = $tamanho * $escala / 56
  $x = ($tamanho - 56 * $u) / 2
  $y = ($tamanho - 40 * $u) / 2
  $g.FillPath($branco, (Novo-Retangulo-Arredondado $x $y (56 * $u) (40 * $u) (5 * $u)))
  $g.FillRectangle($fundo, $x, $y + 22 * $u, 56 * $u, 8 * $u)      # faixa preta do tipo
  $g.FillRectangle($fundo, $x + 8 * $u, $y + 7 * $u, 30 * $u, 5 * $u)  # descrição
  $g.FillRectangle($fundo, $x + 8 * $u, $y + 15 * $u, 20 * $u, 3 * $u) # validade

  $bmp.Save((Join-Path $pasta $arquivo), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
}

Desenhar-Icone 192 0.78 'pwa-192x192.png' $true
Desenhar-Icone 512 0.78 'pwa-512x512.png' $true
Desenhar-Icone 512 0.62 'maskable-icon-512x512.png' $false
Desenhar-Icone 180 0.72 'apple-touch-icon-180x180.png' $false
Write-Output 'Ícones gerados em public/.'
