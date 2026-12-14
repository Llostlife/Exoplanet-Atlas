import { mkdir, writeFile } from "node:fs/promises";
import { MongoClient } from "mongodb";
import { planetsPipeline, zonesPipeline } from "./queries.js";

const client = new MongoClient("mongodb://localhost:27017");
await client.connect();
const planets = client.db("exoplanet_atlas").collection("planets");

const outDir = new URL("../client/public/data/", import.meta.url);
await mkdir(outDir, { recursive: true });

const rows = await planets.aggregate(planetsPipeline()).toArray();
const zones = await planets.aggregate(zonesPipeline()).toArray();

await writeFile(new URL("planets.json", outDir), JSON.stringify(rows));
await writeFile(new URL("zones.json", outDir), JSON.stringify(zones));

console.log("Exported " + rows.length + " planets and " + zones.length + " zone counts to client/public/data/");
await client.close();