# Third-party notices

Based on [Aevum Starter Kit](https://github.com/qday-io/aevum-starter-kit) (MIT, © 2026 PQA Labs), commit [`e87bcff10fbaffcc920df658b2fdf79b4586b277`](https://github.com/qday-io/aevum-starter-kit/tree/e87bcff10fbaffcc920df658b2fdf79b4586b277). Its copyright notice and license are preserved in [LICENSE](LICENSE).

Reused material is marked at the source: chain/token config, typed data, chunked log reads, public local-account guard and workspace scaffolding; the Shanghai opcode scanner; and Foundry settings, the test-only tUSD8 mock and the EIP-3009 test signing helper. The Phase 0 reference checkout is not in the product. The dependency lockfile is derived from the starter kit's workspace lockfile. Rentave business logic is written separately.

| Dependency | License | Use |
| --- | --- | --- |
| [OpenZeppelin Contracts v5.1.0](https://github.com/OpenZeppelin/openzeppelin-contracts/tree/v5.1.0) | MIT | Contract primitives |
| [forge-std](https://github.com/foundry-rs/forge-std/tree/3b20d60d14b343ee4f908cb8079495c07f5e8981) | MIT or Apache-2.0 | Scripts and tests |
| [Next.js](https://github.com/vercel/next.js) | MIT | Web workspace |
| [React and React DOM](https://github.com/facebook/react) | MIT | Web workspace |
| [node-qrcode](https://github.com/soldair/node-qrcode) | MIT | Invitation QR code |
| [viem](https://github.com/wevm/viem) | MIT | Shared chain helpers |
| [tsx](https://github.com/privatenumber/tsx) | MIT | Local evidence runner and API tests |
| [Zod](https://github.com/colinhacks/zod) | MIT | API input validation |
| [TypeScript](https://github.com/microsoft/TypeScript) | Apache-2.0 | Type checking |
| [DefinitelyTyped type definitions](https://github.com/DefinitelyTyped/DefinitelyTyped) | MIT | Node and React development types |

Solidity submodules retain their license files; npm packages carry their own licenses. See `pnpm licenses list` for transitive dependency notices.

Redistributed font assets retain their SIL Open Font License notices: [Instrument Sans](web/public/fonts/ofl-instrument-sans.txt), [IBM Plex Mono](web/public/fonts/ofl-ibm-plex-mono.txt), and [Fraunces](web/public/fonts/ofl-fraunces.txt) (retained historical design asset). Reference-study screenshots are not part of the repository or shipping app.
