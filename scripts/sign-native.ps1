param([string]$CertificateThumbprint)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path $PSScriptRoot -Parent
$output=Join-Path $projectRoot 'native\artifacts'
$executable=Join-Path $output 'InkDesk.Native.exe'
if(!(Test-Path -LiteralPath $executable)){throw 'Build the native helper first.'}
if($CertificateThumbprint){
  $certificate=Get-Item -LiteralPath "Cert:\CurrentUser\My\$CertificateThumbprint"
}else{
  $certificate=New-SelfSignedCertificate -Subject 'CN=InkDesk Local Development' -Type CodeSigningCert -CertStoreLocation 'Cert:\CurrentUser\My' -KeyAlgorithm RSA -KeyLength 3072 -HashAlgorithm SHA256 -KeyExportPolicy NonExportable -NotAfter (Get-Date).AddDays(30) -FriendlyName 'InkDesk native helper local test (30 days)'
}
if(!$certificate.HasPrivateKey){throw 'The signing certificate must have an accessible private key.'}
$signature=Set-AuthenticodeSignature -LiteralPath $executable -Certificate $certificate -HashAlgorithm SHA256
if(!$signature.SignerCertificate -or $signature.SignerCertificate.Thumbprint -ne $certificate.Thumbprint){throw 'Authenticode signing failed.'}
Export-Certificate -Cert $certificate -FilePath (Join-Path $output 'InkDesk.Local.cer') -Type CERT | Out-Null
$metadata=[ordered]@{version='1.0.0';file='InkDesk.Native.exe';sha256=(Get-FileHash -LiteralPath $executable -Algorithm SHA256).Hash;certificateThumbprint=$certificate.Thumbprint;certificateSubject=$certificate.Subject;certificateExpires=$certificate.NotAfter.ToUniversalTime().ToString('o');signatureStatus=[string]$signature.Status;trustInstalled=$false}
$metadata | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $output 'deployment.json') -Encoding UTF8
$metadata | ConvertTo-Json
Write-Output 'Signed only. No certificate trust, Program Files installation, or Windows policy changes have been made.'
