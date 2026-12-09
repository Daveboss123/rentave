import { aevumDeployment } from "@aevum-kit/aevum";

export function GET() {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  return Response.json({
    webCommit: sha && /^[a-f0-9]{40}$/i.test(sha) ? sha : null,
    contractCommit: aevumDeployment.sourceCommit,
    chainId: aevumDeployment.chainId,
    vault: aevumDeployment.vault.address,
    forwarder: aevumDeployment.forwarder.address,
    token: aevumDeployment.token,
  }, { headers: { "Cache-Control": "no-store" } });
}
