#Requires -RunAsAdministrator
param([switch]$RemoveLocalDevelopmentTrust)
$ErrorActionPreference='Stop'
$targetRoot=Join-Path $env:ProgramFiles 'InkDesk\Native'
$metadataPath=Join-Path $targetRoot 'deployment.json'
if(!(Test-Path -LiteralPath $metadataPath)){throw 'No InkDesk native deployment record found.'}
$metadata=Get-Content -LiteralPath $metadataPath -Raw | ConvertFrom-Json
if($metadata.certificateThumbprint -notmatch '^[A-Fa-f0-9]{40}$'){throw 'Invalid deployment certificate thumbprint.'}
# Only exact known files/certificates are removed. No recursive directory delete.
$target=Join-Path $targetRoot 'InkDesk.Native.exe'
if(Test-Path -LiteralPath $target){Remove-Item -LiteralPath $target}
if($RemoveLocalDevelopmentTrust -and $metadata.certificateSubject -eq 'CN=InkDesk Local Development'){
  foreach($store in @('Cert:\LocalMachine\Root','Cert:\LocalMachine\TrustedPublisher')){
    $entry="$store\$($metadata.certificateThumbprint)"
    if(Test-Path -LiteralPath $entry){Remove-Item -LiteralPath $entry}
  }
}
Remove-Item -LiteralPath $metadataPath
Write-Output 'Native helper removed. No Windows magnification policies were changed.'
