import express from 'express';
import { healthRouter } from './routes/health.js';
import { ingestRouter } from './routes/ingest.js';

export const app = express();

app.use(express.json({ limit: '256kb' }));
app.use('/health', healthRouter);
app.use('/ingest', ingestRouter);
