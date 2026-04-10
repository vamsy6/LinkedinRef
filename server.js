const express = require('express');
const cors = require('cors');
const { spawn } = require('child_process');
const path = require('path');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

let activeProcess = null;

app.get('/api/run', (req, res) => {
  const { pages, message, keywords, connection, location, company } = req.query;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (type, text) => res.write(`data: ${JSON.stringify({ type, text })}\n\n`);

  if (activeProcess) { activeProcess.kill(); activeProcess = null; }

  const scriptPath = path.join(__dirname, 'linkedin.js');
  const child = spawn('node', [
    scriptPath,
    pages    || '1',
    message  || '',
    keywords || '',
    connection || '',
    location   || '',
    company    || '',
  ], {
    env: { ...process.env },
    cwd: __dirname,
  });

  activeProcess = child;

  child.stdout.on('data', (data) => {
    const lines = data.toString().split('\n').filter(l => l.trim());
    lines.forEach(line => {
      const type = line.startsWith('SUCCESS') ? 'success'
        : line.startsWith('ERROR')   ? 'error'
        : line.startsWith('WARN')    ? 'warn'
        : line.startsWith('SKIP')    ? 'skip'
        : line.startsWith('PAGE')    ? 'page'
        : line.startsWith('CONNECT') ? 'connect'
        : line.startsWith('DONE')    ? 'done'
        : 'info';
      send(type, line);
    });
  });

  child.stderr.on('data', (data) => send('error', data.toString().split('\n')[0]));

  child.on('close', (code) => {
    send('done', `Process exited (code ${code})`);
    activeProcess = null;
    res.end();
  });

  req.on('close', () => {
    if (activeProcess) { activeProcess.kill(); activeProcess = null; }
  });
});

app.post('/api/stop', (req, res) => {
  if (activeProcess) { activeProcess.kill(); activeProcess = null; res.json({ stopped: true }); }
  else res.json({ stopped: false });
});

app.listen(3001, () => console.log('Server running on http://localhost:3001'));