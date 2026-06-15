const fs = require('fs/promises');
const path = require('path');

const logsPath = path.join(__dirname, '..', 'logs');
const dashboardLogFile = path.join(logsPath, 'dashboard.log');
const errorsLogFile = path.join(logsPath, 'errors.log');

async function ensureLogFolder() {
  await fs.mkdir(logsPath, { recursive: true });
}

async function appendLog(filePath, entry) {
  if (process.env.DASHBOARD_LOG_DISABLED === 'true') {
    return;
  }
  await ensureLogFolder();
  await fs.appendFile(filePath, `${JSON.stringify(entry)}\n`, 'utf8');
}

async function logInfo(message, meta = {}) {
  const entry = {
    level: 'info',
    timestamp: new Date().toISOString(),
    message,
    ...meta
  };
  await appendLog(dashboardLogFile, entry);
}

async function logError(message, meta = {}) {
  const entry = {
    level: 'error',
    timestamp: new Date().toISOString(),
    message,
    ...meta
  };
  await appendLog(errorsLogFile, entry);
  await appendLog(dashboardLogFile, entry);
}

module.exports = {
  logInfo,
  logError
};
