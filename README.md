# Sanki

An endless sled ride through a snowy Soviet city in the evening. Three.js, no assets: every building, mosaic, tree and sound is generated in code.

```
npm install
npm run dev
```

← → steer, ↑ tuck, ↓ brake, space to hop, C for camera, M to mute.

`npm run dev` also runs the leaderboard locally, with its own test data.

## Deploying to Netlify

Import the repository in Netlify; `netlify.toml` has the build settings. The leaderboard needs no setup (it uses Netlify Blobs).

For a Telegram message per visit, set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in the site's environment variables and redeploy. Without them, visits are simply not reported.
