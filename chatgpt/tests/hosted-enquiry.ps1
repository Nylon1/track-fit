param(
  [Parameter(Mandatory)][string]$Deployment,
  [switch]$Send,
  [guid]$ExistingSubmissionId = [guid]::Empty,
  [string]$ExpectedReference
)
$ErrorActionPreference = 'Stop'
if (!$Send -and ($ExistingSubmissionId -eq [guid]::Empty -or !$ExpectedReference)) { throw 'Specify -Send for a new synthetic submission, or supply the ID and reference of an existing synthetic enquiry.' }
$target = [Uri]$Deployment
if ($target.Scheme -ne 'https' -or ($target.Host -ne 'www.curtaintrackfitters.com' -and $target.Host -notmatch '^track-[a-z0-9]+-hamzas-projects-4ef62f35\.vercel\.app$')) { throw 'Unexpected TrackFit deployment host.' }
$file = New-TemporaryFile
function Post-Enquiry($body) {
  [IO.File]::WriteAllText($file.FullName,($body | ConvertTo-Json -Depth 14 -Compress))
  $output = & vercel curl /api/enquiries --deployment $Deployment -- --header 'Content-Type: application/json' --data-binary ('@' + $file.FullName)
  if ($LASTEXITCODE -ne 0) { throw 'Hosted request failed.' }
  return ($output | Out-String | ConvertFrom-Json)
}
try {
  $snapshot = @{
    tool='bay-window-calculator'
    inputs=@{ unit='cm'; geometry='bay'; baySections=@(100,210,120); rightExtension=30; leftExtension=15; heading='wave' }
    estimates=@{ totalTrackLength=475; flatWidth=950; leftStack=65; rightStack=65; clearOpening=345 }
    assumptions=@('Pair of wave curtains at 2x fullness and medium fabric bulk')
    outstanding=@('Confirm the final bend geometry and mounting line with a fitter')
  }
  $prepared = Post-Enquiry @{action='prepare';snapshot=$snapshot}
  if (!$prepared.draft) { throw "Intake could not prepare the synthetic plan: $($prepared.error)" }
  $restored = Post-Enquiry @{action='restore';draft=$prepared.draft}
  if ($restored.snapshot.inputs.rightExtension -ne 30 -or $restored.snapshot.estimates.totalTrackLength -ne 475) { throw 'The hosted plan did not survive the handover.' }
  $image = (node -e 'require("sharp")({create:{width:16,height:16,channels:3,background:"#dce5cc"}}).png().toBuffer().then(bytes=>console.log(bytes.toString("base64")))').Trim()
  if (!$image) { throw 'Synthetic image preparation failed.' }
  $id = if ($ExistingSubmissionId -eq [guid]::Empty) { [guid]::NewGuid().ToString() } else { $ExistingSubmissionId.ToString() }
  $submitted = @{
    action='submit';draft=$prepared.draft;submissionId=$id;consent=$true;planConfirmed=$true
    contact=@{ fullName='TrackFit QA Website';email='enquiries@curtainsuk.com';phone='+97433123456';country='QA';city='Doha';postcode='';customerType='Architect';service='Supply and delivery';requirements='SYNTHETIC QA ONLY. Verify private photo handling and the revised wave bay. No reply required.' }
    photos=@(@{mime='image/png';base64=$image})
  }
  $receipt = Post-Enquiry $submitted
  if (!$receipt.received -or !$receipt.reference) { throw "Enquiry did not record a receipt: $($receipt.error)" }
  if ($ExpectedReference -and $receipt.reference -ne $ExpectedReference) { throw 'The recorded reference did not match the existing synthetic enquiry.' }
  $again = Post-Enquiry $submitted
  if ($again.reference -ne $receipt.reference) { throw "Retry for $($receipt.reference) did not return its original receipt: $($again.error)" }
  [PSCustomObject]@{ reference=$receipt.reference; mailAccepted=$receipt.emailAccepted; duplicateReference=$again.reference; rightExtension=30; estimatedRun=475; country='QA'; photographs=1 } | ConvertTo-Json
} finally { Remove-Item -LiteralPath $file.FullName }
