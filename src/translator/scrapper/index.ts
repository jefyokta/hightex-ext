import { getScrapper } from "./scrapper-map";

/** Built as translator.js and injected into Chrome's isolated world. */
export async function translate(document: Document, pageUrl: string) {
  return (await getScrapper(document, new URL(pageUrl)).collect()).toBib();
}
