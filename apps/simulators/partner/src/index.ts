import 'dotenv/config';
import { sign } from '@webhook-hub/shared';

interface CliArgs {
  sourceSlug: string;
  secret: string;
  baseUrl: string;
  count: number;
  duplicates: number;
  badSignature: number;
  rate: number;
  type: string;
  externalIdPrefix: string;
}

function parseArgs(): CliArgs {
  const args = process.argv.slice(2);

  return {
    sourceSlug: getString(args, '--source', 'storefront'),
    secret: getString(args, '--secret', 'storefront-secret-development-only'),
    baseUrl: getString(args, '--url', 'http://localhost:3001'),
    count: getNumber(args, '--count', 10),
    duplicates: getNumber(args, '--duplicates', 0),
    badSignature: getNumber(args, '--bad-signature', 0),
    rate: getNumber(args, '--rate', 10),
    type: getString(args, '--type', 'order.created'),
    externalIdPrefix: getString(args, '--prefix', 'evt'),
  };
}

function getString(args: string[], flag: string, defaultValue: string): string {
  const index = args.indexOf(flag);
  return index !== -1 && args[index + 1] ? args[index + 1] : defaultValue;
}

function getNumber(args: string[], flag: string, defaultValue: number): number {
  const index = args.indexOf(flag);
  return index !== -1 && args[index + 1] ? Number(args[index + 1]) : defaultValue;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function sendEvent(args: CliArgs, index: number, badSignature = false): Promise<void> {
  const externalId = `${args.externalIdPrefix}-${index}`;
  const payload = { externalId, type: args.type, data: { index } };
  const body = JSON.stringify(payload);

  const timestamp = Math.floor(Date.now() / 1000);
  const secret = badSignature ? 'wrong-secret' : args.secret;
  const signature = sign(secret, body, timestamp);

  const url = `${args.baseUrl}/ingest/${args.sourceSlug}`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Signature': signature,
        'X-Event-Id': externalId,
        'X-Event-Type': args.type,
      },
      body,
    });

    const result = await response.json().catch(() => ({}));
    console.log(`[${index}] ${response.status} ${result.status || ''}`);
  } catch (error) {
    console.error(`[${index}] error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function main(): Promise<void> {
  const args = parseArgs();

  console.log(`Sending ${args.count} events to ${args.baseUrl}/ingest/${args.sourceSlug}`);
  console.log(`Rate: ${args.rate}/s | Duplicates: ${args.duplicates} | Bad signatures: ${args.badSignature}`);

  const intervalMs = 1000 / args.rate;

  for (let i = 0; i < args.count; i++) {
    await sendEvent(args, i, i < args.badSignature);

    // Envia duplicados imediatamente após o evento original.
    if (args.duplicates > 0 && i < args.count - args.duplicates) {
      for (let d = 0; d < args.duplicates; d++) {
        await sendEvent(args, i);
      }
    }

    if (i < args.count - 1) {
      await sleep(intervalMs);
    }
  }

  console.log('Done');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
