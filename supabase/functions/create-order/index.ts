import { handle } from './handler.mjs';

// All credentials come from the runtime; this function does not log requests.
Deno.serve((request) => handle(request, Deno.env.toObject()));
