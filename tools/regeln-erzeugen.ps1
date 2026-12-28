# Erzeugt zugang\firebase-regeln.json (Datenbank-Regeln) und zugang\master-passwort.txt.
#   ohne Angabe        vorhandenes Master-Passwort behalten, sonst ein neues erzeugen
#   -NeuesPasswort     neues zufälliges Master-Passwort
#   -Passwort "..."    eigenes Master-Passwort (mindestens 12 Zeichen)
# Danach: Firebase-Konsole -> Realtime Database -> Regeln -> Inhalt ersetzen -> Veröffentlichen.
param([switch]$NeuesPasswort, [string]$Passwort)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$zugang = Join-Path $root 'zugang'
$enc = New-Object System.Text.UTF8Encoding($false)

$link = [IO.File]::ReadAllText((Join-Path $zugang 'link-fuer-teams.txt'), [Text.Encoding]::UTF8)
if ($link -notmatch 'code=([a-z0-9-]{6,60})') { throw 'Kein Zugangscode in zugang\link-fuer-teams.txt gefunden.' }
$code = $matches[1]

$pwDatei = Join-Path $zugang 'master-passwort.txt'
if (-not $Passwort -and -not $NeuesPasswort -and (Test-Path $pwDatei)) {
  if ([IO.File]::ReadAllText($pwDatei, [Text.Encoding]::UTF8) -match 'Master-Passwort: (\S+)') { $Passwort = $matches[1] }
}
if (-not $Passwort) {
  $zeichen = 'abcdefghjkmnpqrstuvwxyz23456789'; $rng = [Security.Cryptography.RandomNumberGenerator]::Create(); $b = New-Object byte[] 1; $z = ''
  while ($z.Length -lt 12) { $rng.GetBytes($b); if ($b[0] -lt 248) { $z += $zeichen[$b[0] % 31] } }
  $Passwort = $z.Substring(0, 4) + '-' + $z.Substring(4, 4) + '-' + $z.Substring(8, 4)
}
if ($Passwort.Length -lt 12 -or $Passwort -match '\s') { throw 'Das Master-Passwort braucht mindestens 12 Zeichen und keine Leerzeichen.' }

# Gleiche Rechnung wie rechneNachweis() in app\stand.js
$kdf = New-Object Security.Cryptography.Rfc2898DeriveBytes([Text.Encoding]::UTF8.GetBytes($Passwort), [Text.Encoding]::UTF8.GetBytes('gelbesaecke-chef'), 200000, [Security.Cryptography.HashAlgorithmName]::SHA256)
$nachweis = -join ($kdf.GetBytes(32) | ForEach-Object { $_.ToString('x2') })

# Der Nachweis zählt nur, wenn er in genau dieser Änderung neu geschrieben wird (t = Serverzeit, vorher ein anderer Wert)
function Chef($ebenen) { $w = 'newData' + ('.parent()' * $ebenen) + ".child('nachweis')"; "$w.child('p').val() === '$nachweis' && $w.child('t').val() === now && root.child('nachweis/t').val() !== now" }
# Nur das laufende Jahr ist änderbar, und nur solange der Chef nicht gestoppt oder die Austragung beendet hat
$offen = "!root.child('raum/$code/gesperrt').exists()"
$jahrLaeuft = "(root.child('raum/$code/runde/id').val() === `$jahr || (`$jahr === 'start' && !root.child('raum/$code/runde').exists()))"
$jahrAktiv = "!root.child('raum/$code/beendet').child(`$jahr).exists() && $offen && $jahrLaeuft"
$regeln = @"
{
  "rules": {
    ".read": false,
    ".write": false,
    "nachweis": {
      ".write": "newData.child('p').val() === '$nachweis' && newData.child('t').val() === now && data.child('t').val() !== now"
    },
    "raum": {
      "$code": {
        ".read": true,
        ".write": "$(Chef 2)",
        "runde": {
          ".validate": "newData.child('id').isString() && newData.child('id').val().matches(/^[0-9]{4}$/) && newData.child('name').isString()"
        },
        "teams": {
          "`$team": {
            ".write": "$offen && !data.exists() && newData.exists()",
            ".validate": "newData.child('name').isString() && newData.child('name').val().length > 0 && newData.child('name').val().length <= 60"
          }
        },
        "ladung": {
          "`$jahr": {
            "`$id": {
              ".write": "$jahrAktiv && (!data.exists() || !newData.exists())",
              ".validate": "newData.child('n').isNumber() && newData.child('n').val() > 0 && newData.child('n').val() <= 5000 && newData.child('t').isNumber() && newData.child('v').isString() && (newData.child('an').isString() || newData.child('von').isString())"
            }
          }
        },
        "chat": {
          "`$jahr": {
            "`$id": {
              ".write": "$jahrLaeuft && !data.exists() && newData.exists()",
              ".validate": "newData.child('x').isString() && newData.child('x').val().length > 0 && newData.child('x').val().length <= 500 && newData.child('t').isNumber() && newData.child('v').isString() && newData.child('v').val().length <= 40 && newData.child('h').isString() && newData.child('h').val().length <= 40 && (!newData.child('o').exists() || (newData.child('o/la').isNumber() && newData.child('o/lo').isNumber()))"
            }
          }
        },
        "standort": {
          "`$handy": {
            ".write": true,
            ".validate": "`$handy.length <= 40 && newData.child('la').isNumber() && newData.child('lo').isNumber() && newData.child('g').isNumber() && newData.child('t').isNumber() && newData.child('v').isString() && newData.child('v').val().length <= 40"
          }
        },
        "stand": {
          "`$jahr": {
            "`$sektion": {
              "team": {
                ".write": "$jahrAktiv",
                ".validate": "newData.isString() && newData.val().length <= 40"
              },
              "notiz": {
                ".write": "$jahrAktiv",
                ".validate": "newData.isString() && newData.val().length <= 5000"
              },
              "haus": {
                "`$haus": {
                  ".write": "$jahrAktiv",
                  ".validate": "newData.child('r').isNumber() && newData.child('r').val() >= 0 && newData.child('r').val() <= 30 && newData.child('t').isNumber() && newData.child('v').isString()"
                }
              }
            }
          }
        }
      }
    },
    "protokoll": {
      "$code": {
        ".read": true,
        "`$jahr": {
          "`$id": {
            ".write": "!data.exists() && newData.exists()",
            ".validate": "newData.child('t').isNumber() && newData.child('p').isString() && newData.child('p').val().length <= 200"
          }
        }
      }
    },
    "sicherung": {
      "$code": {
        ".read": true,
        ".write": "$(Chef 2)"
      }
    },
    "archiv": {
      "$code": {
        ".read": true,
        "`$jahr": {
          ".write": "!data.exists() && $(Chef 3)"
        }
      }
    }
  }
}
"@
$null = $regeln | ConvertFrom-Json
[IO.File]::WriteAllText((Join-Path $zugang 'firebase-regeln.json'), $regeln, $enc)
[IO.File]::WriteAllText($pwDatei, "Nur für den Chef, nicht weitergeben!`r`nMaster-Passwort: $Passwort`r`n`r`nGilt erst, wenn zugang\firebase-regeln.json in der Firebase-Konsole veröffentlicht ist.`r`n", $enc)
Write-Host 'Fertig: zugang\firebase-regeln.json und zugang\master-passwort.txt'
Write-Host 'Jetzt in der Firebase-Konsole unter Realtime Database -> Regeln einfügen und veröffentlichen.'
