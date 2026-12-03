/**
 * Zod, configured for a strict Content-Security-Policy.
 *
 * Zod 4 can JIT-compile schemas with `new Function`, and probes whether eval
 * is allowed. Under this app's CSP (no 'unsafe-eval') that probe is blocked
 * and reported as a CSP violation. `jitless` must be set before any schema is
 * used, so every module imports `z` from here instead of from "zod".
 */
import { z } from "zod";

z.config({ jitless: true });

export { z };
