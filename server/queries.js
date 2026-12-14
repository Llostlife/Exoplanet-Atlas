export const HZ_OUTER = 0.36;
export const HZ_INNER = 1.1;

export const zoneStage = {
  $addFields: {
    zone: {
      $switch: {
        branches: [
          { case: { $not: [{ $isNumber: "$insolation_earth" }] }, then: "unknown" },
          { case: { $gt: ["$insolation_earth", HZ_INNER] }, then: "hot" },
          { case: { $lt: ["$insolation_earth", HZ_OUTER] }, then: "cold" }
        ],
        default: "habitable"
      }
    }
  }
};

export function discoveriesPipeline() {
  return [
    { $group: { _id: { year: "$year", method: "$method_group" }, count: { $sum: 1 } } },
    { $project: { _id: 0, year: "$_id.year", method: "$_id.method", count: 1 } },
    { $sort: { year: 1, method: 1 } }
  ];
}

export function planetsPipeline(filter = {}) {
  return [
    { $match: filter },
    zoneStage,
    { $project: { _id: 0, name: 1, host: 1, year: 1, method_group: 1, period_days: 1, radius_earth: 1, insolation_earth: 1, semi_major_au: 1, eccentricity: 1, star_teff_k: 1, zone: 1 } }
  ];
}

export function zonesPipeline() {
  return [
    zoneStage,
    { $group: { _id: "$zone", count: { $sum: 1 } } },
    { $project: { _id: 0, zone: "$_id", count: 1 } },
    { $sort: { count: -1 } }
  ];
}