import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const chunksPath = path.join(__dirname, 'chunks.json');
const outPath = path.join(__dirname, '..', 'embeddings.ndjson');
const EMBED_URL = process.env.EMBED_URL || 'http://127.0.0.1:8799';
const BATCH_SIZE = 20;

const chunks = JSON.parse(fs.readFileSync(chunksPath, 'utf-8'));
const lines = [];

for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
  const batch = chunks.slice(i, i + BATCH_SIZE);
  const res = await fetch(EMBED_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ texts: batch.map((c) => c.text) }),
  });
  if (!res.ok) {
    throw new Error(`Embed helper failed (${res.status}): ${await res.text()}`);
  }
  const payload = await res.json();
  const vectors = payload?.data;
  if (!Array.isArray(vectors) || vectors.length !== batch.length) {
    throw new Error(`Unexpected embedding response length at batch ${i}`);
  }

  for (let j = 0; j < batch.length; j++) {
    const vec = vectors[j];
    if (!Array.isArray(vec) || vec.length !== 384) {
      throw new Error(`Unexpected vector length ${vec?.length} for ${batch[j].id}`);
    }
    const metaBytes = Buffer.byteLength(JSON.stringify(batch[j].metadata), 'utf-8');
    if (metaBytes >= 10240) {
      throw new Error(`Metadata too large (${metaBytes} B) for ${batch[j].id}`);
    }
    lines.push(
      JSON.stringify({
        id: batch[j].id,
        values: vec,
        metadata: batch[j].metadata,
      })
    );
  }
  console.log(`Embedded ${Math.min(i + BATCH_SIZE, chunks.length)}/${chunks.length}`);
}

fs.writeFileSync(outPath, `${lines.join('\n')}\n`, 'utf-8');
console.log(`Wrote ${lines.length} vectors -> ${outPath}`);
