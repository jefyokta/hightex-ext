import { translate } from "./scrapper";

// Chrome injects this bundle in the isolated world before invoking the capture bridge.
globalThis.HighTexTranslator = { translate };
