
const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const SCHEDULE_FILE = path.join(__dirname, 'schedule.json');
const PORT = process.env.PORT || 4000;

const app = express();
app.use(express.json());
app.use(cors());


function loadSchedule() {
  try {
    const raw = fs.readFileSync(SCHEDULE_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    const defaultSchedule = [
      { id: 1, start: '06:00', end: '11:59', dest: '/form?name=Atul' },
      { id: 2, start: '12:00', end: '17:59', dest: '/form?name=Atul-5' },
      { id: 3, start: '18:00', end: '23:59', dest: '/form?name=Atul-night' },
      { id: 4, start: '00:00', end: '05:59', dest: '/form?name=Atul-mid' }
    ];
    fs.writeFileSync(SCHEDULE_FILE, JSON.stringify(defaultSchedule, null, 2));
    return defaultSchedule;
  }
}

function saveSchedule(schedule) {
  fs.writeFileSync(SCHEDULE_FILE, JSON.stringify(schedule, null, 2));
}


function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}


function nowMinutes(clientTzOffsetMinutes = 0) {
  
  const d = new Date();
  const utc = d.getTime() + (d.getTimezoneOffset() * 60000);
  const clientNow = new Date(utc - (clientTzOffsetMinutes * 60000));
  return clientNow.getHours() * 60 + clientNow.getMinutes();
}


app.get('/scan', (req, res) => {
  const schedule = loadSchedule();
  
  const tz = req.query.tz ? parseInt(req.query.tz, 10) : 0;
  const minutes = nowMinutes(tz);

  
  let match = null;
  for (const item of schedule) {
    const s = toMinutes(item.start);
    const e = toMinutes(item.end);
    
    if (s <= e) {
      if (minutes >= s && minutes <= e) { match = item; break; }
    } else {
      
      if (minutes >= s || minutes <= e) { match = item; break; }
    }
  }

  if (!match) {
    
    return res.redirect(302, process.env.DEFAULT_FALLBACK || '/no-match');
  }

 
  if (/^https?:\/\//i.test(match.dest)) {
    return res.redirect(302, match.dest);
  }

  
  const frontendBase = process.env.FRONTEND_BASE || (req.headers.origin || `${req.protocol}://${req.get('host')}`);
  const target = frontendBase.replace(/\/$/, '') + match.dest;
  return res.redirect(302, target);
});


app.get('/api/schedule', (req, res) => {
  const schedule = loadSchedule();
  res.json(schedule);
});


app.post('/api/schedule', (req, res) => {
  const schedule = req.body;
  if (!Array.isArray(schedule)) return res.status(400).json({ error: 'expected array' });
  
  for (const it of schedule) {
    if (typeof it.start !== 'string' || typeof it.end !== 'string' || typeof it.dest !== 'string') {
      return res.status(400).json({ error: 'items must have start, end, dest strings' });
    }
  }
  saveSchedule(schedule);
  res.json({ ok: true });
});


app.post('/api/schedule/add', (req, res) => {
  const schedule = loadSchedule();
  const item = req.body;
  if (!item || typeof item.start !== 'string' || typeof item.end !== 'string' || typeof item.dest !== 'string') {
    return res.status(400).json({ error: 'item must include start, end, dest' });
  }
  item.id = schedule.length ? Math.max(...schedule.map(s => s.id || 0)) + 1 : 1;
  schedule.push(item);
  saveSchedule(schedule);
  res.json(item);
});

app.get('/no-match', (req, res) => {
  res.send('<h2>No schedule matched the current time.</h2>');
});

app.get('/', (req, res) => res.send('Time-based QR backend running'));

app.listen(PORT, () => console.log(`Server listening on ${PORT}`));
