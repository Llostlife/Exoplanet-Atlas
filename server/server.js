import express from "express";
import { MongoClient } from "mongodb";

const client = new MongoClient("mongodb://localhost:27017");
await client.connect();
const planets = client.db("exoplanet_atlas").collection("planets");

const app = express();

app.get("/api/discoveries", async (req, res) => {
  const rows = await planets.aggregate([
    { $group: { _id: { year: "$year", method: "$method_group" }, count: { $sum: 1 } } },
    { $project: { _id: 0, year: "$_id.year", method: "$_id.method", count: 1 } },
    { $sort: { year: 1, method: 1 } }
  ]).toArray();
  res.json(rows);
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

  const rows = await planets.find(filter, {
    projection: { _id: 0, name: 1, host: 1, year: 1, method_group: 1, period_days: 1, radius_earth: 1, insolation_earth: 1, semi_major_au: 1, eccentricity: 1, star_teff_k: 1 }
  }).toArray();
  res.json(rows);
});

app.listen(3000, () => console.log("API on http://localhost:3000"));