/* Serve solo al server (telegram-worker.js): config.js è scritto per il browser e usa "window", che su Cloudflare non esiste. */
globalThis.window = globalThis;
