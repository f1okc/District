// Entry for the browser bundle: exposes Sapphire as a global so District's plain scripts can use it.
import { Sapphire, SapphireContentScriptPlugin } from '@x8r/sapphire';
globalThis.SapphireLib = { Sapphire, SapphireContentScriptPlugin };
