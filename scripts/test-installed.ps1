param([string]$Runtime = $env:DSH_NODE_EXECUTABLE, [string]$TestScript = '../test/integration.mjs')
$ErrorActionPreference = 'Stop'
if (-not $Runtime -or -not $env:DSH_INSTALL_DIR) { throw 'Run from a DSH session with DSH_NODE_EXECUTABLE and DSH_INSTALL_DIR set.' }
$start = [System.Diagnostics.ProcessStartInfo]::new($Runtime)
$start.ArgumentList.Add((Join-Path $PSScriptRoot $TestScript))
$start.Environment['ELECTRON_RUN_AS_NODE'] = '1'
$start.UseShellExecute = $false
$start.RedirectStandardOutput = $true
$start.RedirectStandardError = $true
$start.StandardOutputEncoding = [System.Text.Encoding]::UTF8
$start.StandardErrorEncoding = [System.Text.Encoding]::UTF8
$process = [System.Diagnostics.Process]::Start($start)
$stderr = $process.StandardError.ReadToEndAsync()
$stdout = $process.StandardOutput.ReadToEnd()
$process.WaitForExit()
[Console]::Out.Write($stdout)
[Console]::Error.Write($stderr.Result)
exit $process.ExitCode
