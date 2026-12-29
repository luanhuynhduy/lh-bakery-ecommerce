const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/auth.routes');
const productRoutes = require('./routes/product.routes');
const customCakeRoutes = require('./routes/customCake.routes');
const orderRoutes = require('./routes/order.routes');
const notificationRoutes = require('./routes/notification.routes');
const minigameRoutes = require('./routes/minigame.routes');
const adminRoutes = require('./routes/admin.routes');
const simulatorRoutes = require('./routes/simulator.routes');
const siteRoutes = require('./routes/site.routes');

const app = express();

const parseAllowedOrigins = () => {
  const raw = process.env.FRONTEND_URLS || process.env.FRONTEND_URL || 'http://localhost:5173';
  const list = raw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (process.env.NODE_ENV !== 'production' && !list.includes('http://localhost:5173')) {
    list.push('http://localhost:5173');
  }
  return list;
};

const allowedOrigins = parseAllowedOrigins();

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const normalized = origin.replace(/\/+$/, '');
    if (allowedOrigins.includes('*') || allowedOrigins.includes(normalized)) {
      return callback(null, true);
    }
    return callback(new Error(`CORS blocked origin: ${origin}`));
  },
  credentials: true,
}));
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/custom-cakes', customCakeRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/minigames', minigameRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/simulator', simulatorRoutes);
app.use('/api/site', siteRoutes);
app.get('/api/health', (_, res) => res.json({ status: 'OK', service: 'LH Bakery API' }));

module.exports = app;