# Keeper

The implementation lives in [`web/src/server/keeper.ts`](../web/src/server/keeper.ts). The authenticated `POST /api/keeper/run` route syncs events in bounded blocks and can execute the vault’s permissionless finalisation actions after the applicable deadlines. It does not initiate move-out, arbitrate, change terms or collect autopay.

Configure `KEEPER_SECRET` on the server only. An operator can invoke the protected route, and a separate operator-managed schedule can invoke it if needed; no scheduled job is checked into this repo. Do not place the secret in a browser URL, recording or log. Never expose the relayer key. The UI also exposes eligible finalisation actions, so availability of this worker is not required for the contract rules to work.
