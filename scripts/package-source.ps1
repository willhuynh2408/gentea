$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$archiveRoot = Join-Path $projectRoot 'outputs'
[IO.Directory]::CreateDirectory($archiveRoot) | Out-Null
$archivePath = Join-Path $archiveRoot 'giu-lo-complete.zip'
$excludedDirectories = @('node_modules','.git','.wrangler','.sites-runtime','.vinext','.next','dist','outputs','coverage','.agents','.codex','.aws','work')
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archiveStream = [IO.File]::Open($archivePath,[IO.FileMode]::Create)
$sourceArchive = [IO.Compression.ZipArchive]::new($archiveStream,[IO.Compression.ZipArchiveMode]::Create)
$script:packagedFiles = 0
function Add-SourceDirectory([string]$directory) {
  foreach ($entry in Get-ChildItem -LiteralPath $directory -Force) {
    if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
    if ($entry.PSIsContainer) {
      $relativeDirectory = $entry.FullName.Substring($projectRoot.Length+1).Replace('\','/')
      if ($relativeDirectory -in @('.superdesign/init','.superdesign/tmp')) { continue }
      if ($entry.Name -notin $excludedDirectories) { Add-SourceDirectory $entry.FullName }
    } elseif (($entry.Name -eq '.env.example' -or $entry.Name -notlike '.env*') -and $entry.Name -notlike '.dev.vars*' -and $entry.Extension -notin @('.pem','.key','.log','.tsbuildinfo')) {
      $entryName = 'giu-lo/' + $entry.FullName.Substring($projectRoot.Length+1).Replace('\','/')
      [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($sourceArchive,$entry.FullName,$entryName,[IO.Compression.CompressionLevel]::Optimal) | Out-Null
      $script:packagedFiles++
    }
  }
}
try { Add-SourceDirectory $projectRoot } finally { $sourceArchive.Dispose(); $archiveStream.Dispose() }
Write-Output "Packaged $script:packagedFiles source files into $archivePath"
Get-FileHash -LiteralPath $archivePath -Algorithm SHA256
