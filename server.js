const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const http = require('http');
const https = require('https');
const { buildApk } = require('./builder/apkEngine');

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  fs.appendFileSync(path.join(__dirname, 'server_error.log'), `[${new Date().toISOString()}] Uncaught Exception: ${err.stack || err}\n`);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  fs.appendFileSync(path.join(__dirname, 'server_error.log'), `[${new Date().toISOString()}] Unhandled Rejection: ${reason}\n`);
});
process.on('exit', (code) => {
  console.log(`Process exit with code: ${code}`);
  fs.appendFileSync(path.join(__dirname, 'server_error.log'), `[${new Date().toISOString()}] Process exited with code ${code}\n`);
});

const app = express();
const PORT = process.env.PORT || 3050;

// In-memory build jobs cache
const buildJobs = new Map();

// Multer memory storage for icon uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB max
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Progress SSE clients
const sseClients = new Map();

// SSE endpoint for live build streaming
app.get('/api/build-events/:id', (req, res) => {
  const buildId = req.params.id;
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive'
  });

  if (!sseClients.has(buildId)) {
    sseClients.set(buildId, []);
  }
  sseClients.get(buildId).push(res);

  // Send current cached logs if any
  const job = buildJobs.get(buildId);
  if (job && job.logs) {
    for (const log of job.logs) {
      res.write(`data: ${JSON.stringify(log)}\n\n`);
    }
  }

  req.on('close', () => {
    const list = sseClients.get(buildId) || [];
    sseClients.set(buildId, list.filter(client => client !== res));
  });
});

function broadcastProgress(buildId, data) {
  const job = buildJobs.get(buildId);
  if (job) {
    if (!job.logs) job.logs = [];
    job.logs.push(data);
    job.latest = data;
  }
  const clients = sseClients.get(buildId) || [];
  for (const client of clients) {
    try {
      client.write(`data: ${JSON.stringify(data)}\n\n`);
    } catch (e) {
      // client disconnected
    }
  }
}

// Fetch image buffer from remote URL (following redirects)
function fetchBufferFromUrl(targetUrl) {
  return new Promise((resolve, reject) => {
    function makeRequest(reqUrl, redirectCount = 0) {
      if (redirectCount > 5) return reject(new Error('Too many redirects'));
      try {
        const parsed = new URL(reqUrl);
        const client = parsed.protocol === 'https:' ? https : http;
        const request = client.get(reqUrl, {
          timeout: 10000,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36'
          }
        }, (res) => {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            let nextUrl = res.headers.location;
            if (!nextUrl.startsWith('http')) {
              nextUrl = new URL(nextUrl, reqUrl).href;
            }
            return makeRequest(nextUrl, redirectCount + 1);
          }
          if (res.statusCode !== 200) {
            return reject(new Error(`HTTP ${res.statusCode}`));
          }
          const chunks = [];
          res.on('data', chunk => chunks.push(chunk));
          res.on('end', () => resolve(Buffer.concat(chunks)));
        });
        request.on('error', reject);
        request.setTimeout(10000, () => {
          request.destroy();
          reject(new Error('Timeout fetching icon URL'));
        });
      } catch (err) {
        reject(err);
      }
    }
    makeRequest(targetUrl);
  });
}

// Inspect URL metadata (Title, Favicon, Reachability)
app.post('/api/inspect-url', async (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: 'URL is required' });

  let targetUrl = url.trim();
  if (!/^https?:\/\//i.test(targetUrl)) {
    targetUrl = 'https://' + targetUrl;
  }

  try {
    const parsed = new URL(targetUrl);
    const client = parsed.protocol === 'https:' ? https : http;

    const request = client.get(targetUrl, {
      timeout: 7000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36'
      }
    }, (response) => {
      let data = '';
      response.on('data', chunk => {
        if (data.length < 50000) data += chunk; // only read first 50KB for title & icon
      });
      response.on('end', () => {
        const titleMatch = data.match(/<title[^>]*>([^<]+)<\/title>/i);
        const title = titleMatch ? titleMatch[1].trim() : parsed.hostname;
        
        // Find icon with high-res priority
        let iconUrl = null;
        let iconSource = null;

        // 1. Apple Touch Icon (high-res standard for mobile devices, often 180x180 to 512x512)
        const appleTouchMatch = data.match(/<link[^>]+rel=["']apple-touch-icon(?:-precomposed)?["'][^>]+href=["']([^"']+)["']/i) ||
                                data.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']apple-touch-icon(?:-precomposed)?["']/i);
        if (appleTouchMatch) {
          iconUrl = appleTouchMatch[1];
          iconSource = 'Apple Touch HD';
        }

        // 2. High-res web app icons (512x512, 192x192)
        if (!iconUrl) {
          const largeIconMatch = data.match(/<link[^>]+sizes=["'](?:512x512|192x192|any)["'][^>]+href=["']([^"']+)["']/i) ||
                                 data.match(/<link[^>]+href=["']([^"']+)["'][^>]+sizes=["'](?:512x512|192x192|any)["']/i);
          if (largeIconMatch) {
            iconUrl = largeIconMatch[1];
            iconSource = 'Web HD Icon';
          }
        }

        // 3. Standard favicon or shortcut icon
        if (!iconUrl) {
          const stdIconMatch = data.match(/<link[^>]+rel=["'](?:shortcut )?icon["'][^>]+href=["']([^"']+)["']/i) ||
                               data.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["'](?:shortcut )?icon["']/i);
          if (stdIconMatch) {
            iconUrl = stdIconMatch[1];
            iconSource = 'Favicon';
          }
        }

        if (iconUrl) {
          if (!iconUrl.startsWith('http')) {
            iconUrl = new URL(iconUrl, targetUrl).href;
          }
        } else {
          iconUrl = `${parsed.protocol}//${parsed.host}/favicon.ico`;
          iconSource = 'Default Favicon';
        }

        res.json({
          success: true,
          formattedUrl: targetUrl,
          title,
          suggestedName: title.split(/[-|•–]/)[0].trim() || parsed.hostname,
          suggestedPackage: 'com.' + parsed.hostname.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() + '.app',
          iconUrl,
          iconSource
        });
      });
    });

    request.on('error', (err) => {
      res.json({
        success: false,
        formattedUrl: targetUrl,
        error: err.message,
        suggestedName: parsed.hostname,
        suggestedPackage: 'com.' + parsed.hostname.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() + '.app'
      });
    });

    request.setTimeout(7000, () => {
      request.destroy();
      res.json({
        success: false,
        formattedUrl: targetUrl,
        error: 'Connection timeout',
        suggestedName: parsed.hostname,
        suggestedPackage: 'com.' + parsed.hostname.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() + '.app'
      });
    });

  } catch (e) {
    res.status(400).json({ error: 'Invalid URL format' });
  }
});

// Simulator Preview Proxy (Strips X-Frame-Options and CSP frame-ancestors)
app.get('/api/simulator-proxy', (req, res) => {
  let targetUrl = req.query.url;
  if (!targetUrl) return res.status(400).send('URL is required');

  if (!/^https?:\/\//i.test(targetUrl)) {
    targetUrl = 'https://' + targetUrl;
  }

  try {
    const parsed = new URL(targetUrl);
    const client = parsed.protocol === 'https:' ? https : http;

    const request = client.get(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      },
      timeout: 10000
    }, (upstreamRes) => {
      // Follow HTTP redirects
      if (upstreamRes.statusCode >= 300 && upstreamRes.statusCode < 400 && upstreamRes.headers.location) {
        let redirectUrl = upstreamRes.headers.location;
        if (!redirectUrl.startsWith('http')) {
          redirectUrl = new URL(redirectUrl, targetUrl).href;
        }
        return res.redirect(`/api/simulator-proxy?url=${encodeURIComponent(redirectUrl)}`);
      }

      const bodyChunks = [];
      upstreamRes.on('data', chunk => bodyChunks.push(chunk));
      upstreamRes.on('end', () => {
        if (res.headersSent) return;
        const contentType = upstreamRes.headers['content-type'] || 'text/html';
        res.setHeader('Content-Type', contentType);
        res.setHeader('X-Frame-Options', 'ALLOWALL');
        res.removeHeader('Content-Security-Policy');

        const buffer = Buffer.concat(bodyChunks);

        if (contentType.includes('text/html')) {
          let html = buffer.toString('utf8');
          const baseTag = `<base href="${targetUrl}">\n<script>
            try { window.top = window.self; } catch(e) {}
          </script>`;

          if (/<head[^>]*>/i.test(html)) {
            html = html.replace(/<head[^>]*>/i, `$&${baseTag}`);
          } else {
            html = baseTag + html;
          }
          return res.send(html);
        } else {
          return res.send(buffer);
        }
      });
    });

    request.on('error', (err) => {
      if (res.headersSent) return;
      res.status(502).send(`<!DOCTYPE html><html><body style="font-family:sans-serif;padding:30px;text-align:center;color:#64748B;background:#F8FAFC;"><h3>Live Preview Notice</h3><p>Could not connect to preview (${err.message}). The APK will still load this URL natively.</p></body></html>`);
    });

    request.setTimeout(10000, () => {
      request.destroy();
      if (res.headersSent) return;
      res.status(504).send('<!DOCTYPE html><html><body style="font-family:sans-serif;padding:30px;text-align:center;color:#64748B;"><h3>Preview Timed Out</h3><p>Server took too long to respond.</p></body></html>');
    });

  } catch (err) {
    res.status(400).send('Invalid URL format');
  }
});

// Build APK endpoint
app.post('/api/build', upload.single('appLogo'), async (req, res) => {
  try {
    const body = req.body;
    let url = (body.url || '').trim();
    if (!url) {
      return res.status(400).json({ error: 'Website URL is required' });
    }
    if (!/^https?:\/\//i.test(url)) {
      url = 'https://' + url;
    }

    const appName = body.appName || 'My Native App';
    const packageName = body.packageName || 'com.example.app';
    const versionName = body.versionName || '1.0.0';
    const versionCode = body.versionCode || '1';
    const splashDuration = body.splashDuration || '2000';
    const splashAnimation = body.splashAnimation || 'zoom';
    const splashBgStart = body.splashBgStart || '#0F172A';
    const splashBgEnd = body.splashBgEnd || '#1E293B';
    const splashSubtitle = body.splashSubtitle || '';
    const statusBarColor = body.statusBarColor || '#1D4ED8';
    const primaryColor = body.primaryColor || '#2563EB';
    const enablePullToRefresh = body.enablePullToRefresh !== 'false';
    const enableDoubleBackExit = body.enableDoubleBackExit !== 'false';
    const exitToastMessage = body.exitToastMessage || 'Press back again to exit';
    const offlineTitle = body.offlineTitle || 'No Internet Connection';
    const offlineDesc = body.offlineDesc || 'Please check your connection and tap retry.';
    const offlineRetry = body.offlineRetry || 'Tap to Retry';

    // Resolve App Icon Buffer (File upload > Base64 Data URL > Remote URL > Default)
    let iconBuffer = null;
    let iconSourceName = 'default engine icon';

    if (req.file && req.file.buffer && req.file.buffer.length > 0) {
      iconBuffer = req.file.buffer;
      iconSourceName = 'Uploaded custom file (' + (req.file.originalname || 'custom') + ')';
    } else if (body.iconDataUrl && body.iconDataUrl.startsWith('data:image')) {
      try {
        const base64Data = body.iconDataUrl.replace(/^data:image\/[^;]+;base64,/, '');
        iconBuffer = Buffer.from(base64Data, 'base64');
        iconSourceName = 'Client data URL';
      } catch (err) {
        console.warn('Could not parse iconDataUrl:', err.message);
      }
    } else if (body.iconRemoteUrl && /^https?:\/\//i.test(body.iconRemoteUrl)) {
      try {
        iconBuffer = await fetchBufferFromUrl(body.iconRemoteUrl);
        iconSourceName = 'Remote URL (' + body.iconRemoteUrl + ')';
      } catch (err) {
        console.warn('Could not fetch iconRemoteUrl:', err.message);
      }
    }

    const tempId = 'build_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);

    const buildConfig = {
      buildId: tempId,
      url,
      appName,
      packageName,
      versionName,
      versionCode,
      splashDuration,
      splashAnimation,
      splashBgStart,
      splashBgEnd,
      splashSubtitle,
      statusBarColor,
      primaryColor,
      enablePullToRefresh,
      enableDoubleBackExit,
      exitToastMessage,
      offlineTitle,
      offlineDesc,
      offlineRetry,
      iconBuffer,
      iconSourceName
    };

    // Tracking in memory
    buildJobs.set(tempId, { status: 'starting', logs: [] });

    // Respond immediately with buildId so frontend connects SSE
    res.json({ success: true, buildId: tempId });

    // Run build asynchronously
    (async () => {
      try {
        const result = await buildApk(buildConfig, (progressEvent) => {
          broadcastProgress(tempId, progressEvent);
        });

        // Store result in memory
        buildJobs.set(tempId, {
          status: 'ready',
          result,
          logs: buildJobs.get(tempId)?.logs || []
        });

        broadcastProgress(tempId, {
          step: 100,
          status: 'ready',
          title: 'Production Build Complete!',
          result
        });

      } catch (buildErr) {
        buildJobs.set(tempId, {
          status: 'error',
          error: buildErr.message,
          logs: buildJobs.get(tempId)?.logs || []
        });
        broadcastProgress(tempId, {
          step: -1,
          status: 'error',
          title: 'Build Failed',
          error: buildErr.message
        });
      }
    })();

  } catch (err) {
    console.error('Error initiating build:', err);
    res.status(500).json({ error: err.message });
  }
});

// Download APK
app.get('/api/download/:id/apk', (req, res) => {
  const buildId = req.params.id;
  let apkPath = null;
  let apkFilename = null;

  const job = buildJobs.get(buildId);
  if (job && job.result && job.result.apkPath && fs.existsSync(job.result.apkPath)) {
    apkPath = job.result.apkPath;
    apkFilename = job.result.apkFilename;
  } else {
    const workDir = path.join(__dirname, 'outputs', buildId);
    if (fs.existsSync(workDir)) {
      const apks = fs.readdirSync(workDir).filter(f => f.endsWith('.apk') && !f.includes('unaligned') && !f.includes('aligned'));
      if (apks.length > 0) {
        apkPath = path.join(workDir, apks[0]);
        apkFilename = apks[0];
      }
    }
  }

  if (!apkPath || !fs.existsSync(apkPath)) {
    return res.status(404).send('APK file not found or build expired.');
  }

  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', `attachment; filename="${apkFilename}"`);
  res.sendFile(path.resolve(apkPath));
});

// Download Full Android Studio Project Source (.zip)
app.get('/api/download/:id/source', (req, res) => {
  const buildId = req.params.id;
  let zipPath = null;

  const job = buildJobs.get(buildId);
  if (job && job.result && job.result.projectZipPath && fs.existsSync(job.result.projectZipPath)) {
    zipPath = job.result.projectZipPath;
  } else {
    const workDir = path.join(__dirname, 'outputs', buildId);
    if (fs.existsSync(workDir)) {
      const zips = fs.readdirSync(workDir).filter(f => f.endsWith('.zip') && !f.includes('compiled_res'));
      if (zips.length > 0) {
        zipPath = path.join(workDir, zips[0]);
      }
    }
  }

  if (!zipPath || !fs.existsSync(zipPath)) {
    return res.status(404).send('Source project not found.');
  }

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${path.basename(zipPath)}"`);
  res.sendFile(path.resolve(zipPath));
});

// Open Folder in Windows Explorer
app.post('/api/open-folder/:id', (req, res) => {
  const buildId = req.params.id;
  const workDir = path.join(__dirname, 'outputs', buildId);
  if (fs.existsSync(workDir)) {
    const apks = fs.readdirSync(workDir).filter(f => f.endsWith('.apk') && !f.includes('unaligned') && !f.includes('aligned'));
    if (apks.length > 0) {
      const fullApkPath = path.join(workDir, apks[0]);
      require('child_process').exec(`explorer.exe /select,"${fullApkPath}"`);
    } else {
      require('child_process').exec(`explorer.exe "${workDir}"`);
    }
    return res.json({ success: true, folder: workDir });
  }
  res.status(404).json({ error: 'Folder not found' });
});

// Build status inquiry (memory + disk check)
app.get('/api/build-status/:id', (req, res) => {
  const buildId = req.params.id;
  let job = buildJobs.get(buildId);

  if (!job) {
    const workDir = path.join(__dirname, 'outputs', buildId);
    if (fs.existsSync(workDir)) {
      const apks = fs.readdirSync(workDir).filter(f => f.endsWith('.apk') && !f.includes('unaligned') && !f.includes('aligned'));
      if (apks.length > 0) {
        const stats = fs.statSync(path.join(workDir, apks[0]));
        job = {
          status: 'ready',
          result: {
            buildId,
            appName: apks[0].replace('_production.apk', ''),
            packageName: 'Installed App',
            fileSizeKb: (stats.size / 1024).toFixed(1),
            apkFilename: apks[0],
            apkPath: path.join(workDir, apks[0]),
            projectZipPath: path.join(workDir, apks[0].replace('_production.apk', '_AndroidStudio_Project.zip')),
            qrDataUrl: '',
            sha256: ''
          }
        };
      }
    }
  }

  if (!job) return res.status(404).json({ error: 'Build not found' });
  res.json(job);
});

// List recent builds
app.get('/api/history', (req, res) => {
  const history = [];
  const outputsDir = path.join(__dirname, 'outputs');
  if (fs.existsSync(outputsDir)) {
    const folders = fs.readdirSync(outputsDir);
    for (const folder of folders) {
      const folderPath = path.join(outputsDir, folder);
      if (fs.statSync(folderPath).isDirectory()) {
        const apks = fs.readdirSync(folderPath).filter(f => f.endsWith('.apk') && !f.includes('unaligned') && !f.includes('aligned'));
        if (apks.length > 0) {
          const stats = fs.statSync(path.join(folderPath, apks[0]));
          history.push({
            buildId: folder,
            filename: apks[0],
            fileSizeKb: (stats.size / 1024).toFixed(1),
            createdAt: stats.birthtime || stats.mtime
          });
        }
      }
    }
  }
  history.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ history: history.slice(0, 10) });
});

// --- Notification Server APIs (for Mobile App & Web Bridge) ---
const userNotifications = new Map(); // userId -> [{ id, title, message, url, createdAt }]

// Polling endpoint called by the Android App in background
app.get('/api/notifications/poll', (req, res) => {
  const { userId, lastId } = req.query;
  if (!userId) {
    return res.json({ hasNotification: false });
  }

  const list = userNotifications.get(userId) || [];
  if (list.length === 0) {
    return res.json({ hasNotification: false });
  }

  const latest = list[list.length - 1];
  if (lastId && latest.id === lastId) {
    return res.json({ hasNotification: false });
  }

  res.json({
    hasNotification: true,
    id: latest.id,
    title: latest.title,
    message: latest.message,
    url: latest.url
  });
});

// Endpoint for website or admin backend to send a notification to a specific user
app.post('/api/notifications/send', (req, res) => {
  const { userId, title, message, url } = req.body;
  if (!userId || !title) {
    return res.status(400).json({ success: false, error: 'userId and title are required' });
  }

  const notif = {
    id: 'notif_' + Date.now(),
    title,
    message: message || '',
    url: url || '',
    createdAt: new Date().toISOString()
  };

  if (!userNotifications.has(userId)) {
    userNotifications.set(userId, []);
  }
  userNotifications.get(userId).push(notif);

  console.log(`[Notification] Dispatched to user "${userId}": "${title}"`);
  res.json({ success: true, notification: notif });
});

const server = app.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`🚀 WebToNative APK Studio running on http://localhost:${PORT}`);
  console.log(`====================================================`);
});

server.on('error', (err) => {
  console.error('Server listen error:', err);
  fs.appendFileSync(path.join(__dirname, 'server_error.log'), `[${new Date().toISOString()}] Server listen error: ${err.stack || err}\n`);
});
