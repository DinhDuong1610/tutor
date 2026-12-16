# API smoke for PLAN-R0 10.6, Windows PowerShell 5.1. Run after up.ps1 + seed.ps1.
# Credentials must match the original seed; seed.ps1 deliberately preserves existing credentials.
# Creates labelled synthetic records. Ends only the class created by this run, never L1/L2.
# This is a quick API check, not UI acceptance, load testing or backup/restore acceptance.
[CmdletBinding()]
param(
    [string]$BaseUrl = 'http://localhost:8080/api/v1',
    [ValidateRange(0, [long]::MaxValue)][long]$AiMoneyCapVnd = 0,
    # For UI acceptance of the AI screens only: keep the AI policy enabled after D04.
    [switch]$LeaveAiEnabled,
    [switch]$SelfTest
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8

function Assert-Smoke([bool]$Condition, [string]$Reason) {
    if (-not $Condition) { throw [InvalidOperationException]::new("SMOKE: $Reason") }
}
function Get-SeedId([string]$Key) {
    $md5 = [Security.Cryptography.MD5]::Create()
    try { $bytes = $md5.ComputeHash([Text.Encoding]::UTF8.GetBytes("tutorbridge-demo-v1:$Key")) }
    finally { $md5.Dispose() }
    $bytes[6] = ($bytes[6] -band 15) -bor 48
    $bytes[8] = ($bytes[8] -band 63) -bor 128
    $hex = -join ($bytes | ForEach-Object { $_.ToString('x2') })
    return '{0}-{1}-{2}-{3}-{4}' -f $hex.Substring(0,8),$hex.Substring(8,4),$hex.Substring(12,4),$hex.Substring(16,4),$hex.Substring(20)
}
function Get-Totp([string]$Secret, [long]$Seconds = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) {
    Assert-Smoke ($Secret -cmatch '^[A-Z2-7]{32}$') 'TB_DEMO_MFA_BASE32 phai gom 32 ky tu base32.'
    $key = New-Object byte[] 20
    $buffer = 0; $bits = 0; $index = 0
    foreach ($ch in $Secret.ToCharArray()) {
        $buffer = (($buffer -band 65535) -shl 5) -bor 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.IndexOf($ch)
        $bits += 5
        if ($bits -ge 8) { $bits -= 8; $key[$index++] = ($buffer -shr $bits) -band 255 }
    }
    $counter = [BitConverter]::GetBytes([long][Math]::Floor($Seconds / 30))
    if ([BitConverter]::IsLittleEndian) { [Array]::Reverse($counter) }
    $hmac = New-Object Security.Cryptography.HMACSHA1
    try { $hmac.Key = $key; $hash = $hmac.ComputeHash($counter) } finally { $hmac.Dispose() }
    $offset = $hash[19] -band 15
    $number = (($hash[$offset] -band 127) -shl 24) -bor ([int]$hash[$offset+1] -shl 16) -bor ([int]$hash[$offset+2] -shl 8) -bor $hash[$offset+3]
    return ($number % 1000000).ToString('D6')
}
function New-SmokePdf {
    # Authored synthetic PDF: offsets and stream length are computed from actual ASCII bytes.
    $content = "BT /F1 12 Tf 50 780 Td ([DEMO SMOKE] Solve x + 1 = 2.) Tj ET`n"
    $objects = @(
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
        ("<< /Length $($content.Length) >>`nstream`n" + $content + 'endstream')
    )
    $pdf = "%PDF-1.4`n"; $offsets = @()
    for ($i = 0; $i -lt $objects.Count; $i++) {
        $offsets += $pdf.Length
        $pdf += "$($i + 1) 0 obj`n$($objects[$i])`nendobj`n"
    }
    $xref = $pdf.Length
    $pdf += "xref`n0 6`n0000000000 65535 f `n"
    foreach ($offset in $offsets) { $pdf += $offset.ToString('D10') + " 00000 n `n" }
    $pdf += "trailer`n<< /Size 6 /Root 1 0 R >>`nstartxref`n$xref`n%%EOF`n"
    return ,([Text.Encoding]::ASCII.GetBytes($pdf))
}
function Get-SafeReason($Failure) {
    # Never emit raw exceptions/response bodies: they may contain credentials or private content.
    $message = $Failure.Exception.Message
    if ($message.StartsWith('SMOKE: ')) { return $message.Substring(7) }
    return 'Loi noi bo script; khong in exception de tranh lo du lieu.'
}
function Get-AiSkipReason([string]$Key, [string]$Rate) {
    if ([string]::IsNullOrWhiteSpace($Key)) { return 'thieu OPENROUTER_API_KEY trong moi truong' }
    if ([string]::IsNullOrWhiteSpace($Rate)) { return 'thieu TB_AI_USD_VND_RATE trong moi truong' }
    return ''
}
function Invoke-AiSmoke([string]$ClassId, [string]$SourceId, [string]$Model,
        [int]$TimeoutSeconds = 120, [int]$PollSeconds = 2, [long]$MoneyCapVnd = 0) {
    # The API exposes accounting per policy version, not per job. Use a new, idle version.
    $policy = Invoke-Api QT-AI GET '/admin/ai-policy'
    Assert-Smoke (-not $policy.Data.enabled -and $policy.Data.queuedJobs -eq 0 -and $policy.Data.runningJobs -eq 0) 'Can tat AI va het tac vu truoc smoke AI.'
    if ($MoneyCapVnd -eq 0) { $MoneyCapVnd = $policy.Data.moneyCapVnd }
    Assert-Smoke ($MoneyCapVnd -gt 0) 'Chua co tran chi AI; cau hinh AD08 hoac truyen -AiMoneyCapVnd.'
    $body = @{enabled=$true;provider='openrouter';model=$Model;moneyCapVnd=$MoneyCapVnd;reason='[DEMO SMOKE] D04 real provider check'}
    $job = $null
    try {
        # finally also runs when the enable response is lost after the server commits.
        $enabled = Invoke-Api QT-AI PUT '/admin/ai-policy' $body @{'If-Match'=$policy.ETag}
        Assert-Smoke ($enabled.Data.enabled -and $enabled.Data.spentVnd -eq 0) 'Phien chinh sach AI moi khong rong.'
        $availability = Invoke-Api GS-1 GET "/classes/$ClassId/ai-availability"
        Assert-Smoke $availability.Data.enabled 'AI khong san sang (han muc/nguon/cau hinh).'
        $class = Read-Class $ClassId
        $sessions = Invoke-Api GS-1 GET "/classes/$ClassId/sessions?limit=50"
        $future = @($sessions.Data.items | Where-Object {[DateTimeOffset]$_.during.start -gt [DateTimeOffset]::UtcNow -and $_.state -ne 'CANCELLED'})
        Assert-Smoke ($future.Count -gt 0) 'Khong con buoi tuong lai trong L1.'
        $sessionId = $future[0].id
        $publicationPath = "/classes/$ClassId/sessions/$sessionId/publication"
        $before = Invoke-Api PH-A GET $publicationPath -Expected @(200,404)
        $source = Invoke-Api GS-1 GET "/material-versions/$SourceId"
        Assert-Smoke ($source.Data.classId -eq $ClassId -and $source.Data.state -eq 'READY') 'Nguon AI khong READY hoac sai lop.'
        $context = Invoke-Api GS-1 POST "/classes/$ClassId/preparation-contexts" @{sessionId=$sessionId;goalVersionId=$class.Data.effectiveGoalVersionId;topic='[DEMO SMOKE] Algebra practice';sources=@(@{materialVersionId=$SourceId;accessEpoch=$source.Data.accessEpoch});eligibleLogVersionIds=@();configVersion=$availability.Data.policyVersion} -Expected @(201)
        $job = Invoke-Api GS-1 POST "/classes/$ClassId/ai-jobs" @{contextId=$context.Data.id} -Expected @(202)
        $timer = [Diagnostics.Stopwatch]::StartNew()
        while ($job.Data.state -in @('QUEUED','RUNNING') -and $timer.Elapsed.TotalSeconds -lt $TimeoutSeconds) {
            if ($PollSeconds -gt 0) { Start-Sleep -Seconds $PollSeconds }
            $job = Invoke-Api GS-1 GET "/ai-jobs/$($job.Data.id)"
        }
        Assert-Smoke ($job.Data.state -eq 'COMPLETED' -and [bool]$job.Data.resultPlanVersionId) 'AI khong COMPLETED trong thoi han; kiem worker/cau hinh/trang thai job.'
        $draftId = $job.Data.resultPlanVersionId
        $draft = Invoke-Api GS-1 GET "/plan-versions/$draftId"
        Assert-Smoke ($draft.Data.state -eq 'DRAFT' -and $draft.Data.origin -eq 'AI' -and $draft.Data.classId -eq $ClassId -and $draft.Data.contextId -eq $context.Data.id) 'Ket qua AI khong phai nhap rieng dung boi canh/lop.'
        Assert-Smoke (@($draft.Data.citations).Count -gt 0) 'Nhap AI khong co trich dan.'
        foreach ($citation in $draft.Data.citations) {
            Assert-Smoke ($citation.materialVersionId -eq $SourceId) 'Trich dan AI ngoai tap nguon da chon.'
            $segment = Invoke-Api GS-1 GET "/source-segments/$($citation.segmentId)"
            Assert-Smoke ($segment.Data.id -eq $citation.segmentId -and $segment.Data.materialVersionId -eq $SourceId) 'Trich dan AI khong co doan nguon hop le.'
        }
        $null = Invoke-Api PH-A GET "/plan-versions/$draftId" -Expected @(403,404)
        $after = Invoke-Api PH-A GET $publicationPath -Expected @(200,404)
        Assert-Smoke ($after.Status -eq $before.Status -and ($after.Status -eq 404 -or $after.Data.planVersionId -eq $before.Data.planVersionId)) 'AI da tu thay doi ban cong bo.'
        $cost = Invoke-Api QT-AI GET '/admin/ai-policy'
        Assert-Smoke ($cost.Data.version -eq $enabled.Data.version -and $cost.Data.queuedJobs -eq 0 -and $cost.Data.runningJobs -eq 0) 'Chinh sach/tac vu thay doi khi do chi phi.'
        Assert-Smoke ($null -ne $cost.Data.spentVnd -and $cost.Data.spentVnd -is [ValueType] -and [decimal]$cost.Data.spentVnd -ge 0 -and [decimal]$cost.Data.spentVnd -eq [Math]::Floor([decimal]$cost.Data.spentVnd)) 'Thieu chi phi VND nguyen khong am.'
        Write-Host "D04 AI: nhap rieng co trich dan hop le; chi phi phien chinh sach $($cost.Data.spentVnd) VND."
    } finally {
        try {
            if ($job -and $job.Data.state -in @('QUEUED','RUNNING')) {
                $null = Invoke-Api GS-1 POST "/ai-jobs/$($job.Data.id)/cancel" @{reason='[DEMO SMOKE] bounded wait ended'}
            }
        } finally {
            if ($LeaveAiEnabled) { Write-Host 'D04 AI: chinh sach AI de BAT theo -LeaveAiEnabled.' }
            else {
                $current = Invoke-Api QT-AI GET '/admin/ai-policy'
                $body.enabled = $false
                $null = Invoke-Api QT-AI PUT '/admin/ai-policy' $body @{'If-Match'=$current.ETag}
                Assert-Smoke (-not (Invoke-Api QT-AI GET '/admin/ai-policy').Data.enabled) 'Khong tat duoc chinh sach AI sau smoke.'
            }
        }
    }
}
if ($SelfTest) {
    # RFC 6238 SHA1 vectors, truncated to the six digits used by the real admin login.
    $secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
    foreach ($v in @(@(59,'287082'),@(1111111109,'081804'),@(1111111111,'050471'),@(1234567890,'005924'),@(2000000000,'279037'),@(20000000000,'353130'))) {
        Assert-Smoke ((Get-Totp $secret $v[0]) -ceq $v[1]) 'RFC 6238 vector failed.'
    }
    Assert-Smoke ((Get-SeedId 'L1') -match '^[a-f0-9]{8}-[a-f0-9]{4}-3[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$') 'UUID v3 format failed.'
    try { throw 'secret-that-must-not-be-printed' } catch { Assert-Smoke ((Get-SafeReason $_) -notmatch 'secret-that') 'Error redaction failed.' }
    Assert-Smoke ((Get-AiSkipReason '' '25000') -match 'OPENROUTER_API_KEY') 'Missing AI key skip failed.'
    Assert-Smoke ((Get-AiSkipReason 'synthetic' '') -match 'TB_AI_USD_VND_RATE') 'Missing AI rate skip failed.'
    Assert-Smoke (-not (Get-AiSkipReason 'synthetic' '25000')) 'Configured AI was skipped.'
    Write-Host 'SelfTest: 6 RFC TOTP vectors, UUID v3, exception redaction, AI skip reasons: PASS'
    exit 0
}
$uri = [Uri]$BaseUrl
Assert-Smoke ($uri.IsLoopback -and $uri.Scheme -in @('http','https')) 'Chi cho phep stack local loopback.'
$BaseUrl = $BaseUrl.TrimEnd('/')
Add-Type -AssemblyName System.Net.Http
$handler = New-Object Net.Http.HttpClientHandler
$handler.AllowAutoRedirect = $false
$client = New-Object Net.Http.HttpClient($handler)
$client.Timeout = [TimeSpan]::FromSeconds(30)
$tokens = @{}; $loginErrors = @{}; $results = New-Object Collections.Generic.List[object]
$state = @{}; $tag = '[DEMO SMOKE] ' + [Guid]::NewGuid().ToString('N').Substring(0,8)

function Invoke-Api([string]$Role, [string]$Method, [string]$Path, $Body = $null,
        [hashtable]$Headers = @{}, [int[]]$Expected = @(200), [string]$CommandKey = '', [byte[]]$Bytes = $null) {
    if ($Role) {
        if (-not $tokens.ContainsKey($Role)) {
            if ($loginErrors.ContainsKey($Role)) { throw [InvalidOperationException]::new("SMOKE: $($loginErrors[$Role])") }
            Assert-Smoke $false "Chua dang nhap vai $Role."
        }
    }
    $request = New-Object Net.Http.HttpRequestMessage([Net.Http.HttpMethod]::new($Method), "$BaseUrl$Path")
    try {
        if ($Role) { $request.Headers.Authorization = [Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer',$tokens[$Role]) }
        if ($Method -notin @('GET','HEAD')) {
            if (-not $CommandKey) { $CommandKey = [Guid]::NewGuid().ToString() }
            $null = $request.Headers.TryAddWithoutValidation('Idempotency-Key',$CommandKey)
        }
        foreach ($name in $Headers.Keys) { $null = $request.Headers.TryAddWithoutValidation($name,[string]$Headers[$name]) }
        if ($null -ne $Bytes) {
            $request.Content = [Net.Http.ByteArrayContent]::new($Bytes)
            $request.Content.Headers.ContentType = [Net.Http.Headers.MediaTypeHeaderValue]::new('application/pdf')
        }
        elseif ($null -ne $Body) { $request.Content = [Net.Http.StringContent]::new(($Body | ConvertTo-Json -Depth 30 -Compress),[Text.Encoding]::UTF8,'application/json') }
        try { $response = $client.SendAsync($request).GetAwaiter().GetResult() }
        catch { throw [InvalidOperationException]::new("SMOKE: $Method $Path khong ket noi duoc API trong 30 giay.") }
        try {
            $status = [int]$response.StatusCode
            $raw = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
            $data = $null
            if ($raw -and $response.Content.Headers.ContentType.MediaType -match 'json') {
                try { $data = $raw | ConvertFrom-Json } catch { Assert-Smoke $false "$Method $Path tra JSON khong hop le." }
            }
            $code = if ($data.code -cmatch '^[A-Z][A-Z0-9_]{0,99}$') { " ($($data.code))" } else { '' }
            Assert-Smoke ($status -in $Expected) "$Method $Path -> HTTP $status$code; can $($Expected -join '/')."
            return [pscustomobject]@{ Data=$data; Status=$status; ETag=[string]$response.Headers.ETag }
        } finally { $response.Dispose() }
    } finally { $request.Dispose() }
}
function Run-Step([string]$Flow, [string]$Name, [scriptblock]$Action) {
    try {
        $null = & $Action
        $results.Add([pscustomobject]@{Flow=$Flow;Passed=$true})
        Write-Host "$Flow ĐẠT: $Name"
    } catch {
        $results.Add([pscustomobject]@{Flow=$Flow;Passed=$false})
        Write-Host "$Flow HỎNG: $Name — $(Get-SafeReason $_)"
    }
}
function Login-Seed([string]$Role) {
    Assert-Smoke ([bool]$env:TB_DEMO_PASSWORD) 'Thieu TB_DEMO_PASSWORD (phai trung seed ban dau).'
    $admin = $Role.StartsWith('QT-')
    $path = if ($admin) { '/auth/admin-login' } else { '/auth/login' }
    $r = Invoke-Api '' POST $path @{email=($Role.ToLowerInvariant()+'@demo.test');password=$env:TB_DEMO_PASSWORD}
    if ($admin) {
        $r = Invoke-Api '' POST '/auth/admin-mfa' @{challengeToken=$r.Data.challengeToken;code=(Get-Totp $env:TB_DEMO_MFA_BASE32)}
    }
    Assert-Smoke ([bool]$r.Data.accessToken) "Dang nhap $Role khong tra accessToken."
    $tokens[$Role] = $r.Data.accessToken
}
function Read-Class([string]$Id, [string]$Role = 'GS-1') { Invoke-Api $Role GET "/classes/$Id" }
function Require-State([string]$Key) { Assert-Smoke ($state.ContainsKey($Key)) "Thieu tien de $Key vi buoc truoc chua dat." }
function Get-SmokeStudent([string]$Purpose) {
    # Reuse only this script's labelled profiles, so repeated smoke does not exhaust the child limit.
    $name = "[DEMO SMOKE] $Purpose"
    $students = Invoke-Api PH-A GET '/students?limit=50'
    $existing = @($students.Data.items | Where-Object {$_.displayName -ceq $name})
    Assert-Smoke ($existing.Count -le 1) "Trung ho so smoke $Purpose."
    if ($existing.Count) { return $existing[0] }
    return (Invoke-Api PH-A POST '/students' @{displayName=$name;grade=8;shortGoal='[DEMO SMOKE] Practice grade eight algebra'} -Expected @(201)).Data
}

try {
    foreach ($role in @('PH-A','PH-B','GS-1','GS-2','GS-7','QT-XM','QT-HT','QT-QL','QT-RT','QT-KT','QT-AI')) {
        try { Login-Seed $role; Write-Host "AUTH ĐẠT: $role" }
        catch { $loginErrors[$role] = Get-SafeReason $_; Write-Host "AUTH HỎNG: $role — $($loginErrors[$role])" }
    }
    $l1 = Get-SeedId 'L1'; $a1 = Get-SeedId 'A1'
    Run-Step D01 'Ho so con, gia su, quyen khac gia dinh' {
        $null = Invoke-Api PH-A GET "/students/$a1"
        $null = Invoke-Api PH-B GET "/students/$a1" -Expected @(404)
        $p = Invoke-Api GS-1 GET '/me/tutor-profile'
        Assert-Smoke ([bool]$p.Data.id) 'Ho so gia su thieu id.'
        $state.student = (Get-SmokeStudent 'scheduling').id
    }
    Run-Step D01 'Quan tri MFA va ho so xac minh duoc giao' {
        $null = Invoke-Api QT-XM GET '/admin/session'
        $v = Invoke-Api QT-XM GET '/admin/verifications?limit=20'
        Assert-Smoke (@($v.Data.items).Count -gt 0) 'Khong co ho so xac minh seed.'
        $null = Invoke-Api QT-XM GET "/admin/verifications/$($v.Data.items[0].id)"
    }
    Run-Step D02 'Nhu cau -> goi y B chu dong -> de nghi -> chot lop' {
        Require-State student
        $start = [DateTime]::Today.AddDays(7)
        $windows = @()
        for ($i=0; $i -lt 4; $i++) {
            $at = [DateTimeOffset]::new($start.AddDays(7*$i).AddHours(19.5))
            $windows += @{start=$at.ToUniversalTime().ToString('o');end=$at.AddMinutes(90).ToUniversalTime().ToString('o');kind='AVAILABLE'}
        }
        $cal = Invoke-Api PH-A GET "/students/$($state.student)/calendar" -Expected @(200,404)
        $pre = if ($cal.ETag) { @{'If-Match'=$cal.ETag} } else { @{'If-None-Match'='*'} }
        $null = Invoke-Api PH-A PUT "/students/$($state.student)/calendar" @{timezone='Asia/Ho_Chi_Minh';windows=$windows} $pre
        $n = Invoke-Api PH-A POST "/students/$($state.student)/needs" @{goal="$tag Practice grade eight algebra";budgetVndSession=200000;durationMinutes=90;frequencyPer7Days=1;cycleStartDate=$start.ToString('yyyy-MM-dd')} -Expected @(201)
        $n = Invoke-Api PH-A POST "/needs/$($n.Data.id)/confirm" @{confirmed=$true} @{'If-Match'=$n.ETag}
        $m = Invoke-Api PH-A POST "/needs/$($n.Data.id)/matching-runs" @{mode='B';needVersionId=$n.Data.versionId;fallbackExplicitlyChosen=$true} @{'If-Match'=$n.ETag} @(202)
        Assert-Smoke ($m.Data.mode -eq 'B' -and $m.Data.status -eq 'COMPLETED') 'Goi y B khong COMPLETED.'
        $c = @($m.Data.candidates | Where-Object {$_.tutor.tutorId -eq (Get-SeedId 'GS-1')})
        Assert-Smoke ($c.Count -eq 1) 'Khong co GS-1 trong goi y B; khong tu noi dieu kien.'
        $c = $c[0]
        $offer = Invoke-Api PH-A POST "/needs/$($n.Data.id)/offers" @{needVersionId=$n.Data.versionId;matchingRunId=$m.Data.id;tutorId=$c.tutor.tutorId;profileVersionId=$c.tutor.profileVersionId;tutorCalendarVersionId=$c.tutorCalendarVersionId;studentCalendarVersionId=$m.Data.studentCalendarVersionId;schedule=$c.commonSchedule;acceptUnchangedTerms=$true} @{'If-Match'=$n.ETag} @(201)
        $key = [Guid]::NewGuid().ToString()
        $accepted = Invoke-Api GS-1 POST "/offers/$($offer.Data.id)/accept" @{acceptUnchangedTerms=$true} @{'If-Match'=$offer.ETag} @(201) $key
        $state.newClass = $accepted.Data.id
        $again = Invoke-Api GS-1 POST "/offers/$($offer.Data.id)/accept" @{acceptUnchangedTerms=$true} @{'If-Match'=$offer.ETag} @(201) $key
        Assert-Smoke ($again.Data.id -eq $state.newClass) 'Replay chot lop tao lop khac.'
        $sessions = Invoke-Api PH-A GET "/classes/$($state.newClass)/sessions?limit=50"
        Assert-Smoke (@($sessions.Data.items).Count -eq 4) 'Chot lop khong tao dung 4 buoi.'
    }
    Run-Step D02 'CR-017: truc tiep, BOTH, lich xac nhan, loc vung va an E1/E2' {
        # Reuse one labelled child; successful runs close their own need through an accepted offer/class.
        $student = Get-SmokeStudent 'matching-location'
        $start = [DateTime]::Today.AddDays(8)
        $windows = @()
        for ($i=0; $i -lt 4; $i++) {
            $day = $start.AddDays(7*$i).ToString('yyyy-MM-dd')
            $at = [DateTimeOffset]::Parse("${day}T18:00:00+07:00")
            $windows += @{start=$at.ToUniversalTime().ToString('o');end=$at.AddMinutes(90).ToUniversalTime().ToString('o');kind='AVAILABLE'}
        }
        $cal = Invoke-Api PH-A GET "/students/$($student.id)/calendar" -Expected @(200,404)
        $pre = if ($cal.ETag) { @{'If-Match'=$cal.ETag} } else { @{'If-None-Match'='*'} }
        $null = Invoke-Api PH-A PUT "/students/$($student.id)/calendar" @{timezone='Asia/Ho_Chi_Minh';windows=$windows} $pre
        $existing = Invoke-Api PH-A GET "/students/$($student.id)/needs?limit=50"
        $open = @($existing.Data.items | Where-Object {$_.status -ne 'CLOSED'})
        Assert-Smoke ($open.Count -le 1) 'Nhieu nhu cau smoke dang mo.'
        $n = if ($open.Count) { Invoke-Api PH-A GET "/needs/$($open[0].id)" } else { $null }
        foreach ($mode in @('ONLINE','BOTH','IN_PERSON')) {
            $draft = @{goal="$tag Practice algebra with step by step exercises";budgetVndSession=200000;durationMinutes=90;frequencyPer7Days=1;cycleStartDate=$start.ToString('yyyy-MM-dd');teachingMode=$mode;learningGoals=@('FOUNDATION');curriculum='KET_NOI_TRI_THUC';teachingStyles=@('PATIENT_EXPLAINING')}
            if ($mode -ne 'ONLINE') { $draft.wardCode='00004' }
            if ($null -eq $n) {
                $n = Invoke-Api PH-A POST "/students/$($student.id)/needs" $draft -Expected @(201)
            } else {
                $n = Invoke-Api PH-A PATCH "/needs/$($n.Data.id)" $draft @{'If-Match'=$n.ETag}
            }
            $n = Invoke-Api PH-A POST "/needs/$($n.Data.id)/confirm" @{confirmed=$true} @{'If-Match'=$n.ETag}
            $s = Invoke-Api PH-A POST "/needs/$($n.Data.id)/matching-runs" @{mode='S';needVersionId=$n.Data.versionId;fallbackExplicitlyChosen=$false} @{'If-Match'=$n.ETag} @(202,409)
            if ($s.Status -eq 409) {
                Assert-Smoke ($s.Data.code -eq 'EMBEDDING_PENDING') 'S phai tra EMBEDDING_PENDING khi chua co vector.'
            } else {
                Assert-Smoke ($s.Data.status -eq 'COMPLETED') 'Luot S khong COMPLETED.'
                Write-Host "D02 BO QUA ca vector pending ($mode): worker da tinh xong vector; S COMPLETED."
            }
            $body = @{mode='B';needVersionId=$n.Data.versionId;fallbackExplicitlyChosen=$true}
            $m = Invoke-Api PH-A POST "/needs/$($n.Data.id)/matching-runs" $body @{'If-Match'=$n.ETag} @(202)
            Assert-Smoke ($m.Data.status -eq 'COMPLETED') 'CR-017 B khong COMPLETED.'
            $candidates = @($m.Data.candidates)
            Assert-Smoke ($candidates.Count -gt 0) 'CR-017 khong co ung vien; khong noi bo loc.'
            if ($mode -eq 'IN_PERSON') {
                Assert-Smoke (@($candidates | Where-Object {$_.tutor.tutorId -eq (Get-SeedId 'GS-6')}).Count -eq 0) 'Gia su ngoai vung van duoc goi y.'
                Assert-Smoke (@($candidates | Where-Object {$_.tutor.tutorId -eq (Get-SeedId 'GS-5')}).Count -eq 1) 'Thieu gia su truc tiep trong vung.'
                foreach ($c in $candidates) { Assert-Smoke ($null -ne $c.distanceKm) 'IN_PERSON thieu distanceKm; can catalog toa do that tu S0.' }
                $filteredDraft = $draft.Clone()
                $filteredDraft.criminalRecordRequired=$true
                $filteredDraft.tutorGenderRequired='FEMALE'
                $n = Invoke-Api PH-A PATCH "/needs/$($n.Data.id)" $filteredDraft @{'If-Match'=$n.ETag}
                $n = Invoke-Api PH-A POST "/needs/$($n.Data.id)/confirm" @{confirmed=$true} @{'If-Match'=$n.ETag}
                $filtered = Invoke-Api PH-A POST "/needs/$($n.Data.id)/matching-runs" @{mode='B';needVersionId=$n.Data.versionId;fallbackExplicitlyChosen=$true} @{'If-Match'=$n.ETag} @(202)
                Assert-Smoke ($filtered.Data.status -eq 'COMPLETED') 'Luot loc ly lich/gioi tinh khong COMPLETED.'
                Assert-Smoke (@($filtered.Data.candidates | Where-Object {$_.tutor.tutorId -eq (Get-SeedId 'GS-5')}).Count -eq 1) 'Loc ly lich/gioi tinh lam mat GS-5 hop le.'
                Assert-Smoke (@($filtered.Data.candidates | Where-Object {$_.tutor.tutorId -eq (Get-SeedId 'GS-7')}).Count -eq 0) 'GS-7 chua xac minh ly lich van qua bo loc.'
                $n = Invoke-Api PH-A PATCH "/needs/$($n.Data.id)" $draft @{'If-Match'=$n.ETag}
                $n = Invoke-Api PH-A POST "/needs/$($n.Data.id)/confirm" @{confirmed=$true} @{'If-Match'=$n.ETag}
                $body.needVersionId=$n.Data.versionId
                $m = Invoke-Api PH-A POST "/needs/$($n.Data.id)/matching-runs" $body @{'If-Match'=$n.ETag} @(202)
                Assert-Smoke ($m.Data.status -eq 'COMPLETED') 'Luot B truoc E1 khong COMPLETED.'
                $hidden = Get-SeedId 'GS-5'
                $null = Invoke-Api PH-A POST "/needs/$($n.Data.id)/hidden-tutors" @{tutorId=$hidden} -Expected @(204)
                $again = Invoke-Api PH-A POST "/needs/$($n.Data.id)/matching-runs" $body @{'If-Match'=$n.ETag} @(202)
                Assert-Smoke (@($again.Data.candidates | Where-Object {$_.tutor.tutorId -eq $hidden}).Count -eq 0) 'E2 goi y lai gia su da an E1.'
                $next = @($again.Data.candidates | Where-Object {$_.tutor.tutorId -eq (Get-SeedId 'GS-7')})
                Assert-Smoke ($next.Count -eq 1) 'Thieu GS-7 de ket thuc nhu cau smoke qua API.'
                $c = $next[0]
                $offer = Invoke-Api PH-A POST "/needs/$($n.Data.id)/offers" @{needVersionId=$n.Data.versionId;matchingRunId=$again.Data.id;tutorId=$c.tutor.tutorId;profileVersionId=$c.tutor.profileVersionId;tutorCalendarVersionId=$c.tutorCalendarVersionId;studentCalendarVersionId=$again.Data.studentCalendarVersionId;schedule=$c.commonSchedule;acceptUnchangedTerms=$true} @{'If-Match'=$n.ETag} @(201)
                $accepted = Invoke-Api GS-7 POST "/offers/$($offer.Data.id)/accept" @{acceptUnchangedTerms=$true} @{'If-Match'=$offer.ETag} @(201)
                $class = Read-Class $accepted.Data.id PH-A
                $null = Invoke-Api PH-A POST "/classes/$($accepted.Data.id)/end" @{reason="$tag close matching smoke"} @{'If-Match'=$class.ETag}
            }
            if ($mode -eq 'ONLINE') {
                foreach ($c in $candidates) { Assert-Smoke ($null -eq $c.distanceKm) 'ONLINE khong duoc tra distanceKm.' }
            }
        }
    }
    Run-Step D03 'Nguon seed READY, doan nguon, cach ly lop' {
        $materials = Invoke-Api GS-1 GET "/classes/$l1/materials?limit=20"
        $ready = @($materials.Data.items | Where-Object {$_.state -eq 'READY' -and $_.id -eq (Get-SeedId 'L1-material-gs1:2')})
        Assert-Smoke ($ready.Count -eq 1) 'Khong co nguon seed READY.'
        $state.source = $ready[0].id
        $source = Invoke-Api GS-1 GET "/material-versions/$($state.source)"
        $state.epoch = $source.Data.accessEpoch
        $segments = Invoke-Api GS-1 GET "/material-versions/$($state.source)/segments?limit=20"
        Assert-Smoke (@($segments.Data.items).Count -gt 0) 'Nguon khong co doan.'
        $state.segment = $segments.Data.items[0]
        $null = Invoke-Api GS-2 GET "/material-versions/$($state.source)" -Expected @(403,404)
        $null = Invoke-Api PH-A GET "/material-versions/$($state.source)/segments?limit=20" -Expected @(403,404)
    }
    Run-Step D03 'Cap va thu hoi quyen tam DOWNLOAD_ORIGINAL' {
        Require-State source
        $g = Invoke-Api GS-1 GET "/material-versions/$($state.source)/grants?limit=50"
        $created = Invoke-Api GS-1 POST "/material-versions/$($state.source)/grants" @{audience='CLASS_MEMBERS';capability='DOWNLOAD_ORIGINAL';basis="$tag temporary smoke grant"} @{'If-Match'=$g.ETag} @(201)
        try { $null = Invoke-Api PH-A GET "/material-versions/$($state.source)/original?disposition=attachment" }
        finally {
            $current = Invoke-Api GS-1 GET "/material-versions/$($state.source)/grants?limit=50"
            $null = Invoke-Api GS-1 DELETE "/material-versions/$($state.source)/grants/$($created.Data.id)" @{reason="$tag revoke temporary grant"} @{'If-Match'=$current.ETag}
        }
        $null = Invoke-Api PH-A GET "/material-versions/$($state.source)/original?disposition=attachment" -Expected @(403,404)
    }
    $aiSkip = Get-AiSkipReason $env:OPENROUTER_API_KEY $env:TB_AI_USD_VND_RATE
    $aiRan = -not [bool]$aiSkip
    if ($aiSkip) { Write-Host "D04 BỎ QUA AI: $aiSkip" }
    else {
        Run-Step D04 'AI that: nhap rieng, trich dan va chi phi VND' {
            Require-State source
            $model = if ($env:OPENROUTER_MODEL) { $env:OPENROUTER_MODEL } else { 'anthropic/claude-sonnet-5.5' }
            Invoke-AiSmoke $l1 $state.source $model -MoneyCapVnd $AiMoneyCapVnd
        }
    }
    Run-Step D04 'Trang thai AI va duong soan thu cong, duyet, cong bo' {
        Require-State source
        $availability = Invoke-Api GS-1 GET "/classes/$l1/ai-availability"
        Assert-Smoke (-not $availability.Data.enabled) 'AI dang bat: can kiem cau hinh nha cung cap truoc khi chay AI that.'
        $state.epoch = (Invoke-Api GS-1 GET "/material-versions/$($state.source)").Data.accessEpoch
        $class = Read-Class $l1
        $sessions = Invoke-Api GS-1 GET "/classes/$l1/sessions?limit=50"
        $session = @($sessions.Data.items | Where-Object {[DateTimeOffset]$_.during.start -gt [DateTimeOffset]::UtcNow -and $_.state -ne 'CANCELLED'})[0]
        Assert-Smoke ([bool]$session.id) 'Khong con buoi tuong lai trong L1.'
        $context = Invoke-Api GS-1 POST "/classes/$l1/preparation-contexts" @{sessionId=$session.id;goalVersionId=$class.Data.effectiveGoalVersionId;topic="$tag Algebra";sources=@(@{materialVersionId=$state.source;accessEpoch=$state.epoch});eligibleLogVersionIds=@();configVersion=$availability.Data.policyVersion} -Expected @(201)
        $draft = @{contextId=$context.Data.id;title="$tag Algebra";goal="$tag Practice algebra";activities=@(@{ordinal=1;kind='PRACTICE';content="$tag Solve x + 1 = 2";minutes=90});homework='';privateDraftAnswer='[DEMO] x = 1';citations=@(@{materialVersionId=$state.source;segmentId=$state.segment.id;materialTitle='[DEMO] Authored seed';locator=$state.segment.locator;excerpt=$state.segment.text;activityOrdinal=1})}
        $p = Invoke-Api GS-1 POST "/classes/$l1/sessions/$($session.id)/plan-versions" $draft @{'If-None-Match'='*'} @(201)
        $null = Invoke-Api PH-A GET "/plan-versions/$($p.Data.id)" -Expected @(403,404)
        $p = Invoke-Api GS-1 POST "/plan-versions/$($p.Data.id)/approve" @{checkedMath=$true;checkedSources=$true;checkedDuration=$true;resolvedWarnings=$true} @{'If-Match'=$p.ETag}
        $null = Invoke-Api GS-1 POST "/classes/$l1/sessions/$($session.id)/publication" @{planVersionId=$p.Data.id} @{'If-Match'=('"{0}"' -f $p.Data.planRevision)}
        $pub = Invoke-Api PH-A GET "/classes/$l1/sessions/$($session.id)/publication"
        Assert-Smoke ($null -eq $pub.Data.PSObject.Properties['privateDraftAnswer']) 'Cong bo lo dap an rieng.'
        $null = Invoke-Api PH-B GET "/classes/$l1/sessions/$($session.id)/publication" -Expected @(404)
    }
    Run-Step D05 'Doi muc tieu, doi lich, huy va hoc bu tren lop moi' {
        Require-State newClass
        $id = $state.newClass; $class = Read-Class $id
        $goal = Invoke-Api GS-1 POST "/classes/$id/goal-versions" @{goal="$tag Practice linear equations in grade eight"} @{'If-Match'=$class.ETag} @(201)
        $null = Invoke-Api PH-A POST "/classes/$id/goal-versions/$($goal.Data.id)/decision" @{decision='APPROVE'} @{'If-Match'=$goal.ETag}
        $ss = Invoke-Api GS-1 GET "/classes/$id/sessions?limit=50"; $s = $ss.Data.items[0]
        $at = ([DateTimeOffset]$s.during.start).AddDays(2)
        # Explicitly make both proposed slots available; acceptance rechecks the real calendars.
        $cal = Invoke-Api PH-A GET "/students/$($state.student)/calendar"
        $windows = @($cal.Data.windows)
        foreach ($slot in @($at,$at.AddDays(1))) {
            $windows += @{start=$slot.ToString('o');end=$slot.AddMinutes(90).ToString('o');kind='AVAILABLE'}
        }
        $null = Invoke-Api PH-A PUT "/students/$($state.student)/calendar" @{timezone=$cal.Data.timezone;windows=$windows} @{'If-Match'=$cal.ETag}
        $r = Invoke-Api GS-1 POST "/classes/$id/schedule-change-requests" @{kind='RESCHEDULE';originalSessionId=$s.id;originalSessionRevision=$s.revision;proposedDuring=@{start=$at.ToString('o');end=$at.AddMinutes(90).ToString('o')};reason="$tag reschedule"} @{'If-Match'=('"'+$s.revision+'"')} @(201)
        $null = Invoke-Api PH-A POST "/schedule-change-requests/$($r.Data.id)/accept" @{acceptUnchanged=$true} @{'If-Match'=$r.ETag}
        $ss = Invoke-Api GS-1 GET "/classes/$id/sessions?limit=50"; $s = @($ss.Data.items | Where-Object {$_.id -eq $s.id})[0]
        $cancel = Invoke-Api GS-1 POST "/sessions/$($s.id)/cancel" @{reason="$tag cancel"} @{'If-Match'=('"'+$s.revision+'"')}
        $at = $at.AddDays(1)
        $r = Invoke-Api GS-1 POST "/classes/$id/schedule-change-requests" @{kind='MAKEUP';originalSessionId=$s.id;originalSessionRevision=$cancel.Data.revision;proposedDuring=@{start=$at.ToString('o');end=$at.AddMinutes(90).ToString('o')};reason="$tag makeup"} @{'If-Match'=('"'+$cancel.Data.revision+'"')} @(201)
        $null = Invoke-Api PH-A POST "/schedule-change-requests/$($r.Data.id)/accept" @{acceptUnchanged=$true} @{'If-Match'=$r.ETag}
        $ss = Invoke-Api PH-A GET "/classes/$id/sessions?limit=50"
        Assert-Smoke (@($ss.Data.items | Where-Object {$_.makeupForId -eq $s.id}).Count -eq 1) 'Khong co dung mot buoi hoc bu.'
    }
    Run-Step D05 'Ket thuc lop vua tao' {
        Require-State newClass
        $class = Read-Class $state.newClass
        $null = Invoke-Api PH-A POST "/classes/$($state.newClass)/end" @{reason="$tag end smoke class"} @{'If-Match'=$class.ETag}
        Assert-Smoke ((Read-Class $state.newClass).Data.state -eq 'ENDED') 'Lop chua ENDED.'
    }
    Run-Step D06 'Nhat ky moi -> cong bo -> PH xac nhan, luu lich su' {
        $sid = Get-SeedId 'L1-session-6'
        $ss = Invoke-Api GS-1 GET "/classes/$l1/sessions?limit=50"
        $s = @($ss.Data.items | Where-Object {$_.id -eq $sid})[0]
        Assert-Smoke ([bool]$s.id) 'Thieu buoi 6 seed.'
        # Read the head first, so a repeat run creates a new immutable version.
        $head = Invoke-Api GS-1 GET "/sessions/$sid/lesson-log" -Expected @(200,404)
        $pre = if ($head.Status -eq 404) { @{'If-None-Match'='*'} } else { @{'If-Match'=$head.ETag} }
        $log = Invoke-Api GS-1 POST "/sessions/$sid/lesson-log-versions" @{reportedAttendance='PRESENT';actualDuring=$s.during;taughtContent="$tag Algebra practice";professionalFeedback="$tag Authored tutor observation";nextPlan="$tag Continue practice"} $pre @(201)
        $pub = Invoke-Api GS-1 POST "/sessions/$sid/lesson-log/publication" @{logVersionId=$log.Data.id;professionalReviewConfirmed=$true} @{'If-Match'=('"'+$log.Data.headRevision+'"')}
        $decision = Invoke-Api PH-A POST "/sessions/$sid/attendance-decisions" @{logVersionId=$log.Data.id;decision='AGREE';note="$tag synthetic attendance"} @{'If-Match'=$pub.ETag}
        Assert-Smoke ($decision.Data.resultState -eq 'COMPLETED') 'PRESENT + AGREE chua COMPLETED.'
        $null = Invoke-Api PH-B GET "/sessions/$sid/lesson-log" -Expected @(403,404)
        $h = Invoke-Api PH-A GET "/sessions/$sid/attendance-decisions?limit=20"
        Assert-Smoke (@($h.Data.items).Count -gt 0) 'Lich su xac nhan rong.'
    }
    Run-Step D08 'Tien trinh buoi hoc va cach ly gia dinh' {
        $to = [DateTimeOffset]::UtcNow.AddDays(1).ToString('o'); $from = [DateTimeOffset]::UtcNow.AddDays(-28).ToString('o')
        $q = "from=$([uri]::EscapeDataString($from))&to=$([uri]::EscapeDataString($to))"
        $p = Invoke-Api PH-A GET "/students/$a1/classes/$l1/progress?$q"
        Assert-Smoke ([bool]$p.Data.asOf) 'Tien trinh thieu asOf.'
        $null = Invoke-Api PH-B GET "/students/$a1/classes/$l1/progress?$q" -Expected @(403,404)
    }
    Run-Step D08 'So do xac nhan buoi hoc theo quyen AUDIT' {
        $null = Invoke-Api QT-KT GET '/admin/evaluation-metrics?metric=SESSION_CONFIRMATION'
    }
    Run-Step D09 'Tao vu viec -> phan cong -> xu ly -> kiem toan' {
        $c = Invoke-Api PH-A POST '/support/cases' @{category='MATERIAL';relatedClassId=$l1;description="$tag Synthetic material support"} -Expected @(201)
        $state.case = $c.Data.id
        $null = Invoke-Api PH-B GET "/support/cases/$($state.case)" -Expected @(404)
        $assigned = Invoke-Api QT-QL POST "/admin/cases/$($state.case)/assign" @{assigneeId=(Get-SeedId 'QT-HT')} @{'If-Match'=$c.ETag}
        $null = Invoke-Api QT-HT POST "/admin/cases/$($state.case)/transition" @{state='IN_PROGRESS';reason="$tag investigate"} @{'If-Match'=$assigned.ETag}
    }
    Run-Step D09 'Nhat ky kiem toan theo quyen AUDIT' {
        $null = Invoke-Api QT-KT GET '/admin/audit?limit=20'
    }
    Run-Step D09 'Quyen tam VIEW_ORIGINAL chi chu nguon duyet, thu hoi' {
        Require-State case; Require-State source
        $c = Invoke-Api QT-HT GET "/support/cases/$($state.case)"
        $until = [DateTimeOffset]::UtcNow.AddHours(1).ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'")
        $r = Invoke-Api QT-HT POST "/admin/cases/$($state.case)/grant-requests" @{materialVersionId=(Get-SeedId 'L1-material-gs1-pdf:2');purpose="$tag temporary inspection";requestedUntil=$until;capability='VIEW_ORIGINAL'} @{'If-Match'=$c.ETag} @(201)
        $g = Invoke-Api GS-1 POST "/support/grant-requests/$($r.Data.id)/approve" @{expiresAt=$until;capability='VIEW_ORIGINAL'} @{'If-Match'=$r.ETag} @(200,201)
        try { $null = Invoke-Api QT-HT GET "/support/grants/$($g.Data.id)/original" }
        finally { $null = Invoke-Api GS-1 DELETE "/support/grants/$($g.Data.id)" @{reason="$tag revoke"} @{'If-Match'=$g.ETag} }
        $null = Invoke-Api QT-HT GET "/support/grants/$($g.Data.id)/original" -Expected @(403,404)
    }
    Run-Step D10 'Tu choi STUDENT; xoa phien ban tai lieu rieng cua smoke va theo doi PRIVACY' {
        # FK-17: legacy STUDENT requests remain readable, but new ones must be rejected.
        $reauth = Invoke-Api PH-A POST '/auth/reauth' @{password=$env:TB_DEMO_PASSWORD;purpose='PRIVACY'}
        $rejected = Invoke-Api PH-A POST '/privacy/requests' @{scope='STUDENT';subjectId=$a1;reauthToken=$reauth.Data.reauthToken} -Expected @(422)
        Assert-Smoke ($rejected.Data.code -eq 'VALIDATION_FAILED') 'STUDENT thieu ma loi VALIDATION_FAILED.'
        Assert-Smoke ($rejected.Data.detail -eq 'Để xóa hồ sơ con, vui lòng gửi yêu cầu hỗ trợ.') 'STUDENT thieu huong dan ho tro.'
        # Never delete a seeded account/student/material or a source used by another demo.
        $bytes = New-SmokePdf
        $sha = [Security.Cryptography.SHA256]::Create()
        try { $digest = -join ($sha.ComputeHash($bytes) | ForEach-Object { $_.ToString('x2') }) }
        finally { $sha.Dispose() }
        $ticket = Invoke-Api GS-1 POST "/classes/$l1/material-uploads" @{filename='smoke-erasure.pdf';mediaType='application/pdf';sizeBytes=$bytes.Length;sha256=$digest;title="$tag D10 erasure";permissionBasis="$tag authored synthetic document"} -Expected @(201)
        $version = $ticket.Data.materialVersionId
        Assert-Smoke ([bool]$version) 'Upload ticket thieu materialVersionId.'
        $uploaded = Invoke-Api GS-1 PUT "/material-versions/$version/content" -Headers @{'x-content-sha256'=$digest} -Bytes $bytes
        $null = Invoke-Api GS-1 POST "/material-versions/$version/complete-upload" @{sha256=$digest} @{'If-Match'=$uploaded.ETag} @(202)
        $reauth = Invoke-Api GS-1 POST '/auth/reauth' @{password=$env:TB_DEMO_PASSWORD;purpose='PRIVACY'}
        $r = Invoke-Api GS-1 POST '/privacy/requests' @{scope='MATERIAL_VERSION';subjectId=$version;reauthToken=$reauth.Data.reauthToken} -Expected @(202)
        $null = Invoke-Api GS-1 GET "/privacy/requests/$($r.Data.id)"
        $null = Invoke-Api PH-B GET "/privacy/requests/$($r.Data.id)" -Expected @(403,404)
        $report = Invoke-Api QT-RT GET "/privacy/requests/$($r.Data.id)"
        Assert-Smoke ($r.Data.scope -eq 'MATERIAL_VERSION' -and $r.Data.subjectId -eq $version) 'Sai pham vi hoac doi tuong xoa.'
        Assert-Smoke (@($report.Data.stores).Count -eq 6) 'Yeu cau xoa thieu trang thai sau kho.'
        $null = Invoke-Api GS-1 GET "/material-versions/$version/original?disposition=attachment" -Expected @(403,404,409)
    }
    Run-Step D12 'Hop thong bao, danh dau da doc va chan gia dinh khac' {
        $n = Invoke-Api PH-A GET '/me/notifications?limit=50'
        Assert-Smoke (@($n.Data.items).Count -gt 0) 'Hop thong bao rong sau cac thao tac demo; kiem worker/outbox.'
        $id = $n.Data.items[0].id
        $null = Invoke-Api PH-B POST "/notifications/$id/read" -Expected @(403,404)
        $null = Invoke-Api PH-A POST "/notifications/$id/read" -Expected @(200,204)
        $again = Invoke-Api PH-A GET '/me/notifications?limit=50'
        $read = @($again.Data.items | Where-Object {$_.id -eq $id})
        Assert-Smoke ($read.Count -eq 1 -and $read[0].read -eq $true) 'Thong bao chua duoc danh dau da doc.'
    }
    foreach ($flow in @('D01','D02','D03','D04','D05','D06','D08','D09','D10','D12')) {
        $steps = @($results | Where-Object {$_.Flow -eq $flow})
        $failed = @($steps | Where-Object {-not $_.Passed}).Count
        $label = if ($failed) { 'HỎNG' } else { 'ĐẠT' }
        if ($flow -eq 'D04' -and -not $failed -and -not $aiRan) { $label = 'ĐẠT phần thủ công; BỎ QUA AI' }
        Write-Host "$flow $label — $($steps.Count - $failed)/$($steps.Count) buoc kiem dat."
    }
    $failedCount = @($results | Where-Object {-not $_.Passed}).Count
    Write-Host "Smoke: $($results.Count - $failedCount)/$($results.Count) buoc dat; $failedCount buoc hong. Khong thay the nghiem thu UI/AT."
} finally {
    foreach ($role in @($tokens.Keys)) {
        try { $null = Invoke-Api $role POST '/auth/logout' -Expected @(200,204) } catch { Write-Host "AUTH: khong dang xuat duoc $role." }
    }
    $tokens.Clear(); $client.Dispose(); $handler.Dispose()
}
if ($failedCount) { exit 1 }
exit 0
