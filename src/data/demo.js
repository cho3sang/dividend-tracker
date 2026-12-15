// Fixed examples for the offline walkthrough. These are fictional quotes and schedules.
export const DEMO_DATE = "2026-12-15T16:00:00Z";
export const DEMO_FX = { rate: 1.35, updated: DEMO_DATE };
const quarterly = [[1, 4, 7, 10], [2, 5, 8, 11], [3, 6, 9, 12]];

// Symbol, company, currency, unit price, annual payout per share, payment months, shares.
const samples = [
  ["RY.TO", "Royal Bank of Canada", "CAD", 176.8, 6.16, quarterly[1], 65],
  ["ENB.TO", "Enbridge", "CAD", 62.54, 3.77, quarterly[2], 150],
  ["MSFT", "Microsoft", "USD", 425.6, 3.32, quarterly[2], 14],
  ["TD.TO", "TD Bank Group", "CAD", 92.15, 4.2, quarterly[0], 75],
  ["AAPL", "Apple", "USD", 218.5, 1.04, quarterly[1], 20],
  ["BNS.TO", "Bank of Nova Scotia", "CAD", 76.48, 4.24, quarterly[0], 60],
  ["KO", "Coca-Cola", "USD", 65.25, 2.04, [4, 7, 10, 12], 45],
  ["XEQT.TO", "iShares Core Equity ETF", "CAD", 34.9, 0.76, quarterly[2], 100],
  ["JNJ", "Johnson & Johnson", "USD", 161.3, 5.2, quarterly[2], 12],
  ["VFV.TO", "Vanguard S&P 500 ETF", "CAD", 145.25, 1.5, quarterly[0], 15],
  ["BCE.TO", "BCE", "CAD", 33.8, 1.75, quarterly[0], 0],
  ["PFE", "Pfizer", "USD", 28.4, 1.72, quarterly[2], 0],
  ["O", "Realty Income", "USD", 57.25, 3.15, [1,2,3,4,5,6,7,8,9,10,11,12], 0],
  ["BMO.TO", "Bank of Montreal", "CAD", 135.43, 6.2, quarterly[1], 0],
];

export const catalogue = samples.map(([symbol, name, currency, price, dividendRate, months, shares], index) => {
  // Past issuer events demonstrate the calendar. No personal cash receipts are inferred.
  const history = months.map(month => {
    const day = 8 + (index * 5) % 19;
    const date = new Date(Date.UTC(2026, month - 1, day));
    if (date.getUTCDay() === 6) date.setUTCDate(day - 1);
    if (date.getUTCDay() === 0) date.setUTCDate(day - 2);
    const payDate = date.toISOString().slice(0, 10);
    date.setUTCDate(date.getUTCDate() - 7);
    return { payDate, exDate: date.toISOString().slice(0, 10), amount: dividendRate / months.length };
  }).filter(event => event.payDate <= DEMO_DATE.slice(0, 10));
  return { symbol, name, currency, price, dividendRate, months, shares, history,
    updated: DEMO_DATE, source: "sample" };
});

export const initialDemo = catalogue.filter(stock => stock.shares > 0);
