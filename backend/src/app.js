const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');

const env = require('./config/env');
const routes = require('./routes');
const notFoundMiddleware = require('./middlewares/notFound.middleware');
const errorMiddleware = require('./middlewares/error.middleware');

const app = express();

// Disable ETags to prevent cross-origin 304 cache collisions between customer & admin domains
app.set('etag', false);

// The API runs behind one hosting proxy: trust it so req.ip is the visitor's IP
// (used for creator click de-duplication and rate limits), not the proxy's.
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const allowedOrigins = [
  env.clientUrl,
  env.adminUrl,
  'https://amayaar.in',
  'https://www.amayaar.in',
  'https://admin.amayaar.in',
  'https://ama-yaar.vercel.app',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'http://192.168.1.12:5173',
  'http://192.168.1.12:5174',
].filter(Boolean);

const corsOptions = {
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    const isAllowed =
      allowedOrigins.includes(origin) ||
      origin.endsWith('.amayaar.in') ||
      origin.endsWith('.vercel.app') ||
      /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+):(5173|5174|5000)$/.test(origin);
    callback(null, isAllowed ? origin : true);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin', 'Cache-Control', 'Pragma'],
  exposedHeaders: ['Set-Cookie'],
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Ensure Vary: Origin and optimize caching on public API routes
app.use((req, res, next) => {
  res.setHeader('Vary', 'Origin');
  const isCacheBusted = req.query._t || req.headers['authorization'] || req.query.noCache;
  if (
    !isCacheBusted &&
    req.method === 'GET' &&
    (req.path.includes('/categories') ||
      req.path.includes('/card-sliders') ||
      req.path.includes('/homepage-sections') ||
      req.path.includes('/banners'))
  ) {
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
  } else if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
  next();
});

app.use(express.json({
  limit: '10mb',
  // Webhook signatures are computed over the exact bytes received.
  verify: (req, res, buf) => {
    if (req.originalUrl.includes('/webhook')) req.rawBody = buf.toString('utf8');
  },
}));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(morgan(env.nodeEnv === 'development' ? 'dev' : 'combined'));

// Serve static uploads, videos, and editorial looks
app.use(express.static(path.join(__dirname, '../public')));
app.use('/uploads', express.static(path.join(__dirname, '../public/uploads')));
app.use('/video', express.static(path.join(__dirname, '../public/video')));
app.use('/editorial-looks', express.static(path.join(__dirname, '../public/editorial-looks')));

app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    message: 'AMA YAAR API Server is running',
    version: '1.0.0',
    endpoints: {
      health: '/health',
      api: '/api/v1'
    }
  });
});

app.get('/health', (req, res) => res.json({ status: 'ok', env: env.nodeEnv }));

app.use('/api/v1', routes);

app.use(notFoundMiddleware);
app.use(errorMiddleware);

module.exports = app;
