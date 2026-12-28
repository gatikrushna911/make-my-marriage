import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

// Real, single-node mongod. Keep the data directory between local runs.
const dbPath = resolve(".local/db");
await mkdir(dbPath, { recursive: true });
const replica = await MongoMemoryReplSet.create({
  binary: { version: "8.0.17", downloadDir: resolve(".local/bin") },
  instanceOpts: [{ dbPath, port: 27018, ip: "127.0.0.1" }],
  replSet: { name: "mmm", count: 1, storageEngine: "wiredTiger" },
});
console.log("MongoDB ready", replica.getUri());
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, async () => {
    await replica.stop({ doCleanup: false });
    process.exit(0);
  });
}
