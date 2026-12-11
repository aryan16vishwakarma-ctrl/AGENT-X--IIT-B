# Executed verification
The source was exercised on Linux with Python 3.12.16, Node.js 24.24.0, Hardhat 2.22.18 and headless Chromium. The browser called FastAPI and a deployed Solidity contract over loopback.

| Check | Result |
|---|---|
| Solidity compilation and Hardhat test suite | **6 passed.** Wallet/key binding, duplicate registration, unauthorized mutations, depth and scope, ancestor revocation, independent authority and expiry. |
| Python gateway unit suite | **10 passed.** Owner and agent signatures, copied identities, expired challenges, concurrent consumption, replay, document scope, unavailable registry, review and evidence persistence. These tests use a controlled registry fixture. |
| Frontend Vitest suite | **2 passed.** Deterministic credential serialization and identifier display. |
| TypeScript, ESLint and production Vite build | **Passed.** Vite reported chunk-size advisories. The Three.js scene loads separately. |
| Playwright browser workflows | **2 passed.** Local-wallet login, valid document read, original/modified receipt checks, five-node graph, mobile passport layout, browser-issued passport, mission creation and on-chain revocation. |
| Live acceptance exercise | **Passed.** All seeded passports verified, legitimate reads executed, copied signatures and replay denied, scope enforced, actual model hold created, reviewed request rechecked after parent revocation, independent auditor retained access, altered receipt rejected. |
| Clean stop and restart | **Passed.** Twelve signed receipts still verified and the master grant remained revoked after transaction-journal restoration. |
| Owner-authorized full demo reset | **Passed.** Old deployment archived, a fresh registry seeded with five missions, and a fresh audit ledger returned. |
| Standalone receipt verification | **Passed.** The public sample under docs verifies against the public key from the test deployment. |
| Windows dependency availability | Resolved binary wheels for the pinned Linux-independent packages for 64-bit CPython 3.12 on Windows. Found Windows-native Hardhat and Vite dependencies in the npm lockfiles. |

The checkout has no generated private keys. The application creates new local keys, a SQLite database and an Isolation Forest on first launch. The screenshot and sample receipt are from actual runs with synthetic data.

## Remaining verification boundaries
- The PowerShell wrappers were authored for Windows. A full first installation and launch on a Windows machine remains unverified. The Linux run exercised the same Python supervisor, seed script, contract and npm application.
- The browser test used the local development wallet and reduced-motion rendering. Manual MetaMask extension prompts and GPU performance on the target Windows laptop remain unverified.
- The model has synthetic training data and observed demo outcomes. No independent benchmark establishes general-purpose threat-detection accuracy.
- The observed registry is a local development chain. There is no public deployment, VC conformance validation or production security audit.
- Grant transactions, wallet signatures and the read-only contract depth probe are visible as distinct operations. Wallet management actions are tracked by confirmed contract events. Signed gateway decision receipts cover document access and review outcomes.
- Chain status and graph data refresh after local actions or polling. Signed receipt notifications use a WebSocket. Handshake stages show the completed backend checks; they are not separately timestamped network telemetry.

