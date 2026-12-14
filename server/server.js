import express from "express";
import { MongoClient } from "mongodb";
import { discoveriesPipeline, planetsPipeline, zonesPipeline } from "./queries.js";

const client = new MongoClient("mongodb://localhost:27017");
await client.connect();
const planets = client.db("exoplanet_atlas").collection("planets");

const app = express();

app.get("/api/discoveries", async (req, res) => {
  res.json(await planets.aggregate(discoveriesPipeline()).toArray());
});

app.get("/api/planets", async (req, res) => {
  const { min_insol, max_insol, max_radius } = req.query;
  const filter = {};

  if (min_insol !== undefined || max_insol !== undefined) {
    filter.insolation_earth = {};
    if (min_insol !== undefined) filter.insolation_earth.$gte = Number(min_insol);
    if (max_insol !== undefined) filter.insolation_earth.$lte = Number(max_insol);
  }
  if (max_radius !== undefined) filter.radius_earth = { $lt: Number(max_radius) };

  res.json(await planets.aggregate(planetsPipeline(filter)).toArray());
});

app.get("/api/zones", async (req, res) => {
  res.json(await planets.aggregate(zonesPipeline()).toArray());
});

app.listen(3000, () => console.log("API on http://localhost:3000"));