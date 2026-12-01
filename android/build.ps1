param(
    [Parameter(Mandatory)][string]$Jdk,
        [Parameter(Mandatory)][string]$BuildTools,
            [Parameter(Mandatory)][string]$AndroidJar,
                [Parameter(Mandatory)][string]$WorkDirectory,
                    [Parameter(Mandatory)][string]$OutputApk
                    )
                    $ErrorActionPreference = 'Stop'

                    function Invoke-ScannerTool {
                        param([string]$Command, [string[]]$ToolArguments)
                            & $Command @ToolArguments
                                if ($LASTEXITCODE -ne 0) { throw "$Command exited with $LASTEXITCODE" }
                                }

                                $project = Split-Path -Parent $PSScriptRoot
                                $scratch = New-Item -ItemType Directory -Force -Path $WorkDirectory
                                $build = New-Item -ItemType Directory -Path (Join-Path $scratch.FullName ([Guid]::NewGuid().ToString()))
                                $classes = New-Item -ItemType Directory -Path (Join-Path $build.FullName 'classes')
                                $dex = New-Item -ItemType Directory -Path (Join-Path $build.FullName 'dex')
                                $assets = New-Item -ItemType Directory -Path (Join-Path $build.FullName 'assets')
                                $web = New-Item -ItemType Directory -Path (Join-Path $assets.FullName 'web')
                                $javaBin = Join-Path $Jdk 'bin'

                                Invoke-ScannerTool 'node' @((Join-Path $project 'build.cjs'))
                                $webFiles = @('index.html','style.css','scan.js','app.js','install.js','app.webmanifest','icon.svg','service-worker.js')
                                foreach ($asset in $webFiles) {
                                    Copy-Item -LiteralPath (Join-Path (Join-Path $project 'dist') $asset) -Destination $web.FullName
                                    }

                                    $javaFiles = @(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'src') -Recurse -File -Filter '*.java' | Select-Object -ExpandProperty FullName)
                                    $javaArgs = @('-encoding','UTF-8','--release','8','-classpath',$AndroidJar,'-d',$classes.FullName) + $javaFiles
                                    Invoke-ScannerTool (Join-Path $javaBin 'javac.exe') $javaArgs
                                    $classJar = Join-Path $build.FullName 'classes.jar'
                                    Invoke-ScannerTool (Join-Path $javaBin 'jar.exe') @('cf',$classJar,'-C',$classes.FullName,'.')
                                    Invoke-ScannerTool (Join-Path $javaBin 'java.exe') @('-cp',(Join-Path $BuildTools 'lib/d8.jar'),'com.android.tools.r8.D8','--min-api','26','--lib',$AndroidJar,'--output',$dex.FullName,$classJar)

                                    $compiled = Join-Path $build.FullName 'resources.zip'
                                    $unsigned = Join-Path $build.FullName 'unsigned.apk'
                                    $aligned = Join-Path $build.FullName 'aligned.apk'
                                    $aapt = Join-Path $BuildTools 'aapt2.exe'
                                    Invoke-ScannerTool $aapt @('compile','--dir',(Join-Path $PSScriptRoot 'res'),'-o',$compiled)
                                    Invoke-ScannerTool $aapt @('link','-I',$AndroidJar,'--manifest',(Join-Path $PSScriptRoot 'AndroidManifest.xml'),'-o',$unsigned,$compiled)
                                    # The Windows aapt2 asset flag can emit backslashes in ZIP entry names.
                                    Invoke-ScannerTool (Join-Path $javaBin 'jar.exe') @('ufM',$unsigned,'-C',$build.FullName,'assets','-C',$dex.FullName,'classes.dex')

                                    Add-Type -AssemblyName System.IO.Compression.FileSystem
                                    $archive = [System.IO.Compression.ZipFile]::OpenRead($unsigned)
                                    try {
                                        foreach ($asset in $webFiles) {
                                                if (!$archive.GetEntry("assets/web/$asset")) { throw "APK is missing assets/web/$asset" }
                                                    }
                                                        if (!$archive.GetEntry('classes.dex')) { throw 'APK is missing its compiled Android code.' }
                                                            $resourceTable = $archive.GetEntry('resources.arsc')
                                                                if (!$resourceTable -or $resourceTable.CompressedLength -ne $resourceTable.Length) {
                                                                        throw 'APK resource table must be stored uncompressed.'
                                                                            }
                                                                            } finally {
                                                                                $archive.Dispose()
                                                                                }
                                                                                Invoke-ScannerTool (Join-Path $BuildTools 'zipalign.exe') @('-f','4',$unsigned,$aligned)

                                                                                # Keep the same signing identity across local builds. The passphrase is protected by Windows DPAPI.
                                                                                $keyStore = Join-Path $scratch.FullName 'scanner-signing.p12'
                                                                                $keySecret = Join-Path $scratch.FullName 'scanner-signing.dpapi'
                                                                                try {
                                                                                    if (Test-Path -LiteralPath $keyStore) {
                                                                                            $password = Get-Content -Raw -LiteralPath $keySecret | ConvertTo-SecureString
                                                                                                    $env:SCANNER_APK_KEY_PASSWORD = [System.Net.NetworkCredential]::new('', $password).Password
                                                                                                        } else {
                                                                                                                $env:SCANNER_APK_KEY_PASSWORD = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
                                                                                                                        $env:SCANNER_APK_KEY_PASSWORD | ConvertTo-SecureString -AsPlainText -Force |
                                                                                                                                    ConvertFrom-SecureString | Set-Content -LiteralPath $keySecret -NoNewline
                                                                                                                                            Invoke-ScannerTool (Join-Path $javaBin 'keytool.exe') @('-genkeypair','-keystore',$keyStore,'-storetype','PKCS12','-storepass:env','SCANNER_APK_KEY_PASSWORD','-alias','material-scanner','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=Material Scanner')
                                                                                                                                                }
                                                                                                                                                    $signer = Join-Path $BuildTools 'lib/apksigner.jar'
                                                                                                                                                        Invoke-ScannerTool (Join-Path $javaBin 'java.exe') @('-jar',$signer,'sign','--ks',$keyStore,'--ks-key-alias','material-scanner','--ks-pass','env:SCANNER_APK_KEY_PASSWORD','--v4-signing-enabled','false','--out',$OutputApk,$aligned)
                                                                                                                                                            Invoke-ScannerTool (Join-Path $javaBin 'java.exe') @('-jar',$signer,'verify','--verbose',$OutputApk)
                                                                                                                                                                Invoke-ScannerTool (Join-Path $BuildTools 'zipalign.exe') @('-c','4',$OutputApk)
                                                                                                                                                                    Invoke-ScannerTool $aapt @('dump','badging',$OutputApk)
                                                                                                                                                                    } finally {
                                                                                                                                                                        Remove-Item Env:SCANNER_APK_KEY_PASSWORD -ErrorAction SilentlyContinue
                                                                                                                                                                        }
                                                                                                                                                                        
