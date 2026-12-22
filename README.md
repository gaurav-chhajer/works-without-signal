# Fieldnote — works without signal

A two-screen, offline-first visit log for field agents. Built with React Native and Expo. Each visit is written to device storage before the app reports success. The sync destination is a durable local fake server.

[Open the live Render app](https://fieldnote-works-without-signal.onrender.com/). The web preview stores visits in the browser on the current device. Use **Simulate offline** to try the offline flow.

## Demo

[Watch the 23-second app walkthrough](docs/fieldnote-demo.webm?raw=true). It shows an offline visit with a shop-front photo, a reload, automatic sync after reconnecting, and the saved visit after another reload.

The demo photo is [Strip District Storefront by John L Marino](https://commons.wikimedia.org/wiki/File:Strip_District_Storefront.JPG), released under CC0. All visit details in the recording are demonstration data.

## Run

Requires Node.js 22 LTS or newer and npm. From a fresh clone:

```sh
npm ci && npm start
```

Press `w` to open the web preview, `a` for a running Android emulator, or `i` for an iOS simulator on macOS. On a phone, use an Expo Go build compatible with Expo SDK 54. The web preview is also available via `npm run web` after installing dependencies.

The `render.yaml` Blueprint configures a Render static site using `npm ci && npm run build:web` and publishes the `dist` directory. No backend or paid compute instance is required. [Deploy to Render](https://render.com/deploy?repo=https://github.com/gaurav-chhajer/works-without-signal).

## Try the offline flow

1. Turn on **Simulate offline** on the visits screen.
2. Tap **Log a visit**, enter a shop name, choose an outcome, and optionally add a note and a shop-front photo. Use **Take photo** on a phone or emulator, or **Choose photo** from the device's library (file picker on web). Save the visit.
3. Verify that it appears under today's visits with a **Pending** badge.
4. Close and reopen the app (or refresh the web preview). The simulation setting and pending visit are both retained.
5. Restore connectivity and disable the simulation switch. The visit should sync automatically, changing to **Synced**. If a send fails, the queue retries automatically after backoff. The Retry button can initiate another attempt.

No account, API key, or external server is required.

## Tests

```sh
npm test
```

The tests cover durable offline storage across a store restart, retry backoff, idempotent replay after a lost acknowledgement, overlapping sync requests, filtering visits using the local calendar day, and retrying interrupted photo sync before acknowledging the visit.

## How I used Codex

I guided the project requirements, requested the optional photo and recording features, and chose Render for the live deployment. Codex assisted with the initial React Native implementation and helped improve offline persistence, sync retries, photo handling, automated tests, and deployment verification. I used it as a coding partner throughout the iterative development and review process.

## Verification

- All four automated tests passed.
- Photo upload, offline save, photo persistence after reload, and sync of identical JPEG bytes to the stub were verified in Chrome. The recording captures that flow.
- The public Render site passed an end-to-end Chrome test for icon loading, attaching a photo, saving while simulated offline, reloading, and syncing after reconnection.
- A mobile-sized Chrome smoke test passed: required-field validation, save during simulated and browser network outages, refresh, reconnect, verify Synced, and refresh again to verify two persisted visits.
- Android API 35 emulator (Expo Go SDK 54): saved visits with simulated offline mode, force-stopped the app process, reopened it, verified the pending and previously synced visits survived, and restored connectivity to sync both visits.
- Android camera capture was also tested: permitted camera access, captured the emulator's camera scene, saved the visit offline, force-stopped and reopened the app, verified the photo and pending status survived, then reconnected and verified the visit and photo were synced.
- Expo production exports succeeded for web and Android. Standalone APK installation and iOS device testing were outside the verification performed.

## How it works

- `App.js` contains both screens, connectivity detection, and the foreground sync scheduler.
- `src/visits.js` contains the storage and sync logic independently of React Native.
- AsyncStorage holds all visits, including their stable IDs, sync timestamps, retry attempts and next attempt times. This lets the queue resume after restarts and sync older pending visits even though the list displays only today's visits.
- A photo is resized to at most 960 pixels on its longest side and JPEG-compressed. Native photos are written to the app's document directory before the visit is saved; the web preview stores compressed photos under separate local-storage keys. The visit records retain only a photo ID. The fake server copies the attachment before acknowledging the visit, so an interrupted copy is retried with the same visit ID.
- Writes are serialized so an acknowledgement cannot overwrite a visit being saved. A single sync worker processes outstanding visits. Successful acknowledgements are persisted before the Synced badge appears.
- The fake server accepts a visit ID exactly once and stores the receipt under a separate AsyncStorage key. Replaying after an interrupted acknowledgement is safe.
- Connectivity changes trigger sync immediately. The foreground scheduler checks every three seconds, respecting exponential backoff from two seconds up to one minute. Sync resumes when the app launches or comes back to the foreground.

## What I would change next

I would replace the local stub with a real authenticated API that supports idempotency keys, and use a transactional SQLite outbox for larger data sets. I'd also add native background sync and instrument retry failures so agents can recover even if the app is closed for extended periods. For photos, I would add a storage quota and retention policy, plus resumable uploads for large attachments.
