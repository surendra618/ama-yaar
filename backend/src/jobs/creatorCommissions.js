const { releaseDueCommissions } = require('../modules/creator/creator.service');

const HOUR_MS = 60 * 60 * 1000;

// Release creator commissions whose return window has ended, and keep every
// wallet current even for creators who have not opened their dashboard.
function startCommissionReleaseJob() {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await releaseDueCommissions();
    } catch (err) {
      console.error('[creatorCommissions] Release failed:', err.message);
    } finally {
      running = false;
    }
  };

  setTimeout(run, 60 * 1000).unref?.();
  setInterval(run, HOUR_MS).unref?.();
}

module.exports = { startCommissionReleaseJob };
