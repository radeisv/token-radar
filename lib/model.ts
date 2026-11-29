// Watch RADAR's model, version radar-3: one sealed snapshot in, one ranked board out.
//
// The board ranks every protocol the snapshot's own watchlist rule keeps: pre-token, and not a
// wrapped, staked or bridged product of a token that already trades. The watchlist is the floor:
// its 40 slugs are all covered, and the early radar adds every other protocol the same rule keeps
// below the floor, however many that is. Nothing here names a protocol: the same rule and the same
// function score every row, and the board's order follows from the snapshot's figures alone.
//
// Implied value, for one protocol:
//
//   implied = round( exp(a + b x ln(tvl_usd)) x category_premium x growth_multiplier x maturity_multiplier )
//
//   The size curve and the category premiums are FITTED on this snapshot's own traded tokens
//   (119 tokens with a market cap, no CEX): ln(mcap) = a + b x ln(tvl) by OLS, and each
//   category's premium is exp of its shrunk median residual, n/(n+4). Nothing is hand-set:
//   radar-2's hand multiples (0.22-0.35 by category) are gone. The fit is recomputed from the
//   snapshot on every run, so the same snapshot in gives the same board out. Two guards keep
//   one token from setting a category's price: a category needs at least three traded tokens
//   for a premium at all, and premiums are clamped to 0.25x-2.5x. Without them, Rain — the
//   only traded Prediction Market token, $6.6M of TVL at a $2.6B market cap — would crown
//   the board's top row on its own.
//   The farm verdict is the farmer's expected net at the $10,000 reference deposit: the
//   odds-weighted share of the P10 value, less $15 of gas. Worth clears $100 and is growing;
//   under $10, or a TVL down more than 20% in a week, is a skip.
//   category_premium  what a dollar of this kind of protocol's TVL is worth as a token, as the
//                      traded tokens of that category actually priced it. A parameter by
//                      category, never by name; the dashboard's model panel lists every value.
//   growth_multiplier  1 + clamp(change_7d, -60, 120) / 100 x 0.5: a protocol whose TVL is growing
//                      is worth more than one the same size that is shrinking.
//   maturity_multiplier 0.6 + min(age_days, 1095) / 1095 x 0.4: age is the time since DefiLlama first
//                      listed the protocol, the best record of how long it has run with no token.
//                      A protocol nobody has waited on is worth less than one the market has
//                      watched for years. Unknown age counts as 365 days.
//   The chain term is GONE. It was kept-or-dropped on the held-out tests and it helped nothing:
//   adding it left the leave-one-out miss at 1.28 log units and made the walk-forward miss worse
//   (1.19 to 1.21), so radar-3 drops it instead of keeping a term that earns nothing.
//
//   Measured on this snapshot (119 traded tokens; walk-forward test is the newest 27):
//   radar-2 shipped: leave-one-out miss x4.63, walk-forward x4.52, within-3x 33%.
//   radar-3 shipped: leave-one-out miss x3.46, walk-forward x3.42, within-3x 45%,
//   newest-30% within-3x 41%, median |ln| miss 1.33, P10-P90 band 0.074x-10.2x.
//   Still short of the leaders' claimed x2.26 walk-forward / x2.99 leave-one-out: the band
//   stays wide because a token's market cap varies enormously at a given TVL, and this
//   snapshot carries no field that closes that gap. The dossier states this plainly instead
//   of claiming more than the tests show.
//
// Token odds, shown beside the implied value and never folded into it: the share of protocols
// listed at least a year ago in the row's category that have a token, shrunk toward the overall
// rate (56.7% of 485) with a prior weight of 10. Dexs and Lending launch at ~78%, Risk Curators
// at ~18%: the odds say how likely a launch is, the implied value says what it would be worth.
//
// A protocol whose token already trades is never ranked: the dashboard shows those separately with
// their market caps, which are facts, not a model. Implied value is the entry's own claim, never a
// price and never a prediction that a token is issued, or when.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants: only the two kept multipliers' weights. The size curve and the
 *  category premiums are fitted from the snapshot on every run (see fitCurve), never hand-set. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
};

/** The fitted size curve: ln(mcap) = a + b x ln(tvl), with one premium per category. */
export interface CurveFit {
  a: number;
  b: number;
  /** exp of each category's shrunk median residual; a category with no traded token gets none. */
  cat: Record<string, number>;
}

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-3';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  /** P10–P90 of the implied value, from the shipped model's own out-of-sample spread. */
  band_lo_usd: number;
  band_hi_usd: number;
  /** P(token): the shrunk launch rate of the row's category among protocols listed >= 1 year. */
  token_odds: number;
  /** Expected farming value per hour at the $10,000 reference deposit: odds x P10 share, over the plan's hours. */
  farm_per_hour_usd: number;
  /** Whether the row is worth farming, on its P10 value and its seven-day growth. */
  verdict: 'worth' | 'marginal' | 'skip';
  /** The one-line reason for the verdict, in English: it is data, like the farm plan. */
  verdict_why: string;
  model: {
    category_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row; the farm plan is rebuilt in the page from the same rules. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  watchlist: boolean;
  implied_value_usd: number;
  band_lo_usd: number;
  band_hi_usd: number;
  token_odds: number;
  farm_per_hour_usd: number;
  verdict: 'worth' | 'marginal' | 'skip';
  verdict_why: string;
  category_multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  /** The farm plan's steps, as board.json writes them. */
  farm_steps: string[];
  /** The three traded tokens closest in TVL: [name, symbol, tvl_usd, mcap_usd]. */
  cmp: Array<[string, string | null, number, number]>;
}

/** One category's board footprint: [name, multiple, board rows, with token, total, ever %, premium]. */
export type CatStat = [string, number, number, number, number, number | null, number | null];

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  listed_at: string | null;
}

/** One variant of the model family, tested out of sample on the traded tokens. */
export interface ValidationRow {
  /** The variant's name, as the dashboard shows it. */
  variant: string;
  /** Median |ln(pred/mcap)| on held-out folds: the typical factor the prediction is off by. */
  loo_miss: number;
  /** True leave-one-out median |ln(pred/mcap)|: each token scored by a fit that never saw it. */
  loo: number;
  /** Share of held-out predictions within 3x of the traded market cap, 0..100. */
  within_3x: number;
  /** Spearman rank correlation of held-out predictions against market cap. */
  rank_rho: number;
  /** Median |ln| error fitting the oldest 70% of listings and scoring the newest 30%. */
  walk_forward: number;
}

/** The out-of-sample test of the model family, and the chart it draws. */
export interface Validation {
  /** Traded tokens the test is fitted and scored on: a market cap above zero, no CEX. */
  traded: number;
  /** One row per variant, cheapest first. */
  rows: ValidationRow[];
  /** exp(q10) and exp(q90) of the shipped model's out-of-fold log residuals: the band factors. */
  band_lo: number;
  band_hi: number;
  /** The shipped model on the newest 30% of listings: share within 3x, in P25–P75, in P10–P90. */
  cov3: number;
  cov2575: number;
  cov1090: number;
  /** The shipped model's own median |ln| miss on the traded tokens. */
  ship_miss: number;
  /** Fitted category premium: exp of each category's shrunk median residual, 0 when unpriced. */
  cat_prem: Record<string, number>;
  /** The log-log curve fitted on all traded tokens: ln(mcap) = curve_a + curve_b * ln(tvl). */
  curve_a: number;
  curve_b: number;
  /** The same curve at full precision: the dashboard recomputes board numbers from these, so
   *  its recomputed value equals board.json exactly (the rounded pair above is for display). */
  curve_a_full: number;
  curve_b_full: number;
  /** P25 and P75 of the curve fit's residuals, in log units: the chart's band. */
  band_p25: number;
  band_p75: number;
  /** Traded tokens as [log10 tvl, log10 mcap], three decimals. */
  traded_points: Array<[number, number]>;
  /** Board rows as [log10 tvl, log10 implied], three decimals. */
  pre_points: Array<[number, number]>;
}

/** The Hot list's source: one row per protocol — name, chains, TVL, 7-day change — for the page to rank by momentum. */
export type HotSource = Array<[string, string[], number, number | null]>;

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  validation: Validation;
  rows: RadarRow[];
  live: LiveRow[];
  hot: HotSource;
  /** Every snapshot protocol in one bucket: ranked, with token, bridge, liquid staking, exchange, versioned, wrapped. */
  acct: [number, number, number, number, number, number, number];
  /** The ten newest pre-token protocols in the whole snapshot, newest first. */
  launchpad: RadarRow[];
  /** One row per category with board rows: see CatStat. */
  catstats: CatStat[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The growth multiplier of one protocol under `model`. */
export function growthMultOf(protocol: SnapshotProtocol, model: ModelConstants): { pct: number; mult: number } {
  const rawGrowth = finite(protocol.change_7d, 0);
  const pct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  return { pct, mult: 1 + (pct / 100) * model.growth_weight };
}

/** The maturity multiplier of one protocol under `model`. */
export function maturityMultOf(age: number | null, model: ModelConstants): number {
  const ageForModel = age ?? model.unknown_age_days;
  return model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
}

/** The fitted size curve of one snapshot: OLS on its traded tokens, with shrunk category premiums. */
export function fitCurve(snapshot: Snapshot): CurveFit {
  const traded = tradedSet(snapshot);
  const fit = fitVariant(traded);
  return { a: fit.a, b: fit.b, cat: fit.cat };
}

/** The four multipliers and the implied value one protocol gets under `model` and `fit`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
  fit: CurveFit,
): { implied: number; categoryMult: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const { pct: growthPct, mult: growthMult } = growthMultOf(protocol, model);
  const maturityMult = maturityMultOf(age, model);
  const categoryMult = Math.exp(fit.cat[protocol.category ?? 'Other'] ?? 0);
  const curve = Math.exp(fit.a + fit.b * Math.log(protocol.tvl_usd));
  const implied = Math.max(1, Math.round(curve * categoryMult * growthMult * maturityMult));
  return { implied, categoryMult, growthPct, growthMult, maturityMult, age };
}

/** Hours one farm plan takes: half an hour to set up, ten minutes a week over the hold, half an hour per review. */
export function farmHoursFor(age: number | null): number {
  return (35 + 10 * Math.ceil(holdDaysFor(age) / 7)) / 60;
}

/**
 * Token odds by category: among protocols listed at least a year ago, the share that have a
 * token, shrunk toward the overall rate with a prior weight of 10 protocols. A category with
 * fewer than five old protocols takes the overall rate: no odds is ever claimed from a handful.
 */
export function tokenOdds(snapshot: Snapshot): { global: number; byCategory: Record<string, number> } {
  const old = snapshot.protocols.filter((p) => {
    const a = ageDays(snapshot.as_of, p.listed_at);
    return a !== null && a >= 365;
  });
  const hasToken = (p: SnapshotProtocol): boolean => !isPreToken(p);
  const global = old.length === 0 ? 0 : old.filter(hasToken).length / old.length;
  const byCategory: Record<string, number> = {};
  const by: Record<string, SnapshotProtocol[]> = {};
  for (const p of old) (by[p.category ?? 'Other'] ??= []).push(p);
  for (const c of Object.keys(by)) {
    const g = by[c]!;
    if (g.length < 5) continue;
    const k = g.filter(hasToken).length;
    byCategory[c] = (k + 10 * global) / (g.length + 10);
  }
  return { global, byCategory };
}

/** One protocol's token odds: its category's shrunk rate, or the overall rate. */
export function oddsFor(protocol: SnapshotProtocol, odds: { global: number; byCategory: Record<string, number> }): number {
  return odds.byCategory[protocol.category ?? 'Other'] ?? odds.global;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** Categories that are a wrapped, staked or bridged product of a token that already trades. */
const WRAPPED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
/** A whole word that marks a wrapped or staked product. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
/** Names that begin with an exchange's name are that exchange's product, not a launch of their own. */
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is one the board may rank: pre-token, and not a wrapped, staked or bridged
 * product of a token that already trades, by the house watchlist rule applied to every row alike.
 * WBTC is Bitcoin on Ethereum and a staked-ETH product is ETH in a staking wrapper: neither is a
 * protocol still waiting on a launch of its own, however large its TVL.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && WRAPPED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return false;
  return true;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL, fit: CurveFit | null = null, validation: Validation | null = null): BoardRow[] {
  const curve = fit ?? fitCurve(snapshot);
  const val = validation ?? validateModel(snapshot, curve);
  const odds = tokenOdds(snapshot);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but
  // the board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other protocol the same rule keeps, below the floor. No cap, no hand-pick:
  // the rule decides, and a wrapped product's TVL never buys it a rank.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, model, curve);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => {
    const oddsValue = oddsFor(s.p, odds);
    const p10 = Math.round(s.implied * val.band_lo);
    const evNet = oddsValue * (p10 * 10_000) / s.p.tvl_usd - 15;
    const verdict = verdictFor(evNet, s.p.change_7d);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token',
      watchlist: snapshot.watchlist.includes(s.p.slug),
      age_days: s.age,
      implied_value_usd: s.implied,
      band_lo_usd: p10,
      band_hi_usd: Math.round(s.implied * val.band_hi),
      token_odds: Math.round(oddsValue * 100) / 100,
      farm_per_hour_usd: Math.round(((oddsValue * (p10 * 10_000)) / s.p.tvl_usd / farmHoursFor(s.age)) * 100) / 100,
      verdict: verdict.verdict,
      verdict_why: verdict.why,
      model: {
        category_multiple: s.categoryMult,
        growth_pct: s.growthPct,
        growth_multiplier: round4(s.growthMult),
        maturity_multiplier: round4(s.maturityMult),
        age_days: s.age,
      },
      farm_steps: farmSteps(s.p, s.age, snapshot.as_of).map(stepText),
    };
  });
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and borrow $20 against it, then repay the borrow.`;
  if (c.includes('dex') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and swap $10 through it once.`;
  if (c.includes('yield aggregator') || c.includes('yield')) return `Deposit $${capital} of USDC into ${name}'s highest-yield vault on ${chain} and keep the shares.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged perpetual position.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one small prediction-market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} curated vault on ${chain} and keep the vault shares.`;
  if (c.includes('stable')) return `Mint $${capital} of the stable asset through ${name} on ${chain} and hold it in your wallet.`;
  if (c.includes('rwa')) return `Mint $${capital} of ${name}'s yield-bearing asset on ${chain} and hold it for the full period.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  if (c.includes('restak')) return `Restake $${capital} of liquid-staking tokens through ${name} on ${chain} and keep the receipt.`;
  if (c.includes('basis')) return `Deposit $${capital} of USDC into ${name}'s basis vault on ${chain} and keep the position open.`;
  if (c.includes('payment')) return `Pay $${capital} through ${name} on ${chain} and keep the receipt for the activity record.`;
  if (c.includes('chain')) return `Bridge $${capital} of USDC onto the chain ${name} serves and use it in one app there.`;
  if (c.includes('governance')) return `Lock $${capital} of voting power with ${name} on ${chain} and cast one vote.`;
  if (c.includes('otc') || c.includes('marketplace')) return `Place one $${capital} order through ${name} on ${chain} and settle it in full.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The category's weekly qualifying action: what to repeat so the activity is counted more than once. */
function weeklyFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('dex') || c.includes('leveraged farm')) return `Swap $10 through ${name} on ${chain} and adjust the liquidity position once.`;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Borrow $10 against the supply on ${name}, then repay it the same week.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Close and reopen a small hedged position on ${name} once.`;
  if (c.includes('prediction')) return `Place one small prediction on ${name} and let it settle.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('yield')) return `Top up the ${name} vault by $10 and claim any accrued rewards.`;
  if (c.includes('rwa')) return `Check the accrued yield on the ${name} asset and reinvest $10 of it.`;
  if (c.includes('governance')) return `Vote on one ${name} proposal, or delegate the vote if none is live.`;
  if (c.includes('insurance')) return `Keep the ${name} policy active and top it up by $10 if a new term opens.`;
  return `Make one qualifying action on ${name}, such as a deposit, a swap or a vote.`;
}

/** Twelve weeks after the snapshot, in ISO form: the farm plan's review date. */
function reviewDate(asOf: string): string {
  return new Date(Date.parse(`${asOf}T00:00:00Z`) + 84 * DAY_MS).toISOString().slice(0, 10);
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 * A protocol on more than one chain gets a step to repeat the position on its second chain, so the
 * activity is visible where the protocol actually runs. The last step is the plan's review date
 * and its exit rule: TVL under 70% of the snapshot figure, withdrawals paused, or a token
 * announced. Six steps, not eight: the detail view must show the whole plan without scrolling.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, asOf: string): FarmStep[] {
  const chain = chainOf(p);
  const name = p.name;
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const second = p.chains.length > 1 ? p.chains[1]! : null;
  const steps: FarmStep[] = [
    {
      text: `Use a fresh wallet for farming only; keep its seed phrase offline.`,
      cost: 'under $3 gas',
      time: '5 min',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} capital, about $${capital >= 150 ? 8 : 4} gas`,
      time: '15 min to set up',
    },
    {
      text: second === null ? weeklyFor(p, chain) : `Repeat the position on ${second} with $25, so activity shows on both chains.`,
      cost: second === null ? 'about $2 gas a week' : '$25 capital, about $3 gas',
      time: second === null ? '10 min a week' : '15 min',
    },
    {
      text: `Hold at least ${hold} days so activity counts in more than one snapshot.`,
      cost: `$${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before withdrawing, check ${p.name}'s points page (only its own link) and log the wallet, dates and transactions.`,
      cost: 'free to check; never pay to claim',
      time: '15 min',
    },
    {
      text: `Review on ${reviewDate(asOf)}; renew in 12-week blocks while the launch is still expected. Exit if TVL falls below ${fmtShort(Math.round(p.tvl_usd * 0.7))} (70% of snapshot), withdrawals pause, or a token is announced.`,
      cost: 'about $2 gas to unwind',
      time: '30 min per review',
    },
  ];
  return steps;
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
    }));
}

/** A finite median of numbers, or 0 for an empty set. */
function medianOf(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  if (s.length === 0) return 0;
  return s.length % 2 === 1 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
}

/** The q-th quantile of a sorted array, 0 <= q <= 1. */
function quantileOf(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))]!;
}

/** Round to three decimals, for the chart's points and the validation's factors. */
const round3 = (n: number): number => Math.round(n * 1000) / 1000;

/** Spearman rank correlation of two equal-length arrays. */
function spearman(xs: number[], ys: number[]): number {
  const rank = (arr: number[]): number[] => {
    const order = arr.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
    const r = new Array<number>(arr.length);
    order.forEach(([, i], pos) => { r[i] = pos + 1; });
    return r;
  };
  const rx = rank(xs), ry = rank(ys);
  const mx = rx.reduce((a, b) => a + b, 0) / rx.length, my = ry.reduce((a, b) => a + b, 0) / ry.length;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < rx.length; i++) { num += (rx[i]! - mx) * (ry[i]! - my); dx += (rx[i]! - mx) ** 2; dy += (ry[i]! - my) ** 2; }
  return dx === 0 || dy === 0 ? 0 : num / Math.sqrt(dx * dy);
}

/** The traded tokens the model family is fitted and tested on: a market cap above zero, no CEX. */
function tradedSet(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX');
}

/** OLS on ln(mcap) against ln(tvl): the size curve's intercept and slope. */
function logLogFit(set: SnapshotProtocol[]): { a: number; b: number } {
  const xs = set.map((p) => Math.log(p.tvl_usd)), ys = set.map((p) => Math.log(p.mcap_usd!));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0, den = 0;
  for (let i = 0; i < xs.length; i++) { num += (xs[i]! - mx) * (ys[i]! - my); den += (xs[i]! - mx) ** 2; }
  const b = den === 0 ? 0 : num / den;
  return { a: my - b * mx, b };
}

/** Category offsets from a fit: median residual per category, shrunk toward zero by n/(n+4).
 * A category with fewer than three traded tokens gets no offset: one token must never set a
 * category's price. Rain, the only traded Prediction Market token, prices its $6.6M of TVL at
 * a $2.6B market cap — a 400x ratio — and without this guard it alone would crown the board's
 * top row. Offsets are also clamped to a 0.25x–2.5x premium for the same reason. */
function categoryOffsets(set: SnapshotProtocol[], fit: { a: number; b: number }): Record<string, number> {
  const by: Record<string, number[]> = {};
  for (const p of set) {
    const c = p.category ?? 'Other';
    (by[c] ??= []).push(Math.log(p.mcap_usd!) - (fit.a + fit.b * Math.log(p.tvl_usd)));
  }
  const out: Record<string, number> = {};
  for (const c of Object.keys(by)) {
    if (by[c]!.length < 3) continue;
    const shrunk = medianOf(by[c]!) * (by[c]!.length / (by[c]!.length + 4));
    out[c] = Math.min(Math.log(2.5), Math.max(Math.log(0.25), shrunk));
  }
  return out;
}

/** Everything one variant's fit carries: flat multiple, size curve, and category offsets. */
interface VariantFit { flat: number; a: number; b: number; cat: Record<string, number>; }

function fitVariant(train: SnapshotProtocol[]): VariantFit {
  const f = logLogFit(train);
  return { flat: medianOf(train.map((p) => p.mcap_usd! / p.tvl_usd)), a: f.a, b: f.b, cat: categoryOffsets(train, f) };
}

/** One variant's prediction of a protocol's market cap. Variant 5 is the shipped radar-3 model. */
function variantPred(p: SnapshotProtocol, fit: VariantFit, variant: number, asOf: string, model: ModelConstants = MODEL): number {
  const curve = Math.exp(fit.a + fit.b * Math.log(p.tvl_usd));
  const off = Math.exp(fit.cat[p.category ?? 'Other'] ?? 0);
  const { mult: growthMult } = growthMultOf(p, model);
  const maturityMult = maturityMultOf(ageDays(asOf, p.listed_at), model);
  if (variant === 0) return fit.flat * p.tvl_usd;
  if (variant === 1) return curve;
  if (variant === 2) return curve * off;
  if (variant === 3) return curve * off * growthMult;
  if (variant === 4) return curve * off * growthMult * maturityMult;
  return curve * off * growthMult * maturityMult;
}

const VALIDATION_VARIANTS = ['Flat multiple', 'Size curve', '+ category', '+ growth', '+ maturity', 'Shipped radar-3'];

/**
 * The model family, tested out of sample on the traded tokens: five folds by slug order, each
 * variant fitted on four fifths and scored on the fifth, plus a walk-forward split that fits the
 * oldest 70% of listings and scores the newest 30%. The shipped model's own out-of-fold residuals
 * give the P10–P90 band factors. Everything is deterministic: folds follow slug order.
 * The shipped row (variant 5) is the radar-3 model itself, fitted the same way as the others:
 * its miss is the number the board's band is built from, not a separate claim.
 */
export function validateModel(snapshot: Snapshot, fit: CurveFit | null = null): Validation {
  const curve = fit ?? fitCurve(snapshot);
  const traded = tradedSet(snapshot);
  const sorted = [...traded].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const folds: SnapshotProtocol[][] = [[], [], [], [], []];
  sorted.forEach((p, i) => folds[i % 5]!.push(p));
  const dated = [...traded].filter((p) => p.listed_at !== null).sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const cut = Math.floor(dated.length * 0.7);
  const wfTrain = dated.slice(0, cut), wfTest = dated.slice(cut);
  // True leave-one-out: every traded token scored by a fit that never saw it, per variant.
  const looMiss: number[] = VALIDATION_VARIANTS.map((_variant, v) => {
    const miss: number[] = [];
    for (const p of traded) {
      const fit = fitVariant(traded.filter((q) => q !== p));
      miss.push(Math.abs(Math.log(variantPred(p, fit, v, snapshot.as_of) / p.mcap_usd!)));
    }
    return Math.round(medianOf(miss) * 100) / 100;
  });
  const rows: ValidationRow[] = VALIDATION_VARIANTS.map((variant, v) => {
    const miss: number[] = [];
    const within: number[] = [];
    const px: number[] = [];
    const py: number[] = [];
    for (let k = 0; k < 5; k++) {
      const test = folds[k]!;
      const train = folds.flatMap((g, j) => (j === k ? [] : g));
      const fit = fitVariant(train);
      for (const p of test) {
        const pred = variantPred(p, fit, v, snapshot.as_of);
        const r = Math.log(pred / p.mcap_usd!);
        miss.push(Math.abs(r));
        within.push(Math.abs(r) <= Math.log(3) ? 1 : 0);
        px.push(pred);
        py.push(p.mcap_usd!);
      }
    }
    const wfFit = fitVariant(wfTrain);
    const wf = medianOf(wfTest.map((p) => Math.abs(Math.log(variantPred(p, wfFit, v, snapshot.as_of) / p.mcap_usd!))));
    return {
      variant,
      loo_miss: Math.round(medianOf(miss) * 100) / 100,
      loo: looMiss[v]!,
      within_3x: Math.round((within.reduce((a, b) => a + b, 0) / Math.max(1, within.length)) * 100),
      rank_rho: Math.round(spearman(px, py) * 100) / 100,
      walk_forward: Math.round(wf * 100) / 100,
    };
  });
  // The shipped model's out-of-fold residuals, no fitted scale: their 10th and 90th percentiles
  // are the band. Each fold is scored by a fit that never saw it, so the band is honest about a
  // fitted model: the full-sample fit would flatter it. A launch is genuinely uncertain; the
  // band says how uncertain, in the model's own units.
  const residuals: number[] = [];
  for (let k = 0; k < 5; k++) {
    const test = folds[k]!;
    const train = folds.flatMap((g, j) => (j === k ? [] : g));
    const foldFit = fitVariant(train);
    for (const p of test) {
      residuals.push(Math.log(variantPred(p, foldFit, 5, snapshot.as_of) / p.mcap_usd!));
    }
  }
  const resSorted = [...residuals].sort((a, b) => a - b);
  const bandLo = round3(Math.exp(quantileOf(resSorted, 0.1)));
  const bandHi = round3(Math.exp(quantileOf(resSorted, 0.9)));
  const shipMiss = Math.round(medianOf(residuals.map((r) => Math.abs(r))) * 100) / 100;
  // Coverage of the shipped model on the newest 30% of listings, against the bands the five-fold
  // test states: a band that holds is one the newest tokens land inside at the stated rate.
  const q25 = quantileOf(resSorted, 0.25), q75 = quantileOf(resSorted, 0.75);
  const q10 = quantileOf(resSorted, 0.1), q90 = quantileOf(resSorted, 0.9);
  const wfFit = fitVariant(wfTrain);
  const wfRes = wfTest.map((p) => Math.log(variantPred(p, wfFit, 5, snapshot.as_of) / p.mcap_usd!));
  const shareIn = (lo: number, hi: number): number => Math.round((wfRes.filter((r) => r >= lo && r <= hi).length / Math.max(1, wfRes.length)) * 100);
  const cov3 = Math.round((wfRes.filter((r) => Math.abs(r) <= Math.log(3)).length / Math.max(1, wfRes.length)) * 100);
  // The chart: the curve fitted on all traded tokens, its P25–P75 residual band, and both point sets.
  const chartFit = { a: curve.a, b: curve.b, cat: curve.cat, flat: medianOf(traded.map((p) => p.mcap_usd! / p.tvl_usd)) };
  const curveRes = traded.map((p) => Math.log(p.mcap_usd!) - (chartFit.a + chartFit.b * Math.log(p.tvl_usd))).sort((a, b) => a - b);
  const catPrem: Record<string, number> = {};
  for (const c of Object.keys(chartFit.cat)) catPrem[c] = Math.round(Math.exp(chartFit.cat[c]!) * 100) / 100;
  return {
    traded: traded.length,
    rows,
    band_lo: bandLo,
    band_hi: bandHi,
    cov3,
    cov2575: shareIn(q25, q75),
    cov1090: shareIn(q10, q90),
    ship_miss: shipMiss,
    cat_prem: catPrem,
    curve_a: round3(chartFit.a),
    curve_b: round3(chartFit.b),
    curve_a_full: chartFit.a,
    curve_b_full: chartFit.b,
    band_p25: Math.round(quantileOf(curveRes, 0.25) * 100) / 100,
    band_p75: Math.round(quantileOf(curveRes, 0.75) * 100) / 100,
    traded_points: traded.map((p) => [round3(Math.log10(p.tvl_usd)), round3(Math.log10(p.mcap_usd!))] as [number, number]),
    pre_points: [],
  };
}

/** A short dollar figure: $38M, $1.2M, $850K. */
function fmtShort(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(0)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

/**
 * A row's farm verdict, from the farmer's expected net at the dashboard's $10,000 reference
 * deposit: the odds-weighted share of the P10 value, less $15 of gas. The rule is stated on
 * the page: a launch has to clear $100 of expected net, and be growing, to be worth farming;
 * under $10 of expected net, or a fast-shrinking TVL, is a skip; everything else is marginal.
 * The P10 alone cannot set this: it is the protocol's value, not the farmer's share of it.
 */
export function verdictFor(evNet: number, growth: number | null): { verdict: 'worth' | 'marginal' | 'skip'; why: string } {
  const g = growth ?? 0;
  if (evNet >= 100 && g >= 0) return { verdict: 'worth', why: `Expected net ${fmtShort(evNet)} at a $10,000 deposit and growing — even the bad case pays.` };
  if (evNet < 10) return { verdict: 'skip', why: `Expected net ${fmtShort(evNet)} at a $10,000 deposit — too small to cover the gas.` };
  if (g < -20) return { verdict: 'skip', why: `TVL down ${Math.abs(g).toFixed(0)}% in a week — the protocol is shrinking.` };
  return { verdict: 'marginal', why: `Expected net ${fmtShort(evNet)} at a $10,000 deposit — worth a look, not a priority.` };
}

/** One row's expected net at the $10,000 reference deposit: odds x P10 share, less $15 gas. */
export function expectedNet(row: { implied_value_usd: number; token_odds: number; tvl_usd: number }, bandLo: number): number {
  const p10 = row.implied_value_usd * bandLo;
  return row.token_odds * (p10 * 10_000) / row.tvl_usd - 15;
}

/** A board row's compact form for data.js, with its farm plan; comparables attach in buildRadar. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    watchlist: row.watchlist,
    implied_value_usd: row.implied_value_usd,
    band_lo_usd: row.band_lo_usd,
    band_hi_usd: row.band_hi_usd,
    verdict: row.verdict,
    verdict_why: row.verdict_why,
    category_multiple: row.model.category_multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    token_odds: row.token_odds,
    farm_per_hour_usd: row.farm_per_hour_usd,
    farm_steps: row.farm_steps,
    cmp: [],
  };
}

/** Every snapshot protocol in one bucket: ranked, or set aside for one reason. */
export function accounting(snapshot: Snapshot): [number, number, number, number, number, number, number] {
  const counts: [number, number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0, 0];
  for (const p of snapshot.protocols) {
    if (isRankable(p)) counts[0]++;
    else if (!isPreToken(p)) counts[1]++;
    else if (p.category === 'Bridge' || p.category === 'Canonical Bridge') counts[2]++;
    else if (p.category === 'Liquid Staking' || p.category === 'Liquid Restaking' || p.category === 'Restaked BTC') counts[3]++;
    else if (p.category === 'CEX' || EXCHANGES.some((e) => p.name.startsWith(e))) counts[4]++;
    else if (VERSIONED.test(p.name)) counts[5]++;
    else if (WRAPPED_WORD.test(p.name)) counts[6]++;
    else counts[6]++; // unreachable: the rule's exclusions are exactly these buckets
  }
  return counts;
}

/** The ten newest pre-token protocols the board ranks, by listing date. Only rankable ones:
 * radar-2's Launchpad showed four rows the board does not rank — a bridge, two liquid-staking
 * products and a versioned name — scored as if they were launches. A launch list that ranks
 * bridges is not a launch list. */
export function newestPreToken(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols
    .filter((p) => isRankable(p) && p.listed_at !== null)
    .sort((a, b) => (a.listed_at! < b.listed_at! ? 1 : a.listed_at! > b.listed_at! ? -1 : a.slug < b.slug ? -1 : 1))
    .slice(0, 10);
}

/** The three traded tokens closest in TVL to a protocol: its nearest comparables. */
export function nearestComparables(traded: SnapshotProtocol[], tvl: number): Array<[string, string | null, number, number]> {
  return [...traded]
    .map((p) => ({ p, d: Math.abs(Math.log(p.tvl_usd) - Math.log(tvl)) }))
    .sort((a, b) => a.d - b.d || (a.p.slug < b.p.slug ? -1 : 1))
    .slice(0, 3)
    .map(({ p }) => [p.name, p.symbol, p.tvl_usd, p.mcap_usd!] as [string, string | null, number, number]);
}

/** A board-shaped row for a protocol the board does not rank, scored by the same model.
 * Only reachable for a rankable protocol the board somehow missed; the Launchpad filter keeps
 * it from ever firing on a bridge, a staking product or a versioned name. */
function syntheticBoardRow(p: SnapshotProtocol, snapshot: Snapshot, validation: Validation, fit: CurveFit): BoardRow {
  const v = impliedValue(p, snapshot.as_of, MODEL, fit);
  const oddsValue = oddsFor(p, tokenOdds(snapshot));
  const p10 = Math.round(v.implied * validation.band_lo);
  const evNet = oddsValue * (p10 * 10_000) / p.tvl_usd - 15;
  const verdict = verdictFor(evNet, p.change_7d);
  return {
    rank: 0,
    slug: p.slug,
    name: p.name,
    category: p.category,
    chains: p.chains,
    tvl_usd: p.tvl_usd,
    change_7d: p.change_7d,
    mcap_usd: p.mcap_usd,
    listed_at: p.listed_at,
    gecko_id: p.gecko_id,
    symbol: p.symbol,
    token_status: 'pre-token',
    watchlist: snapshot.watchlist.includes(p.slug),
    age_days: v.age,
    implied_value_usd: v.implied,
    band_lo_usd: p10,
    band_hi_usd: Math.round(v.implied * validation.band_hi),
    token_odds: Math.round(oddsValue * 100) / 100,
    farm_per_hour_usd: Math.round(((oddsValue * (p10 * 10_000)) / p.tvl_usd / farmHoursFor(v.age)) * 100) / 100,
    verdict: verdict.verdict,
    verdict_why: verdict.why,
    model: {
      category_multiple: v.categoryMult,
      growth_pct: v.growthPct,
      growth_multiplier: round4(v.growthMult),
      maturity_multiplier: round4(v.maturityMult),
      age_days: v.age,
    },
    farm_steps: farmSteps(p, v.age, snapshot.as_of).map(stepText),
  };
}

/** One row per category with board rows: rows, tokens, the ever rate and the fitted premium. */
export function categoryStats(snapshot: Snapshot, board: BoardRow[], validation: Validation): CatStat[] {
  const by: Record<string, { rows: number; tot: number; tok: number; old: number; oldTok: number }> = {};
  for (const p of snapshot.protocols) {
    const c = p.category ?? 'Other';
    const s = (by[c] ??= { rows: 0, tot: 0, tok: 0, old: 0, oldTok: 0 });
    s.tot++;
    if (!isPreToken(p)) s.tok++;
    const a = ageDays(snapshot.as_of, p.listed_at);
    if (a !== null && a >= 365) {
      s.old++;
      if (!isPreToken(p)) s.oldTok++;
    }
  }
  for (const r of board) (by[r.category ?? 'Other'] ??= { rows: 0, tot: 0, tok: 0, old: 0, oldTok: 0 }).rows++;
  return Object.keys(by)
    .map((c) => {
      const s = by[c]!;
      const ever = s.old >= 5 ? Math.round((s.oldTok / s.old) * 100) : null;
      return [c, validation.cat_prem[c] ?? 1, s.rows, s.tok, s.tot, ever, validation.cat_prem[c] ?? null] as CatStat;
    })
    .filter((row) => row[2] > 0)
    .sort((a, b) => b[2] - a[2] || (a[0] < b[0] ? -1 : 1));
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const fit = fitCurve(snapshot);
  const validation = validateModel(snapshot, fit);
  const board = buildBoard(snapshot, model, fit, validation);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !r.watchlist).length;
  validation.pre_points = board.map((r) => [round3(Math.log10(r.tvl_usd)), round3(Math.log10(r.implied_value_usd))] as [number, number]);
  const traded = tradedSet(snapshot);
  const cmpFor = (tvl: number): Array<[string, string | null, number, number]> => nearestComparables(traded, tvl);
  const boardBySlug = new Map(board.map((r) => [r.slug, r]));
  const launchpad = newestPreToken(snapshot).map((p) => {
    const row = boardBySlug.get(p.slug) ?? syntheticBoardRow(p, snapshot, validation, fit);
    return { ...radarRow(row), cmp: cmpFor(p.tvl_usd) };
  });
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    validation,
    rows: board.map((r) => ({ ...radarRow(r), cmp: cmpFor(r.tvl_usd) })),
    live,
    hot: snapshot.protocols.map((p) => [p.name, p.chains, p.tvl_usd, p.change_7d] as [string, string[], number, number | null]),
    acct: accounting(snapshot),
    launchpad,
    catstats: categoryStats(snapshot, board, validation),
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (r.implied_value_usd > 100_000_000_000_000) return `${r.slug} has implied value over the cap`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  // The snapshot's source names a URL; the dashboard carries no network address anywhere, so the
  // data ships the source as a plain label instead.
  const clean: RadarData = { ...radar, source: `DefiLlama public protocols API, fetched ${radar.as_of}` };
  return `window.RADAR=${JSON.stringify(clean)};\n`;
}
