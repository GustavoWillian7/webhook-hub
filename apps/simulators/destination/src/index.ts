import 'dotenv/config';
import express from 'express';

const app = express();
app.use(express.raw({ type: '*/*' }));

const FAILURE_RATE = Number(process.env.FAILURE_RATE || 0);
const LATENCY_MS = Number(process.env.LATENCY_MS || 0);
const STATUS_CODE = Number(process.env.STATUS_CODE || 200);
const PORT = Number(process.env.PORT || 4001);

let requestCount = 0;

app.post('/webhooks/:path', async (_req, res) => {
  requestCount++;

  if (LATENCY_MS > 0) {
    await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
  }

  if (Math.random() * 100 < FAILURE_RATE) {
    res.status(STATUS_CODE).send('simulated failure');
    return;
  }

  res.status(200).json({ received: true, requestCount });
});

app.listen(PORT, () => {
  console.log(`Destination simulator listening on port ${PORT}`);
});
