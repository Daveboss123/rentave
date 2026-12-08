// Generated from deployments/aevum-evidence.json. Recorded sample data, not a live lease.
export const demoEvidence = {
  "chainId": 44005,
  "vault": "0x7b0C33cE4F4CF6755aB8C28c64Fc0008a58eE8c4",
  "forwarder": "0x229c2E508Ff1C60f10e817ceb48083dC4DC17d4f",
  "deploymentCommit": "d7699f80e5a278f2432a09f82a9545e832c27c9b",
  "startedAt": "2026-12-07T11:08:49.484Z",
  "finishedAt": "2026-12-07T12:06:57.840Z",
  "wallets": {
    "deployer": "0x634aA76dc0bd985982dFd0F906CA01298490D847",
    "relayer": "0xc685bF80F000560b5f54eD7C06b7156D5Fa04fAb",
    "landlord": "0xEC9C81cE7148B128F4A14338A78e71867cc9B2e1",
    "tenant": "0xb2a83C0709cb580C34b279fdA2120b4A7120Be92"
  },
  "leaseId": "1",
  "transactions": [
    {
      "step": "Fund sample tenant (0.50 tUSD8)",
      "hash": "0x240ebf69d762fa87f3d67b471bf6391b54a786e6016df33f8eced48d1cca1a49",
      "sender": "0x634aA76dc0bd985982dFd0F906CA01298490D847",
      "block": "5106434"
    },
    {
      "step": "Create invite lease",
      "hash": "0x5e8a5513c69fb0f3398c85d36b800b36e34419ca3b8598607a5a11b9821ef59a",
      "sender": "0xc685bF80F000560b5f54eD7C06b7156D5Fa04fAb",
      "block": "5106443"
    },
    {
      "step": "Accept, fund reserve, pay first rent",
      "hash": "0x34f44785d37b01d913f57929a118d793d577c85f2b1684735742814b1e9c71fb",
      "sender": "0xc685bF80F000560b5f54eD7C06b7156D5Fa04fAb",
      "block": "5106450"
    },
    {
      "step": "Pay second rent",
      "hash": "0xfabde8782b04b3e9bbda5bb0f001dafb9c73afb7a05b597478ad12af815e986f",
      "sender": "0xc685bF80F000560b5f54eD7C06b7156D5Fa04fAb",
      "block": "5106455"
    },
    {
      "step": "Cover missed rent from reserve",
      "hash": "0x73dc2f99b56361fed1b051c71cbdacad3f9c79bf6c12e0ec4baf386f1be9ef17",
      "sender": "0xc685bF80F000560b5f54eD7C06b7156D5Fa04fAb",
      "block": "5109828"
    },
    {
      "step": "Restore the reserve",
      "hash": "0x53d5c03cc29338ebb5f98eaf0b156926d5cbf4306ea605d3808a621a18f13168",
      "sender": "0xc685bF80F000560b5f54eD7C06b7156D5Fa04fAb",
      "block": "5109834"
    },
    {
      "step": "Start move-out",
      "hash": "0x6e596b3ff0f883b9c58b63dccd320bf4994122cd46baee19d7837ae7e13a61c2",
      "sender": "0xc685bF80F000560b5f54eD7C06b7156D5Fa04fAb",
      "block": "5109841"
    },
    {
      "step": "Propose itemized deductions",
      "hash": "0xf6b26d592e9dcc9bb848fce626dba985a005c7ece85f60fec641162707c3339a",
      "sender": "0xc685bF80F000560b5f54eD7C06b7156D5Fa04fAb",
      "block": "5109848"
    },
    {
      "step": "Counter; release the uncontested reserve",
      "hash": "0xfb54072294e5b0aa9562494722dbf9b7fde8f58ad9c2431b91f40e9e5965dbcc",
      "sender": "0xc685bF80F000560b5f54eD7C06b7156D5Fa04fAb",
      "block": "5109855"
    },
    {
      "step": "Propose a split of the disputed amount",
      "hash": "0x3522eea1148462524f072d53fa1f53cdc0939bb1b996f7f3310eabe9883c5afd",
      "sender": "0xc685bF80F000560b5f54eD7C06b7156D5Fa04fAb",
      "block": "5109863"
    },
    {
      "step": "Confirm split and close lease",
      "hash": "0xb785d58adf3a106905528f0b75d57673434b2d2778a5ebc30c06f3520e24be34",
      "sender": "0xc685bF80F000560b5f54eD7C06b7156D5Fa04fAb",
      "block": "5109870"
    }
  ],
  "refusals": [
    {
      "attempt": "Claim before grace ends",
      "reason": "TooEarly",
      "method": "eth_call",
      "block": "5106457"
    },
    {
      "attempt": "Tenant tries to claim rent",
      "reason": "NotLandlord",
      "method": "eth_call",
      "block": "5106458"
    },
    {
      "attempt": "Claim a paid period",
      "reason": "PeriodAlreadySettled",
      "method": "eth_call",
      "block": "5106458"
    },
    {
      "attempt": "Replay signed rent payment",
      "reason": "PeriodAlreadySettled",
      "method": "eth_call",
      "block": "5106459"
    },
    {
      "attempt": "Landlord tries to change payout alone",
      "reason": "No payout-change entry point",
      "method": "eth_call",
      "block": "5106460"
    },
    {
      "attempt": "Claim the same missed period again",
      "reason": "PeriodAlreadySettled",
      "method": "eth_call",
      "block": "5109828"
    },
    {
      "attempt": "Finalize before the tenant can respond",
      "reason": "WindowNotElapsed",
      "method": "eth_call",
      "block": "5109848"
    },
    {
      "attempt": "Finalize before the dispute timeout",
      "reason": "WindowNotElapsed",
      "method": "eth_call",
      "block": "5109855"
    }
  ],
  "settlement": {
    "status": "Closed",
    "landlordTusd8BaseUnits": "350000",
    "tenantTusd8BaseUnits": "150000",
    "reserveHeldBaseUnits": "0",
    "contestedBaseUnits": "0",
    "landlordGasWei": "0",
    "tenantGasWei": "0"
  },
  "vaultBaselineBaseUnits": "0"
} as const;
