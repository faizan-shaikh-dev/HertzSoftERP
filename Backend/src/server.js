//Packages Import
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import pool  from './models/db.js';
import { errorHandler } from './middleware/errorHandler.js';

//Routes Import
import authRoutes from './routes/auth.routes.js';
import leadRoutes from './routes/lead.routes.js';
import clientRoutes from './routes/client.routes.js';
import projectRoutes from './routes/project.routes.js';
import paymentRoutes from './routes/payment.routes.js';
import certificateRoutes from './routes/certificate.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import quotationRoutes from './routes/quotation.routes.js';
import employeeRoutes from './routes/employee.routes.js';
import domainHostingRoutes from './routes/domainHosting.routes.js';
import { migrateProjectsHostingSchema } from './config/migrate_projects_hosting_schema.js';
import { migrateHrSchema, migrateSalarySlipSchema } from './config/migrate_hr_schema.js';
import { initPasswordResetTable } from './services/auth.service.js';
import { runDailyMaintenanceAlertScan } from './services/domainHosting.service.js';
import { apiLimiter, authLimiter } from './middleware/rateLimiter.js';

dotenv.config();

for (const secretName of ['JWT_SECRET', 'JWT_REFRESH_SECRET']) {
  const secretValue = process.env[secretName];
  if (!secretValue || secretValue.length < 32) {
    throw new Error(`${secretName} must be configured with a random value of at least 32 characters.`);
  }
}
if (process.env.JWT_SECRET === process.env.JWT_REFRESH_SECRET) {
  throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must be different random values.');
}

const app = express();
const PORT = Number(process.env.PORT) || 5000;

if (process.env.NODE_ENV === 'production') {
  const proxyHops = Number(process.env.TRUST_PROXY_HOPS || 1);
  if (!Number.isInteger(proxyHops) || proxyHops < 1) {
    throw new Error('TRUST_PROXY_HOPS must be a positive integer in production.');
  }
  app.set('trust proxy', proxyHops);
}

// Disable ETag generation to prevent 304 Not Modified and ensure fresh 200 OK responses
app.set('etag', false);

// Security Headers & Strict CORS
app.use(
  helmet({
    frameguard: false,
    contentSecurityPolicy: false
  })
);

const configuredOrigins = [process.env.CLIENT_URL, ...(process.env.CLIENT_URLS || '').split(',')]
  .map((origin) => String(origin || '').trim().replace(/\/$/, ''))
  .filter(Boolean);
const allowedOrigins = process.env.NODE_ENV === 'production'
  ? configuredOrigins
  : [...new Set(['http://localhost:3000', 'http://127.0.0.1:3000', ...configuredOrigins])];

if (process.env.NODE_ENV === 'production' && allowedOrigins.length === 0) {
  throw new Error('Set CLIENT_URL to the public frontend origin in production.');
}

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow server-to-server requests with no browser origin; enforce exact origins for browsers.
      if (!origin || allowedOrigins.includes(origin.replace(/\/$/, ''))) {
        callback(null, true);
      } else {
        callback(new Error(`CORS blocked for origin: ${origin}`));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  })
);

app.use(express.json({ limit: '1mb' })); // Limit payload size to protect against large body DoS
app.use(morgan('dev'));

// General Rate Limiter for all APIs
app.use('/api', apiLimiter);

let isBackendReady = false;
app.use('/api', (req, res, next) => {
  if (isBackendReady) return next();
  return res.status(503).json({ success: false, message: 'Backend is still initializing.' });
});

// Disable client caching on all API endpoints so updates reflect immediately
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
});

// Endpoint Routes
app.use('/api/auth', authRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/certificates', certificateRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/domains-hosting', domainHostingRoutes);

// Base Health Check Route
app.get('/health', async (req, res) => {
  try {
    if (!isBackendReady) {
      return res.status(503).json({ success: false, message: 'Backend is still initializing.' });
    }
    await pool.query('SELECT 1');
    res.status(200).json({
      success: true,
      message: 'Hertzsoft ERP backend and database are ready',
      timestamp: new Date().toISOString()
    });
  } catch {
    res.status(503).json({ success: false, message: 'Database is unavailable' });
  }
});

// Global 404 Route
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route not found: ${req.method} ${req.originalUrl}`
    }
  });
});

//Global Error Handler
app.use(errorHandler)

// Start Server
app.listen(PORT, async () => {
  console.log(`Server is running on http://localhost:${PORT}`);
  try {
    await migrateProjectsHostingSchema();
    await migrateHrSchema();
    await migrateSalarySlipSchema();
    await initPasswordResetTable();
    isBackendReady = true;
    const scanRes = await runDailyMaintenanceAlertScan();
    console.log(
      `🔔 Maintenance alert check complete (${scanRes.scanned} domain/hosting records scanned, ${scanRes.teamAlertsCreated} new alert(s) logged).`
    );
  } catch (startupErr) {
    console.error('Startup maintenance schema/alert init warning:', startupErr.message);
    if (process.env.NODE_ENV === 'production' && !isBackendReady) {
      process.exit(1);
    }
  }

  // Re-check domain & hosting expiry alerts every 12 hours automatically
  setInterval(() => {
    runDailyMaintenanceAlertScan().catch(() => {});
  }, 12 * 60 * 60 * 1000);
});

