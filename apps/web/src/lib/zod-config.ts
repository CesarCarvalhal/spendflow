import { z } from 'zod';

// Zod compiles its schemas with `eval`, which the security policy of the page forbids. It decides
// when a schema is created, so this has to load before any of them.
z.config({ jitless: true });
