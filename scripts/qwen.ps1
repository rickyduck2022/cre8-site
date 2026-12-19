# Run from the repository with .\scripts\qwen.ps1 plan Media-upload-and-messenger
[CmdletBinding()]
param(
    [Parameter(Mandatory, Position=0)][ValidateSet('run','resume','preflight','split','review','fix','verify','apply','status','doctor','benchmark','proposal','plan','revise','implement','learn','logs')][string]$Command,
    [string]$Coder,
    [switch]$Resume,
    [string]$Reviewer,
    [switch]$Approve,
    [Parameter(Position=1)][string]$Story,
    [switch]$Once,
    [switch]$Stream,
    [switch]$History,
    [switch]$Raw,
    [string]$Model = 'qwen3.6:35b-a3b',
    [string]$Feedback,
    [switch]$Preview
)
if ($Command -eq 'logs') {
    $arguments = @('logs')
    if ($Once) { $arguments += '--once' }
    if ($Stream) { $arguments += '--stream' }
    if ($History) { $arguments += '--history' }
    if ($Raw) { $arguments += '--raw' }
} elseif ($Command -in @('doctor','benchmark','status')) {
    $arguments = @($Command.ToLowerInvariant())
    if ($Story) { $arguments += $Story }
    if ($PSBoundParameters.ContainsKey('Model')) { $arguments += @('--model',$Model) }
} else {
    if (!$Story) { throw 'A story is required.' }
    $arguments = @($Command.ToLowerInvariant(), $Story)
    if ($PSBoundParameters.ContainsKey('Model')) { $arguments += @('--model',$Model) }
}
if ($Feedback) { $arguments += @('--feedback', $Feedback) }
if ($Preview) { $arguments += '--preview' }
if ($Resume) { $arguments += '--resume' }
if ($Reviewer) { $arguments += @('--reviewer', $Reviewer) }
if ($Coder) { $arguments += @('--coder', $Coder) }
if ($Approve) { $arguments += '--approve' }
& node (Join-Path $PSScriptRoot 'qwen.mjs') @arguments
if ($LASTEXITCODE) { throw 'Qwen command failed. See the error above.' }
