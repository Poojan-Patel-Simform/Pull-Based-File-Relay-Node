import { Router } from 'express';
import { checkDatabase } from '../../core/db.js';

export const state = { shuttingDown: false };

export const healthRouter = Router();

healthRouter.get('/live', (_req, res) => {
  res.json({ status: 'ok' });
});

healthRouter.get('/ready', async (_req, res) => {
  if (state.shuttingDown) {
    res.status(503).json({ status: 'shutting_down' });
    return;
  }
  if (!(await checkDatabase())) {
    res.status(503).json({ status: 'database_unavailable' });
    return;
  }
  // Add further dependency checks (storage, ...) here as they are introduced.
  res.json({ status: 'ready' });
});
