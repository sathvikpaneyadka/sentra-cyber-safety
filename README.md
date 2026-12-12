# Sentra — Personal Cyber Safety

Sentra is a responsive, browser-first cybersecurity learning and safety portal. It is designed to work on phones, tablets, and desktop browsers, with offline shell caching when served from HTTPS or localhost.

## Run locally

From this directory, start a local static web server, for example:

```powershell
python -m http.server 8000
```

Then open `http://localhost:8000`. Camera and service-worker features require a secure context; localhost qualifies. The QR decoder is bundled locally, so it does not depend on a browser-native barcode API or a runtime CDN request. The `jsqr` package is pinned in `package.json`; its runtime bundle and license are included under `vendor/`.

## Publish as a public portal

The included GitHub Pages workflow publishes the static site over HTTPS. Create a GitHub repository, push this project to its `main` branch, then in the repository open **Settings → Pages** and select **GitHub Actions** as the deployment source. The workflow publishes the site on every push to `main`. GitHub shows the public URL under Pages settings when deployment finishes. A custom domain is optional.

## Included features

- On-device URL warning-sign checks (no link fetching).
- A password strength estimate and cryptographically random browser-generated password.
- QR scanning with the bundled `jsQR` decoder, explicit camera permission, and no image recording.
- Optional browser speech input and text-to-speech; recognition availability and privacy vary by browser.
- Local incident notes and practical response guidance.
- A responsive learning area with user-initiated external links.
- Service-worker caching for the app shell and browser-local data.

## Important limits

This is a static MVP, not a full security product. It has no backend, user accounts, cloud sync, real-time threat intelligence, verified URL reputation, password breach lookup, device scanning, or emergency response. URL checks are heuristics and cannot determine whether a site is safe. Camera access still depends on browser permission and HTTPS/localhost. Voice-to-text uses the browser's Web Speech API where available; an internet connection alone cannot add speech-recognition support to browsers that don't implement that API. External links are not OAuth integrations.

Incident notes are stored in this browser's local storage and may be visible to anyone using the same browser profile. Do not enter passwords, recovery codes, payment details, or other secrets. Use HTTPS for a deployed site, and add a properly secured backend only when authentication, server-side integrations, or synchronized data are required. Never place private API keys in frontend files.
