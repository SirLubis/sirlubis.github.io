# Membuat grafik Kost For You dan Peta Batimetri di Microsoft Excel, satu gambar untuk tiap bahasa.
# Dijalankan oleh scripts/grafik-karya.mjs dengan daftar grafiknya (JSON) dan folder tujuannya.
param([string]$List, [string]$Out)
$ErrorActionPreference = 'Stop'
$charts = [IO.File]::ReadAllText($List, [Text.Encoding]::UTF8) | ConvertFrom-Json
$excel = New-Object -ComObject Excel.Application
try {
  $excel.DisplayAlerts = $false
  $book = $excel.Workbooks.Add()
  foreach ($item in $charts) {
    $sheet = $book.Worksheets.Add()
    # -4169 = xlXYScatter. Ukurannya dalam poin: 0,75 poin untuk tiap piksel.
    $chart = $sheet.Shapes.AddChart2(-1, -4169, 10, 10, 660, 435).Chart
    while ($chart.SeriesCollection().Count -gt 0) { $chart.SeriesCollection(1).Delete() | Out-Null }
    $c = 1
    foreach ($row in $item.series) {
      $count = $row.points.Count
      $cells = New-Object 'object[,]' $count, 2
      for ($r = 0; $r -lt $count; $r++) { $cells[$r, 0] = [double]$row.points[$r][0]; $cells[$r, 1] = [double]$row.points[$r][1] }
      $sheet.Cells.Item(1, $c + 1).NumberFormat = '@'
      $sheet.Cells.Item(1, $c + 1).Value2 = [string]$row.text
      $sheet.Range($sheet.Cells.Item(2, $c), $sheet.Cells.Item($count + 1, $c + 1)).Value2 = $cells
      $series = $chart.SeriesCollection().NewSeries()
      $series.Name = [string]$row.text
      $series.XValues = $sheet.Range($sheet.Cells.Item(2, $c), $sheet.Cells.Item($count + 1, $c))
      $series.Values = $sheet.Range($sheet.Cells.Item(2, $c + 1), $sheet.Cells.Item($count + 1, $c + 1))
      if ($row.kind -eq 'dots') {
        $series.ChartType = -4169
        $series.MarkerStyle = 8
        $series.MarkerSize = 9
        $series.MarkerBackgroundColor = [int]$row.color
        $series.MarkerForegroundColor = 0xFFFFFF
      } else {
        # 75 = xlXYScatterLinesNoMarkers
        $series.ChartType = 75
        $series.Format.Line.Visible = -1
        $series.Format.Line.ForeColor.RGB = [int]$row.color
        if ($row.kind -eq 'dash') { $series.Format.Line.Weight = 1.5; $series.Format.Line.DashStyle = 4 }
        else { $series.Format.Line.Weight = [double]$row.weight }
      }
      $c += 2
    }
    $chart.HasTitle = $false
    $chart.HasLegend = $true
    $chart.Legend.Position = -4107
    for ($i = $item.series.Count; $i -ge 1; $i--) {
      if ($item.series[$i - 1].kind -eq 'dash') { $chart.Legend.LegendEntries($i).Delete() | Out-Null }
    }
    foreach ($side in 1, 2) {
      $about = if ($side -eq 1) { $item.x } else { $item.y }
      $axis = $chart.Axes($side)
      $axis.MinimumScale = [double]$about.min
      $axis.MaximumScale = [double]$about.max
      $axis.MajorUnit = [double]$about.step
      $axis.TickLabels.NumberFormat = [string]$about.format
      $axis.HasMajorGridlines = ($side -eq 2)
      $axis.HasTitle = $true
      $axis.AxisTitle.Text = [string]$about.title
      $axis.Format.Line.ForeColor.RGB = 0xBFBFBF
    }
    # Kedalaman bertambah ke bawah, dan sumbu jaraknya tetap di tepi bawah (2 = xlMaximum).
    if ($item.y.down) {
      $chart.Axes(2).ReversePlotOrder = $true
      $chart.Axes(2).Crosses = 2
    }
    $font = $chart.ChartArea.Format.TextFrame2.TextRange.Font
    $font.Size = 20
    $font.Name = $item.font
    $font.NameFarEast = $item.font
    $font.NameComplexScript = $item.font
    $font.Fill.ForeColor.RGB = 0x404040
    $sheet.Activate()
    $sheet.ChartObjects(1).Activate() | Out-Null
    $chart.Export((Join-Path $Out ($item.name + '.png')), 'PNG') | Out-Null
  }
  $book.Close($false)
} finally {
  $excel.Quit()
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($excel)
}
