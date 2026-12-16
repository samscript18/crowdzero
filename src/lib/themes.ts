import type { Asset, PricePoint, Correlation } from "./types";
const groups: Record<string, string[]> = {
  "AI & semiconductors": [
    "NVDA",
    "AMD",
    "MSFT",
    "SMH",
    "SOXX",
    "TAO",
    "RENDER",
    "RNDR",
    "FET",
    "GOOGL",
    "AVGO",
    "TSM",
  ],
  "Bitcoin ecosystem": ["BTC", "WBTC", "MSTR", "COIN", "MARA", "RIOT"],
  "Layer 1 networks": [
    "ETH",
    "SOL",
    "AVAX",
    "SUI",
    "APT",
    "ADA",
    "NEAR",
    "DOT",
    "SEI",
  ],
  DeFi: ["AAVE", "UNI", "MKR", "CRV", "LDO", "PENDLE", "HYPE", "ENA"],
  Memecoins: ["DOGE", "SHIB", "PEPE", "WIF", "BONK", "TRUMP", "FLOKI"],
  "Gold & precious metals": [
    "GOLD",
    "XAU",
    "XAUUSD",
    "GLD",
    "SLV",
    "SILVER",
    "XAGUSD",
  ],
  Energy: ["OIL", "WTI", "BRENT", "XOM", "CVX", "CL", "USO"],
  "Dollar & rates": [
    "DXY",
    "USD",
    "EURUSD",
    "GBPUSD",
    "USDJPY",
    "TLT",
    "IEF",
    "US10Y",
    "TNX",
  ],
  "Broad equities": ["SPX", "SPY", "QQQ", "NDX", "DJI", "IWM", "ES", "NQ"],
};
export function themeFor(asset: Asset) {
  return (
    asset.theme ??
    Object.entries(
      classGroups[asset.resolvedAssetClass] ??
        groupsForClass(asset.resolvedAssetClass),
    ).find(([, symbols]) =>
      symbols.includes(asset.symbol.toUpperCase()),
    )?.[0] ??
    `Unclassified · ${asset.resolvedAssetClass}`
  );
}
const classGroups: Record<string, Record<string, string[]>> = {
  crypto: {
    "Bitcoin ecosystem": ["BTC", "WBTC", "BCH", "STX", "ORDI"],
    "Layer 1 networks": [
      "ETH",
      "SOL",
      "AVAX",
      "SUI",
      "APT",
      "ADA",
      "NEAR",
      "DOT",
      "SEI",
      "ATOM",
      "TON",
      "TRX",
      "HBAR",
      "ICP",
      "ALGO",
      "XRP",
      "LTC",
    ],
    "Layer 2 networks": ["ARB", "OP", "STRK", "ZK", "MNT", "POL", "MATIC"],
    "AI & semiconductors": [
      "TAO",
      "RENDER",
      "RNDR",
      "FET",
      "AKT",
      "VIRTUAL",
      "GRASS",
    ],
    DeFi: [
      "AAVE",
      "UNI",
      "MKR",
      "SKY",
      "CRV",
      "LDO",
      "PENDLE",
      "HYPE",
      "ENA",
      "ONDO",
      "SNX",
      "COMP",
      "DYDX",
      "JUP",
    ],
    Memecoins: [
      "DOGE",
      "SHIB",
      "PEPE",
      "WIF",
      "BONK",
      "TRUMP",
      "FLOKI",
      "FARTCOIN",
      "POPCAT",
    ],
    "Exchange tokens": ["BNB", "OKB", "CRO", "LEO"],
    "Gold & precious metals": ["PAXG", "XAUT"],
  },
  stocks: {
    "AI & semiconductors": [
      "NVDA",
      "AMD",
      "MSFT",
      "GOOGL",
      "GOOG",
      "AVGO",
      "TSM",
      "MU",
      "ARM",
      "ASML",
      "AMAT",
      "LRCX",
      "KLAC",
      "SMH",
      "SOXX",
      "SMCI",
      "MRVL",
      "QCOM",
      "INTC",
    ],
    "Bitcoin ecosystem": [
      "MSTR",
      "COIN",
      "MARA",
      "RIOT",
      "CLSK",
      "IREN",
      "CIFR",
      "HUT",
    ],
    "Cloud & enterprise software": [
      "CRM",
      "ORCL",
      "NOW",
      "ADBE",
      "SNOW",
      "DDOG",
      "NET",
      "CRWD",
      "ZS",
      "PANW",
      "PLTR",
    ],
    "Consumer technology": [
      "AAPL",
      "AMZN",
      "META",
      "NFLX",
      "SPOT",
      "SHOP",
      "UBER",
      "ABNB",
    ],
    "Electric vehicles": ["TSLA", "RIVN", "LCID", "NIO", "XPEV", "LI"],
    Energy: ["XOM", "CVX", "OXY", "COP", "SLB", "EOG", "XLE", "USO"],
    "Financial services": [
      "JPM",
      "BAC",
      "WFC",
      "GS",
      "MS",
      "C",
      "SCHW",
      "BLK",
      "V",
      "MA",
      "PYPL",
      "HOOD",
      "SOFI",
      "XLF",
    ],
    Healthcare: [
      "LLY",
      "JNJ",
      "UNH",
      "ABBV",
      "PFE",
      "MRK",
      "TMO",
      "AMGN",
      "BMY",
      "XLV",
    ],
    "Aerospace & defense": ["LMT", "NOC", "RTX", "GD", "BA", "ITA"],
    "Consumer staples": ["WMT", "COST", "PG", "KO", "PEP", "XLP"],
    "Gold & precious metals": ["GLD", "SLV", "GDX", "GOLD", "NEM", "AEM"],
    "Broad equities": [
      "SPY",
      "VOO",
      "IVV",
      "QQQ",
      "IWM",
      "DIA",
      "VTI",
      "TQQQ",
      "SQQQ",
    ],
    "Dollar & rates": ["TLT", "IEF", "SHY", "UUP"],
  },
};
function groupsForClass(assetClass: string): Record<string, string[]> {
  if (assetClass === "indices")
    return { "Broad equities": groups["Broad equities"] };
  if (assetClass === "commodities")
    return {
      Energy: groups.Energy,
      "Gold & precious metals": groups["Gold & precious metals"],
    };
  if (assetClass === "fx")
    return {
      "Dollar & rates": groups["Dollar & rates"],
      "Gold & precious metals": ["XAUUSD", "XAGUSD"],
    };
  return {};
}
export function pearson(a: number[], b: number[]) {
  if (a.length < 2 || a.length !== b.length) return null;
  const ma = a.reduce((s, x) => s + x, 0) / a.length,
    mb = b.reduce((s, x) => s + x, 0) / b.length;
  let ab = 0,
    aa = 0,
    bb = 0;
  for (let i = 0; i < a.length; i++) {
    ab += (a[i] - ma) * (b[i] - mb);
    aa += (a[i] - ma) ** 2;
    bb += (b[i] - mb) ** 2;
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : null;
}
export function correlations(
  prices: PricePoint[],
  now = Date.now(),
  options?: { days: number; minimum: number },
): Correlation[] {
  const maps = new Map<number, Map<string, number>>();
  for (const p of prices) {
    if (
      !Number.isFinite(p.close) ||
      p.close <= 0 ||
      Date.parse(p.date) > now ||
      Date.parse(p.date) < now - (options ? options.days + 7 : 92) * 86400000
    )
      continue;
    if (!maps.has(p.assetId)) maps.set(p.assetId, new Map());
    maps.get(p.assetId)!.set(p.date.slice(0, 10), p.close);
  }
  const returns = new Map<number, Map<string, number>>();
  for (const [id, map] of maps) {
    const dates = [...map.keys()].sort(),
      r = new Map<string, number>();
    for (let i = 1; i < dates.length; i++) {
      if (options && Date.parse(dates[i]) < now - options.days * 86400000)
        continue;
      r.set(
        `${dates[i - 1]}:${dates[i]}`,
        Math.log(map.get(dates[i])! / map.get(dates[i - 1])!),
      );
    }
    returns.set(id, r);
  }
  const out: Correlation[] = [];
  const ids = [...returns.keys()];
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++) {
      const a = returns.get(ids[i])!,
        b = returns.get(ids[j])!,
        dates = [...a.keys()].filter((d) => b.has(d));
      if (dates.length < (options?.minimum ?? 30)) continue;
      const value = pearson(
        dates.map((d) => a.get(d)!),
        dates.map((d) => b.get(d)!),
      );
      if (value !== null)
        out.push({ a: ids[i], b: ids[j], value, samples: dates.length });
    }
  return out.sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
}
