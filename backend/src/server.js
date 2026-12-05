const http = require('http');
const app = require('./app');
const connectDB = require('./config/db');
const env = require('./config/env');
const { initSocket } = require('./config/socket');
const { startOverdueEmailJob } = require('./jobs/overdueOrders');
const { startCommissionReleaseJob } = require('./jobs/creatorCommissions');
const { startPendingPaymentJob } = require('./jobs/pendingPayments');
const { syncAllProductRatings } = require('./modules/review/review.service');

async function start() {
  await connectDB();
  const host = '0.0.0.0';
  const server = http.createServer(app);

  // Attach WebSocket Server
  initSocket(server);
  startOverdueEmailJob();
  startCommissionReleaseJob();
  startPendingPaymentJob();
  // Product ratings in listings come from approved reviews, same as on the product page.
  syncAllProductRatings().catch((err) => console.error('[ratings] Sync failed:', err.message));

  server.listen(env.port, host, () => {
    console.log(`[server] AMA-YAAR API & Socket.IO listening on http://localhost:${env.port} and network (0.0.0.0) (${env.nodeEnv})`);
  });
}

start();
