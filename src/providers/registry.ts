import type { ProviderId } from "../types.js";
import { braveProvider } from "./brave.js";
import { exaProvider } from "./exa.js";
import { firecrawlProvider } from "./firecrawl.js";
import { parallelProvider } from "./parallel.js";
import type { SearchProvider } from "./provider.js";
import { tavilyProvider } from "./tavily.js";
import { tinyfishProvider } from "./tinyfish.js";

export { PROVIDER_ENV } from "./provider.js";
export type { ProviderCtx, SearchProvider } from "./provider.js";

export const PROVIDERS: Record<ProviderId, SearchProvider> = {
  exa: exaProvider,
  tavily: tavilyProvider,
  firecrawl: firecrawlProvider,
  parallel: parallelProvider,
  tinyfish: tinyfishProvider,
  brave: braveProvider,
};
