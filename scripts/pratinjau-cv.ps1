# Membuat gambar lembar CV untuk bagian Kontak dari PDF di folder public.
# Jalankan setiap kali PDF CV diganti:
#   powershell -ExecutionPolicy Bypass -File scripts/pratinjau-cv.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$out = Join-Path $root 'src\images\cv'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Storage.StorageFolder, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$methods = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
$withResult = $methods | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$withoutResult = $methods | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
function Wait-Result($operation, $type) { $withResult.MakeGenericMethod($type).Invoke($null, @($operation)).GetAwaiter().GetResult() }

foreach ($pdf in Get-ChildItem (Join-Path $root 'public') -Filter 'CV-*.pdf') {
  $file = Wait-Result ([Windows.Storage.StorageFile]::GetFileFromPathAsync($pdf.FullName)) ([Windows.Storage.StorageFile])
  $document = Wait-Result ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
  $folder = Wait-Result ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync($out)) ([Windows.Storage.StorageFolder])
  $image = Wait-Result ($folder.CreateFileAsync("$($pdf.BaseName).png", [Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])
  $stream = Wait-Result ($image.OpenAsync([Windows.Storage.FileAccessMode]::ReadWrite)) ([Windows.Storage.Streams.IRandomAccessStream])
  $options = New-Object Windows.Data.Pdf.PdfPageRenderOptions
  $options.DestinationWidth = 720
  $page = $document.GetPage(0)
  $withoutResult.Invoke($null, @($page.RenderToStreamAsync($stream, $options))).GetAwaiter().GetResult() | Out-Null
  $page.Dispose(); $stream.Dispose()
  Write-Output "$($pdf.BaseName).png"
}
