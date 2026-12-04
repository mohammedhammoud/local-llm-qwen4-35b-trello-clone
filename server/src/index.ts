import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { ZodError } from 'zod';
import { ApiError } from './errors.js';
import { authRouter } from './routes/auth.js';
import { boardsRouter } from './routes/boards.js';
import { cardsRouter } from './routes/cards.js';
import { listsRouter } from './routes/lists.js';
import './db.js';

const app = express();
app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/boards', boardsRouter);
app.use('/api', listsRouter);
app.use('/api', cardsRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Serve the built client when it exists, so production runs as one process.
const webDistDir = join(fileURLToPath(new URL('.', import.meta.url)), '../../web/dist');
if (existsSync(webDistDir)) {
  app.use(express.static(webDistDir));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      res.sendFile(join(webDistDir, 'index.html'));
      return;
    }
    next();
  });
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ApiError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    res.status(400).json({ error: firstIssue?.message ?? 'Invalid request' });
    return;
  }
  if (typeof err === 'object' && err !== null && 'type' in err) {
    const typed = err as { type?: string; status?: number };
    if (typed.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON body' });
      return;
    }
    if (typed.status === 413) {
      res.status(413).json({ error: 'Request body too large' });
      return;
    }
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const port = Number(process.env.PORT ?? 4004);
app.listen(port, () => {
  console.log(`Trello copy server listening on http://localhost:${port}`);
});