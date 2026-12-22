# Car Scanner

Android app for ELM327-type Bluetooth OBD2 adapters. Shows live RPM with an engine sound that
follows it, reads and clears codes, shows live data, and checks what the adapter can do.

- No internet permission. Data leaves the phone only when you tap Share.
- Sends only standard read requests, plus "clear codes" when you confirm it. No component tests yet.
- The engine sounds are generated in code (`sound.js`), not recordings.

Status: tested against a pretend car only. Not yet tried on a real phone, adapter or car.

| File | Job |
|---|---|
| `app/assets/elm.js` | Talks to the adapter, decodes answers |
| `app/assets/sound.js` | Engine sound |
| `app/assets/demo.js` | Pretend car |
| `app/assets/app.js` | Screens |
| `app/java/.../Link.java` | Bluetooth (LE first, then classic) |

`npm test` runs the tests. `./build.sh` makes `build/CarScanner.apk`; packages are listed in the script.
The signing key (`signing.keystore`) is not in git. Without the same key, uninstall the old app before installing a new build.
