# Membuat grafik Peta Rawan Banjir di Microsoft Excel, satu gambar untuk tiap bahasa.
# Dijalankan oleh scripts/peta-banjir.mjs dengan daftar grafiknya (JSON) dan folder tujuannya.
param([string]$List, [string]$Out)
$ErrorActionPreference = 'Stop'
$charts = [IO.File]::ReadAllText($List, [Text.Encoding]::UTF8) | ConvertFrom-Json
$excel = New-Object -ComObject Excel.Application
try {
  $excel.DisplayAlerts = $false
  $book = $excel.Workbooks.Add()
  foreach ($item in $charts) {
    $sheet = $book.Worksheets.Add()
    for ($c = 0; $c -lt 3; $c++) { $sheet.Cells.Item(1, $c + 2).Formula = [string]$item.series[$c] }
    for ($r = 0; $r -lt $item.rows.Count; $r++) {
      $sheet.Cells.Item($r + 2, 1).NumberFormat = '@'
      $sheet.Cells.Item($r + 2, 1).Formula = [string]$item.rows[$r].text
      for ($c = 0; $c -lt 3; $c++) { $sheet.Cells.Item($r + 2, $c + 2).Formula = '=' + ([double]$item.rows[$r].values[$c]).ToString([Globalization.CultureInfo]::InvariantCulture) + '/100' }
    }
    $last = $item.rows.Count + 1
    # 59 = xlBarStacked100. Ukurannya dalam poin: 0,75 poin untuk tiap piksel.
    $chart = $sheet.Shapes.AddChart2(-1, 59, 10, 10, 660, 435).Chart
    $chart.SetSourceData($sheet.Range("A1:D$last"), 2)
    $chart.ChartArea.Format.TextFrame2.TextRange.Font.Size = 20
    $chart.ChartArea.Format.TextFrame2.TextRange.Font.Name = $item.font
    $chart.ChartArea.Format.TextFrame2.TextRange.Font.NameFarEast = $item.font
    $chart.ChartArea.Format.TextFrame2.TextRange.Font.NameComplexScript = $item.font
    $chart.ChartArea.Format.TextFrame2.TextRange.Font.Fill.ForeColor.RGB = 0x404040
    $chart.HasTitle = $true
    $chart.ChartTitle.Text = $item.title
    $chart.ChartTitle.Format.TextFrame2.TextRange.Font.Size = 22
    $chart.HasLegend = $true
    $chart.Legend.Position = -4107
    $chart.ChartGroups(1).GapWidth = 55
    $chart.Axes(1).ReversePlotOrder = $true
    $chart.Axes(2).TickLabels.NumberFormat = '0%'
    $chart.Axes(2).MajorUnit = 0.25
    $chart.Axes(2).TickLabelPosition = -4127
    $colors = 0x2B40D7, 0x6BB2F6, 0xBEEEFD
    for ($c = 1; $c -le 3; $c++) {
      $series = $chart.SeriesCollection($c)
      $series.Format.Fill.ForeColor.RGB = $colors[$c - 1]
      $series.HasDataLabels = $true
      $series.DataLabels().NumberFormat = '0%'
      if ($c -eq 1) { $series.DataLabels().Format.TextFrame2.TextRange.Font.Fill.ForeColor.RGB = 0xFFFFFF }
      for ($r = 0; $r -lt $item.rows.Count; $r++) {
        if ([double]$item.rows[$r].values[$c - 1] -lt 9) { $series.Points($r + 1).DataLabel.Delete() | Out-Null }
      }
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
