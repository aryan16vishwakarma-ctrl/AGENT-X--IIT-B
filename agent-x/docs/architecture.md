# Architecture

```mermaid
flowchart TD
    Wallet["Local operator wallet"] -->|Sign credential and transaction| Registry["Solidity registry"]
    Wallet -->|Sign fresh login challenge| Gateway["FastAPI gateway"]
    Agent["Ed25519 agent signer"] -->|Signed bound intent| Gateway
    Gateway -->|Check owner, scope and ancestry| Registry
    Gateway -->|Read recent activity| Observer["Isolation Forest"]
    Observer -->|Normal or review| Decision{"Decision"}
    Decision -->|Allowed| Docs["Synthetic document service"]
    Decision -->|Held| Review["Owner review queue"]
    Review -->|Recheck live authorization| Gateway
    Decision -->|Denied| Evidence["Signed SQLite evidence"]
    Docs --> Evidence
    Evidence -->|Authenticated updates| Console["React console"]
```

**Identity.** An agent gets a random Ed25519 key pair. Its DID uses multicodec ed25519-pub (0xed01) followed by the public key and multibase base58btc. The registry indexes Keccak-256 of the 32-byte public key. Ethereum personal_sign binds a canonical passport to its wallet owner, instance and registry. The on-chain contract checks registration uniqueness and ownership. The completed passport is exportable.

**Mission.** Each ID is created once and its parent already exists. The contract permits at most two delegation edges. The child can only narrow action bits, resource bits, expiry and remaining delegation depth. Each child is issued by the registered owner acting for its parent. On-chain validation checks every ancestor. The gateway also enforces wall-clock expiry while an idle chain is between blocks.

**Handshake.** Each 256-bit random challenge binds DID, grant, operation, document, chain ID, registry, instance and deadline. The gateway verifies the exact stored challenge and Ed25519 signature. SQLite BEGIN IMMEDIATE serializes nonce consumption, policy decision, synthetic execution and receipt insertion. The demo signer is limited to a logged-in owner and its stored challenge. External agent clients can submit signatures directly.

**Behaviour.** A seeded random generator produces normal request counts, denial counts and resource-switch counts. The Observer trains Isolation Forest locally. A positive anomaly threshold or a high-frequency bound places an otherwise authorized action on hold. Its risk score is a signed integer in ten-thousandths of the model's decision margin, and is not a probability. The Adaptive component recommends owner review or grant revocation. Approval reevaluates authority and executes at most once.

**Evidence.** The receipt covers the original signed intent, decision, reason, measured risk, timestamp and execution outcome. SHA-256 hashes deterministic UTF-8 JSON. A separate Ed25519 gateway key signs the body and hash. Held and reviewed actions have different IDs linked by reviewOf. The backend's read response and acknowledgement writes come from SQLite's synthetic documents. Contract administrative operations appear separately in the on-chain event explorer.

**Persistence.** SQLAlchemy creates SQLite tables. Explicit SQL transactions protect the nonce-to-receipt boundary. On startup the supervisor replays journalled signed EVM transactions in block order at their recorded timestamps and checks transaction hashes. Hardhat state is authoritative. Gateway data is scoped to a random deployment instance. The browser receives real WebSocket receipt notifications and refreshes other local chain indicators.

