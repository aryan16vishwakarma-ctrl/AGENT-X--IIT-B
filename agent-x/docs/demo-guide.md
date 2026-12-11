# Live demonstration
Use a fresh instance for a predictable walkthrough. All named documents and accounts belong to the synthetic Agent X Labs environment.

| Stage | Operator action | Observable result |
|---|---|---|
| 1 | Connect the local demo wallet and open Agent Registry. Register **Presentation Agent** with purpose **Read project reports**. | A new on-chain registration and wallet signature. |
| 2 | Inspect its Digital Passport, open public metadata, verify and export. | QR contains only the DID. Inspector includes public key, owner, registration transaction and expiry. |
| 3 | In Mission Control assign Presentation Agent an independent, 10-minute **Read / Project report** mission. | New on-chain grant with bounded scope. |
| 4 | Select that grant in Security Arena and choose **read / project**. Send a signed request. | Fresh nonce, verified signature and mission checks. |
| 5 | Read the outcome. | The seeded project document says “Agent X Labs approved the local passport pilot.” |
| 6 | Choose **Invalid signature**. Then choose **Replay signed request**. | The bad signature and the second use of a signed challenge generate denied receipts. |
| 7 | Switch to the seeded Finance Agent grant, select **budget**, then choose **Frequency review**. | Real signed reads accumulate until the Observer flags one for review. |
| 8 | Open Immune System. Inspect frequency, denials and resource switches. Leave the held request pending. | Queue shows the real held receipt and the recommended owner action. |
| 9 | In Trust Network click the Master Agent grant and select **Revoke this grant**. Confirm. | The wallet submits a transaction. The UI displays its hash and affected count. |
| 10 | Inspect the network, then approve the previously held Finance request. | Dependent grants are inactive. Review revalidation denies execution and writes a linked receipt. |
| 11 | In Security Arena select Independent Auditor's active grant and **read / policy**. | Auditor reads the policy document. The independent Presentation Agent grant also survives. |
| 12 | Open Evidence and Audit. Inspect the read and denial. Verify an original, check a modified copy, export JSON. | Original verifies. Edited outcome fails verification. |

**Additional scenarios.** The arena can request an out-of-scope document, issue and wait out a short-lived mission, test excessive delegation through a read-only call to the actual contract, or revoke a parent and probe both branches. The last scenario changes the demo chain and asks for confirmation. Outcomes can be held when an otherwise valid agent already has recent unusual activity.

**When presenting offline.** Complete installation beforehand. Use the demo wallet to avoid wallet-extension prompts. Use Settings → Reduced motion / 2D on a low-powered laptop. The five seeded grants last one hour, and new grants use the duration entered by the operator.

