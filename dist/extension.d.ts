import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { WebsearchOptions } from "./types.js";
/** Create a Pi InlineExtension factory registering the `websearch` tool. */
export declare function createWebsearchExtension(options?: WebsearchOptions): (pi: ExtensionAPI) => void;
declare const _default: (pi: ExtensionAPI) => void;
export default _default;
