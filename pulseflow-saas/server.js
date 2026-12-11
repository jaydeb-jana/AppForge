const express = require('express');
const path = require('path');
const crypto = require('crypto');
const cookieParser = require('cookie-parser');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 4000;
const SESSION_SECRET = process.env.SESSION_SECRET || 'pulseflow-dev-secret-change-in-prod';

app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser(SESSION_SECRET));
app.use(express.static(path.join(__dirname, 'public')));

// Memory upload for profile avatar testing (safe on Render ephemeral disk)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }
});

// Per-workspace in-memory store (seeded with realistic SaaS data)
const workspaces = new Map();

// Server push notification queue per user (for AppForge NotificationService background polling)
const userNotifications = new Map();

function queueNotification(userId, title, message, url = '/dashboard') {
  const key = (userId || '').trim().toLowerCase();
  if (!key) return null;
  const notif = {
    id: 'notif_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    title,
    message: message || '',
    url: url || '/dashboard',
    createdAt: new Date().toISOString()
  };
  if (!userNotifications.has(key)) {
    userNotifications.set(key, []);
  }
  const list = userNotifications.get(key);
  list.push(notif);
  if (list.length > 25) list.shift();
  return notif;
}

function createSeedWorkspace(user) {
  return {
    user: {
      name: user.name || 'Alex Morgan',
      email: user.email || 'alex@pulseflow.io',
      company: user.company || 'Arventa Labs',
      role: 'Workspace Owner',
      plan: user.plan || 'Pro Growth',
      avatarDataUrl: user.avatarDataUrl || null
    },
    tasks: [
      { id: 't1', title: 'Launch v2.4 mobile onboarding flow', project: 'Mobile Growth', priority: 'High', status: 'in_progress', due: 'Today' },
      { id: 't2', title: 'Audit Stripe webhook & invoice PDFs', project: 'Billing Core', priority: 'High', status: 'done', due: 'Yesterday' },
      { id: 't3', title: 'Optimize Render edge caching headers', project: 'Cloud Infra', priority: 'Medium', status: 'todo', due: 'Tomorrow' },
      { id: 't4', title: 'Review customer NPS survey responses', project: 'Customer Success', priority: 'Low', status: 'todo', due: 'Dec 14' }
    ],
    projects: [
      { id: 'p1', name: 'Mobile Growth Engine', client: 'Internal SaaS', status: 'active', progress: 78, budget: '$14,500', members: 5 },
      { id: 'p2', name: 'Billing & Tax Automation', client: 'FinOps Team', status: 'active', progress: 92, budget: '$8,200', members: 3 },
      { id: 'p3', name: 'Cloud Infra Migration', client: 'DevOps', status: 'active', progress: 54, budget: '$19,000', members: 4 },
      { id: 'p4', name: 'Q4 Brand Refresh', client: 'Marketing', status: 'completed', progress: 100, budget: '$6,400', members: 2 }
    ],
    invoices: [
      { id: 'INV-2026-12', date: 'Dec 01, 2026', plan: 'Pro Growth (Monthly)', amount: '$49.00', status: 'Paid' },
      { id: 'INV-2026-11', date: 'Nov 01, 2026', plan: 'Pro Growth (Monthly)', amount: '$49.00', status: 'Paid' },
      { id: 'INV-2026-10', date: 'Oct 01, 2026', plan: 'Starter (Monthly)', amount: '$19.00', status: 'Paid' }
    ],
    activities: [
      { time: '10m ago', text: 'Updated Mobile Growth Engine sprint progress to 78%' },
      { time: '1h ago', text: 'Invoice INV-2026-12 marked as Paid ($49.00)' },
      { time: '3h ago', text: 'New team member Sarah Chen joined Cloud Infra' }
    ]
  };
}

function getSessionId(req, res) {
  let sid = req.signedCookies && req.signedCookies.pf_sid;
  if (!sid) {
    sid = crypto.randomBytes(12).toString('hex');
    res.cookie('pf_sid', sid, { signed: true, httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 });
  }
  return sid;
}

function getAuthUser(req) {
  if (req.signedCookies && req.signedCookies.pf_user) {
    try {
      return JSON.parse(req.signedCookies.pf_user);
    } catch (_) {
      return null;
    }
  }
  return null;
}

function getWorkspace(req, res) {
  const user = getAuthUser(req);
  if (!user) return null;
  const sid = getSessionId(req, res);
  if (!workspaces.has(sid)) {
    workspaces.set(sid, createSeedWorkspace(user));
  }
  const ws = workspaces.get(sid);
  ws.user.name = user.name || ws.user.name;
  ws.user.email = user.email || ws.user.email;
  ws.user.company = user.company || ws.user.company;
  ws.user.plan = user.plan || ws.user.plan;
  return ws;
}

function requireAuth(req, res, next) {
  const ws = getWorkspace(req, res);
  if (!ws) {
    return res.redirect('/login');
  }
  req.workspace = ws;
  next();
}

// Common template locals
app.use((req, res, next) => {
  res.locals.currentPath = req.path;
  res.locals.authUser = getAuthUser(req);
  res.locals.appName = 'PulseFlow SaaS';
  next();
});

// Health Check (Render)
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'pulseflow-saas', uptime: Math.round(process.uptime()) });
});

// Landing Page
app.get('/', (req, res) => {
  res.render('index', {
    title: 'PulseFlow — Modern Team Productivity & SaaS Analytics'
  });
});

// Auth: Login
app.get('/login', (req, res) => {
  if (getAuthUser(req)) return res.redirect('/dashboard');
  res.render('login', { title: 'Sign In — PulseFlow SaaS', error: null });
});

app.post('/login', (req, res) => {
  const email = (req.body.email || '').trim() || 'alex@pulseflow.io';
  const name = email.split('@')[0].replace(/[^a-zA-Z0-9 ]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || 'Alex Morgan';
  const userPayload = { name, email, company: 'Arventa Labs', plan: 'Pro Growth' };
  const sid = getSessionId(req, res);
  if (!workspaces.has(sid)) {
    workspaces.set(sid, createSeedWorkspace(userPayload));
  }
  queueNotification(
    email,
    'Welcome back to PulseFlow!',
    `Signed in to ${userPayload.company}. Background push notifications are active.`,
    '/dashboard'
  );
  res.cookie('pf_user', JSON.stringify(userPayload), {
    signed: true,
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
  res.redirect('/dashboard');
});

// Auth: Register
app.get('/register', (req, res) => {
  if (getAuthUser(req)) return res.redirect('/dashboard');
  res.render('register', { title: 'Create Workspace — PulseFlow SaaS', error: null });
});

app.post('/register', (req, res) => {
  const name = (req.body.name || '').trim() || 'Alex Morgan';
  const email = (req.body.email || '').trim() || 'alex@pulseflow.io';
  const company = (req.body.company || '').trim() || 'My SaaS Startup';
  const userPayload = { name, email, company, plan: 'Starter' };
  const sid = getSessionId(req, res);
  workspaces.set(sid, createSeedWorkspace(userPayload));
  res.cookie('pf_user', JSON.stringify(userPayload), {
    signed: true,
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
  res.redirect('/dashboard');
});

app.get('/logout', (req, res) => {
  res.clearCookie('pf_user');
  res.redirect('/');
});

// Dashboard
app.get('/dashboard', requireAuth, (req, res) => {
  const ws = req.workspace;
  const totalTasks = ws.tasks.length;
  const completedTasks = ws.tasks.filter(t => t.status === 'done').length;
  const activeProjects = ws.projects.filter(p => p.status === 'active').length;
  res.render('dashboard', {
    title: 'Dashboard — PulseFlow SaaS',
    ws,
    stats: {
      mrr: ws.user.plan === 'Enterprise' ? '$24,850' : ws.user.plan === 'Pro Growth' ? '$18,420' : '$6,900',
      activeUsers: '1,482',
      completionRate: totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0,
      activeProjects
    }
  });
});

app.post('/tasks', requireAuth, (req, res) => {
  const ws = req.workspace;
  const title = (req.body.title || '').trim();
  if (title) {
    const newTask = {
      id: 't_' + Date.now(),
      title,
      project: (req.body.project || 'Mobile Growth').trim(),
      priority: req.body.priority || 'Medium',
      status: 'todo',
      due: (req.body.due || 'This Week').trim()
    };
    ws.tasks.unshift(newTask);
    ws.activities.unshift({ time: 'Just now', text: `Created task "${title}"` });
    queueNotification(ws.user.email, 'New Sprint Task Added', `"${title}" (${newTask.priority} priority) was added to ${newTask.project}.`, '/dashboard');
  }
  res.redirect('/dashboard');
});

app.post('/tasks/:id/toggle', requireAuth, (req, res) => {
  const ws = req.workspace;
  const task = ws.tasks.find(t => t.id === req.params.id);
  if (task) {
    task.status = task.status === 'done' ? 'todo' : 'done';
    ws.activities.unshift({ time: 'Just now', text: `Marked "${task.title}" as ${task.status === 'done' ? 'Done' : 'To Do'}` });
  }
  res.redirect('/dashboard');
});

app.post('/tasks/:id/delete', requireAuth, (req, res) => {
  const ws = req.workspace;
  ws.tasks = ws.tasks.filter(t => t.id !== req.params.id);
  res.redirect('/dashboard');
});

// Projects
app.get('/projects', requireAuth, (req, res) => {
  const ws = req.workspace;
  const filter = req.query.status || 'all';
  const filteredProjects = filter === 'all'
    ? ws.projects
    : ws.projects.filter(p => p.status === filter);
  res.render('projects', {
    title: 'Projects — PulseFlow SaaS',
    ws,
    projects: filteredProjects,
    filter
  });
});

app.post('/projects', requireAuth, (req, res) => {
  const ws = req.workspace;
  const name = (req.body.name || '').trim();
  if (name) {
    ws.projects.unshift({
      id: 'p_' + Date.now(),
      name,
      client: (req.body.client || 'Internal Team').trim(),
      status: 'active',
      progress: parseInt(req.body.progress, 10) || 25,
      budget: (req.body.budget || '$5,000').trim(),
      members: parseInt(req.body.members, 10) || 3
    });
    ws.activities.unshift({ time: 'Just now', text: `Launched new project "${name}"` });
  }
  res.redirect('/projects');
});

app.post('/projects/:id/delete', requireAuth, (req, res) => {
  const ws = req.workspace;
  ws.projects = ws.projects.filter(p => p.id !== req.params.id);
  res.redirect('/projects');
});

// Analytics
app.get('/analytics', requireAuth, (req, res) => {
  const ws = req.workspace;
  const monthlyRevenue = [
    { month: 'Jul', value: 8400, pct: 45 },
    { month: 'Aug', value: 10200, pct: 55 },
    { month: 'Sep', value: 12100, pct: 65 },
    { month: 'Oct', value: 14800, pct: 80 },
    { month: 'Nov', value: 16500, pct: 89 },
    { month: 'Dec', value: 18420, pct: 100 }
  ];
  res.render('analytics', {
    title: 'Analytics — PulseFlow SaaS',
    ws,
    monthlyRevenue
  });
});

app.get('/analytics/export-csv', requireAuth, (req, res) => {
  const ws = req.workspace;
  const lines = [
    'Month,MRR (USD),Active Users,Churn Rate',
    'Jul 2026,8400,790,2.4%',
    'Aug 2026,10200,920,2.1%',
    'Sep 2026,12100,1080,1.9%',
    'Oct 2026,14800,1240,1.7%',
    'Nov 2026,16500,1360,1.5%',
    `Dec 2026,18420,1482,1.3% (${ws.user.company})`
  ].join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="pulseflow-analytics-2026.csv"');
  res.send(lines);
});

// Billing & Invoices
app.get('/billing', requireAuth, (req, res) => {
  const ws = req.workspace;
  res.render('billing', {
    title: 'Billing & Plans — PulseFlow SaaS',
    ws,
    message: req.query.updated ? 'Subscription plan updated successfully!' : null
  });
});

app.post('/billing/plan', requireAuth, (req, res) => {
  const ws = req.workspace;
  const newPlan = req.body.plan || 'Pro Growth';
  ws.user.plan = newPlan;
  const amount = newPlan === 'Enterprise' ? '$149.00' : newPlan === 'Pro Growth' ? '$49.00' : '$19.00';
  ws.invoices.unshift({
    id: 'INV-' + Date.now().toString().slice(-6),
    date: new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
    plan: `${newPlan} (Monthly)`,
    amount,
    status: 'Paid'
  });
  ws.activities.unshift({ time: 'Just now', text: `Switched subscription to ${newPlan} plan` });
  queueNotification(ws.user.email, `Plan Updated: ${newPlan}`, `Invoice receipt (${amount}) is ready for download in Billing.`, '/billing');

  res.cookie('pf_user', JSON.stringify({
    name: ws.user.name,
    email: ws.user.email,
    company: ws.user.company,
    plan: newPlan
  }), {
    signed: true,
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
  res.redirect('/billing?updated=1');
});

app.get('/billing/invoice/:id', requireAuth, (req, res) => {
  const ws = req.workspace;
  const inv = ws.invoices.find(i => i.id === req.params.id) || ws.invoices[0];
  const receipt = [
    '========================================',
    '        PULSEFLOW SAAS RECEIPT          ',
    '========================================',
    `Invoice ID   : ${inv.id}`,
    `Date         : ${inv.date}`,
    `Account      : ${ws.user.name} (${ws.user.email})`,
    `Organization : ${ws.user.company}`,
    `Plan         : ${inv.plan}`,
    `Amount Paid  : ${inv.amount}`,
    `Status       : ${inv.status}`,
    '========================================',
    'Thank you for building with PulseFlow!'
  ].join('\n');

  res.setHeader('Content-Type', 'text/plain');
  res.setHeader('Content-Disposition', `attachment; filename="${inv.id}.txt"`);
  res.send(receipt);
});

// Settings & Native Bridge Lab
app.get('/settings', requireAuth, (req, res) => {
  const ws = req.workspace;
  res.render('settings', {
    title: 'Settings & Native Lab — PulseFlow SaaS',
    ws,
    saved: req.query.saved === '1'
  });
});

app.post('/settings/profile', requireAuth, upload.single('avatar'), (req, res) => {
  const ws = req.workspace;
  ws.user.name = (req.body.name || ws.user.name).trim();
  ws.user.company = (req.body.company || ws.user.company).trim();
  if (req.file && req.file.buffer) {
    const mime = req.file.mimetype || 'image/png';
    ws.user.avatarDataUrl = `data:${mime};base64,${req.file.buffer.toString('base64')}`;
    ws.activities.unshift({ time: 'Just now', text: `Uploaded new profile avatar (${req.file.originalname})` });
  } else {
    ws.activities.unshift({ time: 'Just now', text: 'Updated workspace profile settings' });
  }

  res.cookie('pf_user', JSON.stringify({
    name: ws.user.name,
    email: ws.user.email,
    company: ws.user.company,
    plan: ws.user.plan
  }), {
    signed: true,
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
  res.redirect('/settings?saved=1');
});

// AppForge Native Background Notification Polling Endpoint
app.get('/api/notifications/poll', (req, res) => {
  const userId = (req.query.userId || '').trim().toLowerCase();
  const lastId = (req.query.lastId || '').trim();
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

// Queue a Server Push Notification (from Settings Test Lab or Webhook)
app.post('/api/notifications/send', (req, res) => {
  const authUser = getAuthUser(req);
  const userId = (req.body.userId || (authUser && authUser.email) || '').trim();
  const title = (req.body.title || '').trim();
  const message = (req.body.message || '').trim();
  const url = (req.body.url || '/dashboard').trim();

  if (!userId || !title) {
    return res.status(400).json({ success: false, error: 'userId and title are required' });
  }

  const notif = queueNotification(userId, title, message, url);
  res.json({
    success: true,
    notification: notif,
    pollUrl: `/api/notifications/poll?userId=${encodeURIComponent(userId)}`
  });
});

// 404 fallback
app.use((req, res) => {
  res.status(404).render('index', {
    title: 'PulseFlow — Modern Team Productivity & SaaS Analytics'
  });
});

app.listen(PORT, () => {
  console.log(`PulseFlow SaaS running on http://localhost:${PORT}`);
});
