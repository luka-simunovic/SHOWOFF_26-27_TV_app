# Serves this folder at http://localhost:8140 (this computer only) and opens it.
# Needs nothing installed: works on any Windows 10/11 machine.
#   -Mode browser   open in the default browser
#   -Mode kiosk     open locked to fullscreen in Chrome (or Edge); Alt+F4 closes it
#   -Mode serve     only serve, open nothing
param([ValidateSet('browser', 'kiosk', 'serve')][string]$Mode = 'browser', [int]$Port = 8140)

$ErrorActionPreference = 'Stop'
$url = "http://localhost:$Port/"

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Threading;

public class ShowoffServer {
    readonly HttpListener listener = new HttpListener();
    readonly string root;
    static readonly Dictionary<string, string> Types = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
        {".html","text/html; charset=utf-8"},{".htm","text/html; charset=utf-8"},{".js","text/javascript; charset=utf-8"},
        {".mjs","text/javascript; charset=utf-8"},{".css","text/css; charset=utf-8"},{".json","application/json; charset=utf-8"},
        {".txt","text/plain; charset=utf-8"},{".wasm","application/wasm"},{".svg","image/svg+xml"},{".png","image/png"},
        {".jpg","image/jpeg"},{".jpeg","image/jpeg"},{".webp","image/webp"},{".avif","image/avif"},{".gif","image/gif"},
        {".ico","image/x-icon"},{".woff","font/woff"},{".woff2","font/woff2"},{".ttf","font/ttf"},{".otf","font/otf"},
        {".mp4","video/mp4"},{".m4v","video/mp4"},{".mov","video/mp4"},{".webm","video/webm"},{".ogv","video/ogg"},
        {".mp3","audio/mpeg"},{".wav","audio/wav"},{".ogg","audio/ogg"},{".pdf","application/pdf"},{".glb","model/gltf-binary"},
        {".gltf","model/gltf+json"}
    };

    public ShowoffServer(string folder, string prefix) {
        root = Path.GetFullPath(folder).TrimEnd('\\') + "\\";
        listener.Prefixes.Add(prefix);
    }
    public void Start() {
        listener.Start();
        var loop = new Thread(Loop); loop.IsBackground = true; loop.Start();
    }
    public void Stop() { listener.Close(); }

    void Loop() {
        while (listener.IsListening) {
            HttpListenerContext context;
            try { context = listener.GetContext(); } catch { return; }
            ThreadPool.QueueUserWorkItem(delegate {
                try { Handle(context); } catch { } // the browser closed the connection
                try { context.Response.Close(); } catch { }
            });
        }
    }

    void Handle(HttpListenerContext context) {
        var request = context.Request; var response = context.Response;
        string relative = Uri.UnescapeDataString(request.Url.AbsolutePath).TrimStart('/').Replace('/', '\\');
        string path;
        try { path = Path.GetFullPath(root + relative); } catch { response.StatusCode = 400; return; }
        if (!path.StartsWith(root, StringComparison.OrdinalIgnoreCase)) { response.StatusCode = 403; return; }
        if (Directory.Exists(path)) {
            if (!request.Url.AbsolutePath.EndsWith("/")) { response.Redirect(request.Url.AbsolutePath + "/" + request.Url.Query); return; }
            path = Path.Combine(path, "index.html");
        }
        if (!File.Exists(path)) { response.StatusCode = 404; return; }

        string type;
        response.ContentType = Types.TryGetValue(Path.GetExtension(path), out type) ? type : "application/octet-stream";
        response.Headers["Cache-Control"] = "no-cache";
        response.Headers["Accept-Ranges"] = "bytes";

        using (var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
            long first = 0, last = file.Length - 1;
            string range = request.Headers["Range"]; // videos need this to seek and loop
            if (range != null && range.StartsWith("bytes=") && range.IndexOf(',') < 0) {
                string[] part = range.Substring(6).Split('-');
                long a, b; bool hasA = long.TryParse(part[0], out a), hasB = long.TryParse(part[1], out b);
                if (hasA) { first = a; if (hasB) last = Math.Min(b, last); }
                else if (hasB) first = Math.Max(0, file.Length - b);
                if (first > last) { response.StatusCode = 416; response.Headers["Content-Range"] = "bytes */" + file.Length; return; }
                response.StatusCode = 206;
                response.Headers["Content-Range"] = "bytes " + first + "-" + last + "/" + file.Length;
            }
            long left = last - first + 1;
            response.ContentLength64 = left;
            if (request.HttpMethod == "HEAD") return;
            file.Seek(first, SeekOrigin.Begin);
            var buffer = new byte[128 * 1024];
            while (left > 0) {
                int read = file.Read(buffer, 0, (int)Math.Min(buffer.Length, left));
                if (read <= 0) break;
                response.OutputStream.Write(buffer, 0, read);
                left -= read;
            }
        }
    }
}
'@

$server = New-Object ShowoffServer $PSScriptRoot, $url
try { $server.Start(); $running = $true } catch { $running = $false }

if (-not $running) {
    # Port taken: fine if it is already us, otherwise say so.
    $ours = $false
    try { $ours = (Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 5).Content -match '<title>SHOWOFF</title>' } catch { }
    if (-not $ours) { Write-Host "Port $Port is used by another program. Close it and try again."; exit 1 }
}

try {
    if ($Mode -eq 'kiosk') {
        $browser = @(
            "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
            "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
            "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
            "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
            "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
        ) | Where-Object { Test-Path $_ } | Select-Object -First 1
        if (-not $browser) { Write-Host 'Chrome or Edge is needed for kiosk mode.'; exit 1 }
        # Its own profile: no bookmarks or sign-ins, and "Allow camera" is remembered between days.
        $browserArgs = @(
            "--user-data-dir=`"$env:LOCALAPPDATA\ShowoffKiosk`"", '--no-first-run', '--no-default-browser-check',
            '--autoplay-policy=no-user-gesture-required', '--disable-pinch', '--overscroll-history-navigation=0',
            '--disable-features=Translate', '--disable-session-crashed-bubble', '--edge-kiosk-type=fullscreen',
            '--kiosk', "$url`?kiosk"
        )
        Start-Process $browser -ArgumentList $browserArgs -Wait
    }
    else {
        if ($Mode -eq 'browser') { Start-Process $url }
        if ($running) {
            Write-Host "SHOWOFF is running at $url"
            Write-Host 'Keep this window open. Closing it stops the app.'
            while ($true) { Start-Sleep -Seconds 1 }
        }
    }
}
finally { if ($running) { $server.Stop() } }
