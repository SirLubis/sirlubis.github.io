# Membuat grafik Jangkauan Mal Slawi di Microsoft Excel, satu gambar untuk tiap bahasa.
# Dijalankan oleh scripts/mal-slawi.mjs dengan daftar grafiknya (JSON) dan folder tujuannya.
param([string]$List, [string]$Out)
$ErrorActionPreference = 'Stop'
$charts = [IO.File]::ReadAllText($List, [Text.Encoding]::UTF8) | ConvertFrom-Json
$excel = New-Object -ComObject Excel.Application
try {
  $excel.DisplayAlerts = $false
  $book = $excel.Workbooks.Add()
  foreach ($item in $charts) {
    $sheet = $book.Worksheets.Add()
    $many = $item.series.Count
    for ($c = 0; $c -lt $many; $c++) { $sheet.Cells.Item(1, $c + 2).Formula = [string]$item.series[$c] }
    for ($r = 0; $r -lt $item.rows.Count; $r++) {
      $sheet.Cells.Item($r + 2, 1).NumberFormat = '@'
      $sheet.Cells.Item($r + 2, 1).Formula = [string]$item.rows[$r].text
      for ($c = 0; $c -lt $many; $c++) { $sheet.Cells.Item($r + 2, $c + 2).Value2 = [double]$item.rows[$r].values[$c] }
    }
    $range = $sheet.Range($sheet.Cells.Item(1, 1), $sheet.Cells.Item($item.rows.Count + 1, $many + 1))
    # 58 = xlBarStacked, 57 = xlBarClustered. Ukurannya dalam poin: 0,75 poin untuk tiap piksel.
    $kind = if ($item.stacked) { 58 } else { 57 }
    $chart = $sheet.Shapes.AddChart2(-1, $kind, 10, 10, 660, 435).Chart
    $chart.SetSourceData($range, 2)
    $all = $chart.ChartArea.Format.TextFrame2.TextRange.Font
    $all.Size = 20
    $all.Name = $item.font
    $all.NameFarEast = $item.font
    $all.NameComplexScript = $item.font
    $all.Fill.ForeColor.RGB = 0x404040
    $chart.HasTitle = $true
    $chart.ChartTitle.Text = $item.title
    $chart.ChartTitle.Format.TextFrame2.TextRange.Font.Size = 22
    $chart.HasLegend = $true
    $chart.Legend.Position = -4107
    $chart.ChartGroups(1).GapWidth = 55
    if (-not $item.stacked) { $chart.ChartGroups(1).Overlap = -8 }
    $chart.Axes(1).ReversePlotOrder = $true
    $chart.Axes(2).MinimumScale = 0
    $chart.Axes(2).MajorUnit = 2
    $chart.Axes(2).HasMajorGridlines = $false
    $chart.Axes(2).TickLabelPosition = -4142
    for ($c = 1; $c -le $many; $c++) {
      $series = $chart.SeriesCollection($c)
      $rgb = [Convert]::ToInt32($item.colors[$c - 1].Substring(1), 16)
      $series.Format.Fill.ForeColor.RGB = (($rgb -band 0xFF) -shl 16) -bor ($rgb -band 0xFF00) -bor ($rgb -shr 16)
      $series.HasDataLabels = $true
      if ($item.stacked) { $series.DataLabels().Format.TextFrame2.TextRange.Font.Fill.ForeColor.RGB = if ($c -eq 1) { 0x404040 } else { 0xFFFFFF } }
    }
    $sheet.Activate()
    $sheet.ChartObjects(1).Activate() | Out-Null
    $chart.Export((Join-Path $Out ($item.name + '.png')), 'PNG') | Out-Null
  }
  $book.Close($false)
} finally {
  $excel.Quit()
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($excel)
}
