const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.env.PORT || '3000', 10);
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

function getConfigStatus() {
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.startsWith('your_'));
  const hasSarvam = Boolean(process.env.SARVAM_API_KEY && !process.env.SARVAM_API_KEY.startsWith('your_'));
  const hasWhatsApp = Boolean(process.env.WHATSAPP_API_TOKEN && !process.env.WHATSAPP_API_TOKEN.startsWith('your_'));

  return {
    ok: true,
    app: 'UstadVoice',
    engine: hasSarvam || hasOpenAI ? 'cloud-hybrid' : 'built-in-hinglish-local',
    keys: {
      openai: hasOpenAI,
      sarvam: hasSarvam,
      whatsapp: hasWhatsApp
    },
    message:
      hasSarvam || hasOpenAI
        ? 'Cloud speech/LLM enhancement key detected.'
        : 'API key not set — running on built-in zero-key Hinglish voice & workshop NLP engine.'
  };
}

function serveStatic(reqPath, res) {
  const cleanPath = reqPath === '/' ? '/index.html' : reqPath.split('?')[0];
  const safePath = path.normalize(cleanPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, safePath);

  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.readFile(fullPath, (err, data) => {
    if (err) {
      if (err.code === 'ENOENT') {
        fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (indexErr, indexData) => {
          if (indexErr) {
            res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Internal Server Error');
            return;
          }
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(indexData);
        });
        return;
      }
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal Server Error');
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream'
    });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const reqUrl = req.url || '/';

  if (reqUrl === '/api/health') {
    return sendJson(res, 200, { status: 'healthy', service: 'ustadvoice', timestamp: new Date().toISOString() });
  }

  if (reqUrl === '/api/status') {
    return sendJson(res, 200, getConfigStatus());
  }

  if (reqUrl === '/api/cloud-enhance' && req.method === 'POST') {
    const status = getConfigStatus();
    if (!status.keys.openai && !status.keys.sarvam) {
      return sendJson(res, 200, {
        configured: false,
        notice: 'Cloud AI key not set (OPENAI_API_KEY / SARVAM_API_KEY). Continuing with built-in local Hinglish parser.'
      });
    }
    return sendJson(res, 200, {
      configured: true,
      notice: 'Cloud AI key is configured and ready.'
    });
  }

  serveStatic(reqUrl, res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`UstadVoice prototype running at http://localhost:${PORT}`);
});
