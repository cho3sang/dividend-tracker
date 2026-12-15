// Each hypothetical share starts at $1. A price change affects market value,
// while dividend growth changes the dollars paid per share independently.
export const inputs = [
  ["initial", "Initial investment", "$", 0, 10000000, 1000],
  ["contribution", "Monthly contribution", "$", 0, 100000, 50],
  ["yieldRate", "Starting yield", "%", 0, 25, 0.1],
  ["dividendGrowth", "Annual dividend growth", "%", -25, 25, 0.1],
  ["priceGrowth", "Annual share price growth", "%", -25, 25, 0.1],
  ["years", "Duration", "years", 1, 50, 1],
  ["target", "Monthly income target", "$", 1, 100000, 1],
];

export function project(settings, drip) {
  const { initial, contribution, yieldRate, dividendGrowth, priceGrowth, years, target } = settings;
  for (const [key, title, , min, max] of inputs) {
    if (!Number.isFinite(settings[key]) || settings[key] < min || settings[key] > max)
      throw new Error(`${title} must be between ${min} and ${max}.`);
  }
  if (!Number.isInteger(years)) throw new Error("Use a whole number of years.");
  let shares = initial,
    reinvested = 0,
    cash = 0;
  let annual = (shares * yieldRate) / 100;
  let reached = annual / 12 >= target ? 0 : null;
  const series = [{ year: 0, annual }];
  let price = 1;
  for (let month = 1; month <= years * 12; month++) {
    const paid = annual / 12;
    price = (1 + priceGrowth / 100) ** (month / 12);
    // Buy at month end. New shares earn their first payment next month.
    if (drip) reinvested += paid;
    else cash += paid;
    shares += (contribution + (drip ? paid : 0)) / price;
    annual = ((shares * yieldRate) / 100) * (1 + dividendGrowth / 100) ** (month / 12);
    if (reached === null && annual / 12 >= target) reached = month;
    if (month % 12 === 0) series.push({ year: month / 12, annual });
    if (!Number.isFinite(annual) || annual > 1e14 || price * shares > 1e14)
      throw new Error("This combination grows beyond the simulator range. Reduce the rates or duration.");
  }
  return {
    series,
    annual,
    monthly: annual / 12,
    value: price * shares,
    cash,
    reinvested,
    reached,
    contributions: initial + years * 12 * contribution,
  };
}
