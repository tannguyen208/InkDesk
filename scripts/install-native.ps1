#Requires -RunAsAdministrator
param(
  [switch]$TrustLocalDevelopmentCertificate,
  [Parameter(Mandatory=$true)][ValidatePattern('^[A-Fa-f0-9]{64}$')][string]$ExpectedSha256,
  [Parameter(Mandatory=$true)][ValidatePattern('^[A-Fa-f0-9]{40}$')][string]$ExpectedCertificateThumbprint
)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path $PSScriptRoot -Parent
$source=Join-Path $projectRoot 'native\artifacts'
$metadata=Get-Content -LiteralPath (Join-Path $source 'deployment.json') -Raw | ConvertFrom-Json
if($metadata.sha256 -ne $ExpectedSha256 -or $metadata.certificateThumbprint -ne $ExpectedCertificateThumbprint){throw 'Deployment no longer matches the exact hash/certificate approved for installation.'}
$executable=Join-Path $source 'InkDesk.Native.exe'
if((Get-FileHash -LiteralPath $executable -Algorithm SHA256).Hash -ne $metadata.sha256){throw 'Helper hash changed after signing. Rebuild/review/sign before installing.'}
$certificate=[System.Security.Cryptography.X509Certificates.X509Certificate2]::new((Join-Path $source 'InkDesk.Local.cer'))
if($certificate.Thumbprint -ne $metadata.certificateThumbprint){throw 'Certificate thumbprint does not match the reviewed deployment.'}
$signature=Get-AuthenticodeSignature -LiteralPath $executable
if(!$signature.SignerCertificate -or $signature.SignerCertificate.Thumbprint -ne $certificate.Thumbprint){throw 'Embedded Authenticode signer mismatch.'}
if($certificate.NotAfter -lt (Get-Date)){throw 'The helper certificate has expired.'}
$added=@()
$targetRoot=Join-Path $env:ProgramFiles 'InkDesk\Native'
$target=Join-Path $targetRoot 'InkDesk.Native.exe'
try{
  if($signature.Status -ne 'Valid'){
    if(!$TrustLocalDevelopmentCertificate){throw 'The certificate is not trusted. Review deployment.json and explicitly approve local certificate trust before using -TrustLocalDevelopmentCertificate.'}
    foreach($store in @('Cert:\LocalMachine\Root','Cert:\LocalMachine\TrustedPublisher')){
      if(!(Test-Path -LiteralPath "$store\$($certificate.Thumbprint)")){
        Import-Certificate -FilePath (Join-Path $source 'InkDesk.Local.cer') -CertStoreLocation $store | Out-Null
        $added+="$store\$($certificate.Thumbprint)"
      }
    }
  }
  $signature=Get-AuthenticodeSignature -LiteralPath $executable
  if($signature.Status -ne 'Valid'){throw "Windows did not validate the signed helper: $($signature.Status)"}
  New-Item -ItemType Directory -Path $targetRoot -Force | Out-Null
  $acl=[System.Security.AccessControl.DirectorySecurity]::new()
  $acl.SetAccessRuleProtection($true,$false)
  foreach($rule in @(@('S-1-5-18','FullControl'),@('S-1-5-32-544','FullControl'),@('S-1-5-32-545','ReadAndExecute'))){
    $identity=[System.Security.Principal.SecurityIdentifier]::new($rule[0])
    $permission=[System.Security.AccessControl.FileSystemAccessRule]::new($identity,$rule[1],'ContainerInherit,ObjectInherit','None','Allow')
    $acl.AddAccessRule($permission)
  }
  Set-Acl -LiteralPath $targetRoot -AclObject $acl
  Copy-Item -LiteralPath $executable -Destination $target
  if((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ne $metadata.sha256){throw 'Installed helper failed hash validation.'}
  if((Get-AuthenticodeSignature -LiteralPath $target).Status -ne 'Valid'){throw 'Installed helper signature is not valid.'}
  Copy-Item -LiteralPath (Join-Path $source 'deployment.json') -Destination (Join-Path $targetRoot 'deployment.json')
  Write-Output "Installed reviewed helper: $target"
  Write-Output 'The InkDesk UI can continue running with npm run dev. Native UIAccess must still be verified by the helper handshake.'
}catch{
  foreach($item in $added){Remove-Item -LiteralPath $item}
  throw
}
