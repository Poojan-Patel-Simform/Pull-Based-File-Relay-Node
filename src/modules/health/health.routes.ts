import { Router } from 'express';

export const state = { shuttingDown: false };

export const healthRouter = Router();

healthRouter.get('/live', (_req, res) => {
  res.json({ status: 'ok' });
});

healthRouter.get('/ready', (_req, res) => {
  if (state.shuttingDown) {
    res.status(503).json({ status: 'shutting_down' });
    return;
  }
  // Add dependency checks (storage, database, ...) here as they are introduced.
  res.json({ status: 'ready' });
});
