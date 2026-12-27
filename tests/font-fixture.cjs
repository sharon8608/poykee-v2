// Local build-only workaround for a network-isolated Google Fonts fetch.
// Do not set NEXT_FONT_GOOGLE_MOCKED_RESPONSES for a real deployment.
const path = require("node:path");
const file = path.join(path.dirname(require.resolve("next/package.json")),"dist/compiled/@vercel/og/Geist-Regular.ttf");
module.exports = new Proxy({}, {
  get(_, url) {
    const family = String(url).includes("Geist+Mono") ? "Geist Mono" : "Geist";
    return "/* latin */\n@font-face { font-family: '" + family + "'; font-style: normal; font-weight: 100 900; src: url(" + file + ") format('truetype'); }";
  }
});
