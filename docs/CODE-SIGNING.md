# Code signing (Windows)

Without a code signing certificate Windows shows **"Windows protected your PC … Publisher: Unknown publisher"**
(Microsoft Defender SmartScreen) when someone runs the installer or the portable exe. Only an Authenticode
signature puts a real name there. Nothing in the app or the installer can fix that on its own.

> This is separate from the **update key** (docs/UPDATES.md). That key only lets the app check its own updates;
> Windows does not know about it.

## What is already in place

- `tauri.conf.json > bundle > windows > signCommand` runs `scripts/sign-windows.mjs` for the app exe, the
  uninstaller and the installer during `tauri build` / `npm run release`. The portable exe is the signed app exe.
- With no certificate set up it does nothing and the build goes on (files stay unsigned, as before).
- Once a certificate is set up, every release is signed and timestamped (SHA-256). If signing fails, the build
  stops, so an unsigned or half-signed release is never published.
- `npm run release` prints which signing setup it used, or a warning when there is none.
- Already done without a certificate: the installer and uninstaller use the app icon, the installer shows the app
  mark on its Welcome / Finish pages, and the files carry publisher (Emulsion Labs), copyright, description and home
  page (Properties > Details, Settings > Apps).

## Which certificate to get

| Option | Who can get it | Cost | Name Windows shows | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Certum Open Source Code Signing (cloud, SimplySign)** ★ | Individuals with an open-source project (this repo is public, MIT) | about €49 | "Open Source Developer, *your name*" | Cheapest real certificate for one person. Key lives in Certum's cloud, used through the SimplySign app; it shows up as a normal certificate in Windows, so `signtool` works. |
| Standard / OV code signing (Certum, Sectigo, SSL.com …) | Individuals or companies | roughly $100–300 a year | your name or company | Use this if the app ever stops being open source. |
| Azure Artifact Signing (was Trusted Signing) | Individuals only in the USA and Canada; companies in a few more countries | about $10 a month | your name or company | Not available to an individual in India. |
| SignPath Foundation | Approved open-source projects | free | "SignPath Foundation" | Needs releases built and signed in CI (GitHub Actions) with manual approval; this project builds releases on the PC. |
| Microsoft Store (MSIX) | Anyone | free | Microsoft | Store installs never show SmartScreen, but it is a separate Store package. |

**No certificate removes the warning on day one.** SmartScreen also looks at reputation: a newly signed file can
still be flagged for a while. Reputation builds as people download files signed with the same certificate, so keep
using one certificate for every release. (EV certificates lost their instant pass in 2024.)

## Set it up (Certum example)

1. Buy "Open Source Code Signing in the cloud" at certum.eu and finish the identity check.
2. Install **SimplySign** on your phone and **SimplySign Desktop** on the PC, and log in. The certificate now
   appears in the Windows certificate store while SimplySign Desktop is connected.
3. Find its thumbprint (PowerShell):

   ```powershell
   Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Format-List Subject, Thumbprint
   ```

4. Create `%USERPROFILE%\.tauri\cg-artist-file-browser-signing.json` (outside the repo, next to the update key):

   ```json
   { "thumbprint": "<the thumbprint>", "timestampUrl": "http://time.certum.pl" }
   ```

5. Make sure `signtool.exe` exists (Windows SDK "Signing Tools", installed with the Visual Studio Build Tools).
6. Check: `node scripts/sign-windows.mjs --status`. Then release as usual: `npm run release <ver> -- --notes "..."`.
   Keep SimplySign Desktop logged in while the build runs.

Other setups for the same file:

```json
{ "pfx": "C:\\certs\\code-signing.pfx", "pfxPassword": "..." }
{ "artifactSigning": { "endpoint": "https://eus.codesigning.azure.net", "account": "<account>", "profile": "<profile>" } }
```

The Azure one runs `trusted-signing-cli` (`cargo install trusted-signing-cli`) and needs `AZURE_TENANT_ID`,
`AZURE_CLIENT_ID` and `AZURE_CLIENT_SECRET` in the environment. Instead of the file you can set
`WIN_SIGN_CERT_THUMBPRINT`, `WIN_SIGN_PFX` / `WIN_SIGN_PFX_PASSWORD`, `WIN_SIGN_TIMESTAMP_URL`, or
`ARTIFACT_SIGNING_ENDPOINT` / `_ACCOUNT` / `_PROFILE`.

Never commit a certificate, a password or the settings file (`*.pfx`, `*.p12` and `*-signing.json` are gitignored).

## Check a signed file

```powershell
Get-AuthenticodeSignature .\release\CG-Artist-File-Browser-Setup-v<ver>.exe | Format-List Status, SignerCertificate
```

`Status : Valid` and your name in the certificate subject mean it worked.
