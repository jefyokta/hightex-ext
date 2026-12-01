import type { Scrapper, ScrapperDocument } from "./base-scrapper";
import GeneralScraper from "./general";
import { IEEEScrapper } from "../ieee/scrapper";
import { ScienceDirectScrapper } from "../sciencedirect/scrapper";

type ScrapperFactory = (document: ScrapperDocument, url: URL) => Scrapper;

export const ScrapperMap: Record<string, ScrapperFactory> = {
  "https://ieeexplore.ieee.org": (document, url) => new IEEEScrapper(document, url),
  "https://www.sciencedirect.com": (document, url) => new ScienceDirectScrapper(document, url),
  "https://sciencedirect.com": (document, url) => new ScienceDirectScrapper(document, url),
};

export const getScrapper: ScrapperFactory = (document, url) => {
  const factory = ScrapperMap[url.origin];
  return factory ? factory(document, url) : new GeneralScraper(document, url);
};
