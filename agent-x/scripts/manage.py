"""Run one local, persistent Agent X instance. Uses only fixed executable arguments."""

import argparse
import json
import os
import shutil
import socket
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from urllib.request import build_opener, ProxyHandler, Request

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ROOT / "runtime"
CHAIN = ROOT / "blockchain"
FRONT = ROOT / "frontend"
BACK = ROOT / "backend"
DEPLOY = CHAIN / "deployments/local.json"
JOURNAL = RUNTIME / "journal.json"
STOP = RUNTIME / "stop.request"
LOCK = RUNTIME / "supervisor.lock"
node = shutil.which("node")
opener = build_opener(ProxyHandler({}))


def request(url, data=None):
    req = Request(
        url,
        data=json.dumps(data).encode() if data else None,
        headers={"Content-Type": "application/json"},
    )
    with opener.open(req, timeout=5) as response:
        return json.load(response)


def wait(url, proc, rpc=False):
    for _ in range(100):
        if proc.poll() is not None:
            raise RuntimeError("Service exited during startup. See runtime/logs.")
        try:
            if rpc:
                if (
                    request(
                        url,
                        {
                            "jsonrpc": "2.0",
                            "id": 1,
                            "method": "eth_chainId",
                            "params": [],
                        },
                    )["result"]
                    != "0x7a69"
                ):
                    raise RuntimeError("Unexpected chain ID")
            else:
                request(url)
            return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError("Local service startup timed out")


def archive_demo():
    if DEPLOY.exists():
        archive = RUNTIME / "archives" / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        archive.mkdir(parents=True)
        shutil.move(str(DEPLOY), archive / "local.json")
        if JOURNAL.exists():
            shutil.move(str(JOURNAL), archive / "journal.json")
        print(
            "Archived deployment. Its keys and SQLite evidence remain in the original instance directory."
        )


def cli():
    p = argparse.ArgumentParser()
    p.add_argument("operation", choices=["start", "stop", "reset", "seed"])
    p.add_argument("--frontend", type=int, default=5173)
    p.add_argument("--backend", type=int, default=8000)
    p.add_argument("--chain", type=int, default=8545)
    args = p.parse_args()
    RUNTIME.mkdir(exist_ok=True)
    if args.operation == "stop":
        if LOCK.exists():
            STOP.touch()
        else:
            print("No managed Agent X instance is running.")
        return
    if args.operation == "reset":
        if LOCK.exists():
            raise RuntimeError("Stop the managed instance before archiving it.")
        archive_demo()
        return
    env = {
        **os.environ,
        "AGENT_RPC": f"http://127.0.0.1:{args.chain}",
        "VITE_RPC": f"http://127.0.0.1:{args.chain}",
        "VITE_API": f"http://127.0.0.1:{args.backend}",
        "FRONTEND_PORT": str(args.frontend),
        "PYTHONUTF8": "1",
        "AGENT_SUPERVISED": "1",
        "NO_PROXY": "localhost,127.0.0.1",
        "no_proxy": "localhost,127.0.0.1",
    }
    if args.operation == "seed":
        subprocess.run([sys.executable, "seed_demo.py"], cwd=BACK, env=env, check=True)
        return
    if not node:
        raise RuntimeError("Install Node.js and run setup first")
    for port in (args.chain, args.frontend, args.backend):
        with socket.socket() as check:
            check.settimeout(0.3)
            if check.connect_ex(("127.0.0.1", port)) == 0:
                raise RuntimeError(f"Port {port} is in use")
    with LOCK.open("x") as f:
        f.write(str(os.getpid()))
    STOP.unlink(missing_ok=True)
    procs = []
    logs = []
    rpc = env["AGENT_RPC"]
    hardhat = str(CHAIN / "node_modules/hardhat/internal/cli/cli.js")
    chain_ready = False
    reset_file = RUNTIME / "reset.request"
    restarting = False

    def start(name, cmd, cwd):
        logdir = RUNTIME / "logs"
        logdir.mkdir(exist_ok=True)
        log = (logdir / (name + ".log")).open("w", encoding="utf-8")
        logs.append(log)
        proc = subprocess.Popen(
            cmd, cwd=cwd, env=env, stdout=log, stderr=subprocess.STDOUT
        )
        procs.append(proc)
        return proc

    def journal(mode):
        subprocess.run(
            [node, "scripts/journal.cjs", mode], cwd=CHAIN, env=env, check=True
        )

    try:
        chain = start(
            "chain",
            [
                node,
                hardhat,
                "node",
                "--hostname",
                "127.0.0.1",
                "--port",
                str(args.chain),
            ],
            CHAIN,
        )
        wait(rpc, chain, True)
        if DEPLOY.exists():
            if not JOURNAL.exists():
                raise RuntimeError(
                    "Deployment exists without chain journal. Archive it with the reset script before starting fresh."
                )
            journal("restore")
            header = request(
                rpc,
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "eth_getBlockByNumber",
                    "params": ["latest", False],
                },
            )["result"]
            if int(time.time()) > int(header["timestamp"], 16):
                request(
                    rpc,
                    {
                        "jsonrpc": "2.0",
                        "id": 1,
                        "method": "evm_mine",
                        "params": [int(time.time())],
                    },
                )
        else:
            if JOURNAL.exists():
                raise RuntimeError("Journal exists without deployment metadata")
            request(
                rpc,
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "evm_setNextBlockTimestamp",
                    "params": [int(time.time())],
                },
            )
            subprocess.run(
                [node, hardhat, "run", "scripts/deploy.cjs", "--network", "localhost"],
                cwd=CHAIN,
                env=env,
                check=True,
            )
            journal("capture")
        chain_ready = True
        api = start(
            "api",
            [
                sys.executable,
                "-m",
                "uvicorn",
                "app.main:app",
                "--timeout-graceful-shutdown",
                "3",
                "--host",
                "127.0.0.1",
                "--port",
                str(args.backend),
            ],
            BACK,
        )
        wait(env["VITE_API"] + "/api/health", api)
        # Initial seeding is explicit after the first launch to preserve intentional revocations on restart.
        marker = RUNTIME / json.loads(DEPLOY.read_text())["instance"] / "seeded"
        if not marker.exists():
            subprocess.run(
                [sys.executable, "seed_demo.py"], cwd=BACK, env=env, check=True
            )
            marker.touch()
        journal("capture")
        start(
            "console",
            [
                node,
                str(FRONT / "node_modules/vite/bin/vite.js"),
                "--host",
                "127.0.0.1",
                "--port",
                str(args.frontend),
                "--strictPort",
            ],
            FRONT,
        )
        print(
            f"Agent X ready at http://127.0.0.1:{args.frontend} · Ctrl+C to stop",
            flush=True,
        )
        last = None
        heartbeat = time.monotonic()
        while not STOP.exists():
            if (
                reset_file.exists()
                and reset_file.read_text() == json.loads(DEPLOY.read_text())["instance"]
            ):
                restarting = True
                break
            if any(p.poll() is not None for p in procs):
                raise RuntimeError("A local service stopped. Check runtime/logs.")
            if time.monotonic() - heartbeat >= 15:
                request(
                    rpc, {"jsonrpc": "2.0", "id": 1, "method": "evm_mine", "params": []}
                )
                heartbeat = time.monotonic()
            tip = request(
                rpc,
                {"jsonrpc": "2.0", "id": 1, "method": "eth_blockNumber", "params": []},
            )["result"]
            if tip != last:
                journal("capture")
                last = tip
            time.sleep(0.75)
    except KeyboardInterrupt:
        pass
    finally:
        try:
            for proc in reversed(procs[1:]):
                if proc.poll() is None:
                    proc.terminate()
                    try:
                        proc.wait(timeout=8)
                    except subprocess.TimeoutExpired:
                        proc.kill()
                        proc.wait()
            if chain_ready and procs[0].poll() is None:
                journal("capture")
        finally:
            for proc in reversed(procs):
                if proc.poll() is None:
                    proc.kill()
                    proc.wait()
            for log in logs:
                log.close()
            LOCK.unlink(missing_ok=True)
            STOP.unlink(missing_ok=True)

    if restarting:
        reset_file.unlink(missing_ok=True)
        archive_demo()
        return True


if __name__ == "__main__":
    while cli():
        pass
