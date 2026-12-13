export declare function defaultSettingsPath(): string;
/** Pull websearch.provider out of an arbitrary settings-shaped value. */
export declare function settingsProviderFromRecord(settings: unknown): string | undefined;
/**
 * Read websearch.provider from a settings.json file synchronously.
 * Missing/unreadable/invalid files are silently treated as unset.
 */
export declare function readSettingsProviderFromFile(path: string): string | undefined;
