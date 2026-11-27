$ErrorActionPreference='Stop'
$projectRoot=Split-Path $PSScriptRoot -Parent
$compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if(!(Test-Path -LiteralPath $compiler)){throw 'The Windows x64 .NET Framework C# compiler is required.'}
$nativeRoot=Join-Path $projectRoot 'native\InkDesk.Native'
$output=Join-Path $projectRoot 'native\artifacts'
New-Item -ItemType Directory -Path $output -Force | Out-Null
$references=@('/reference:System.Web.Extensions.dll','/reference:System.Core.dll','/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll')
& $compiler /nologo /platform:x64 /optimize+ /target:winexe "/win32manifest:$nativeRoot\app.manifest" "/out:$output\InkDesk.Native.exe" @references "$nativeRoot\Program.cs" "$nativeRoot\DesktopMagnifier.cs" "$nativeRoot\MouseGestures.cs"
if($LASTEXITCODE -ne 0){throw 'UIAccess helper compilation failed.'}
& $compiler /nologo /platform:x64 /optimize+ /define:PROBE /target:exe "/win32manifest:$nativeRoot\probe.manifest" "/out:$output\InkDesk.Native.Probe.exe" @references "$nativeRoot\Program.cs" "$nativeRoot\DesktopMagnifier.cs" "$nativeRoot\MouseGestures.cs"
if($LASTEXITCODE -ne 0){throw 'Read-only probe compilation failed.'}
Get-FileHash -Algorithm SHA256 -LiteralPath "$output\InkDesk.Native.exe","$output\InkDesk.Native.Probe.exe" | Select-Object Path,Hash
