# AGENT X
**Identity. Intelligence. Immunity.**  
Avengers Y · Agent X Labs · Local hackathon MVP

Give a document agent a wallet-signed passport, restrict it to a mission, and inspect the signed receipt for each request. Revoke a parent mission to stop its children while the independent auditor continues working.

![Agent X command center using the seeded local registry](docs/command-center.png)

## Run on Windows
Use Node.js 22 LTS with npm, Python 3.12 (64-bit) with the Windows py launcher, and PowerShell. Extract the entire ZIP to a writable folder and open PowerShell inside the **agent-x** folder.

```powershell
.\scripts\setup.ps1
.\scripts\start.ps1
```

If downloaded scripts are blocked by the local execution policy, run each script in a temporary process with `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup.ps1` and the corresponding start command. Setup installs locked packages and compiles Solidity using the bundled npm solc compiler. Allow internet access for this first setup. Normal startup, training, verification, charts and rendering then use local resources.

Open **http://127.0.0.1:5173** → **Launch Command Center** → **Use local demo wallet**. The first launch generates keys, deploys the contract, trains the model, initializes SQLite and seeds five passports and five grants. Keep the start terminal open. The local wallet option signs via the unlocked Hardhat account. MetaMask is an alternative for owners using a funded development wallet on chain 31337.

| Service | Default | Function |
|---|---|---|
| React console | 127.0.0.1:5173 | Owner controls and security arena |
| FastAPI | 127.0.0.1:8000/docs | Interactive API reference |
| Hardhat | 127.0.0.1:8545 | Contract state, receipts and development signing |

Override ports with `.\scripts\start.ps1 -FrontendPort 5174 -BackendPort 8001 -ChainPort 8546`. The launcher passes all three addresses to the services. Use the same backend and chain parameters for a manual reseed.

## Present to judges
Follow [the live demo guide](docs/demo-guide.md) for the twelve-stage workflow, document choices and expected decisions. The chain explorer displays the confirmed transactions. The evidence inspector exports each signed action. The dashboard uses the connected owner's actual records.

## Stop, resume and reset
Run `.\scripts\stop.ps1` in a second terminal and wait for the start terminal to exit. This flushes the chain journal and closes owned services. A subsequent start reconstructs the local chain from its public signed transactions and opens the same SQLite database. Intentional revocations stay in effect. Expired missions require fresh authorization.

Settings → **Reset demo environment** archives the current deployment and restarts the managed services. Reconnect after the services restart. Only the first local development wallet can request a full-instance reset. Alternatively stop normally, then run `.\scripts\reset_demo.ps1`. Existing SQLite evidence stays under its original instance ID. The old deployment and journal move into `runtime/archives/`. For a deliberate renewal of missing or inactive seeded missions, run `.\scripts\seed_demo.ps1` with the application online.

If startup fails, read `runtime/logs/api.log`, `console.log` and the start terminal. The Hardhat log contains its publicly known development accounts. Keep it local. If the OS force-killed the supervisor, first verify its recorded PID and all three ports are free before removing a stale `runtime/supervisor.lock`.

## Project map

| Directory | Contents |
|---|---|
| frontend/src | Operator pages, wallet client, 3D core, permission graph, anomaly chart, scenario controls |
| backend/app | FastAPI, credential and challenge services, SQLAlchemy schema, local model and chain adapter |
| blockchain | Solidity registry, deployment script, Hardhat tests, chain checkpoint and restore |
| scripts | Windows setup and cross-platform service supervisor |
| docs | Architecture, security assumptions, demonstration and verification results |

## Verification
See [executed checks and limitations](docs/verification.md). With dependencies installed:

```powershell
Push-Location blockchain
npm test
Pop-Location
Push-Location backend
..\.venv\Scripts\python.exe -m unittest discover -s tests -v
Pop-Location
Push-Location frontend
npm run lint
npm test
npm run build
Pop-Location
```

For browser acceptance, start a **fresh disposable** demo, run `npx playwright install chromium` once inside frontend, then `npm run e2e`. With that demo still running, execute `.\.venv\Scripts\python.exe backend/tests/live_workflow.py` from the root. The live exercise deliberately revokes the master authorization.

To verify exported JSON independently of the web console:

```powershell
.\.venv\Scripts\python.exe backend/verify_export.py agent-passport.json
.\.venv\Scripts\python.exe backend/verify_export.py receipt.json --gateway-key YOUR_TRUSTED_PUBLIC_HEX
```

The passport verifier reads the live local registry. Receipt verification runs offline using the public key you recorded from Settings → Run diagnostics. For an alternate chain port, set AGENT_RPC to its loopback URL first.

## Linux / macOS
Create a Python 3.12 virtual environment at .venv, install backend/requirements.lock, run npm ci in blockchain and frontend, then npm run compile inside blockchain. From the root, run `.venv/bin/python scripts/manage.py start`. The integration run for this delivery used this supervisor on Linux.

