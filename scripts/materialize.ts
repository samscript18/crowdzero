import { readRaw } from "../src/lib/store";
import { materialize } from "../src/lib/materialized";
console.time("Read source history");
const raw = await readRaw(true);
console.timeEnd("Read source history");
console.time("Build read models");
await materialize(raw);
console.timeEnd("Build read models");
process.exit(0);
