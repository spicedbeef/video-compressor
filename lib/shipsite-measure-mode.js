// The site's measurement mode, runtimePrivacy.analytics in lib/site-config.json (platform-owned, part of the
// measurement kit: rewritten on every build). Plain JavaScript beside its declaration so the kit reads the site's
// own config without a type for it: "aggregate" (the default), "session" (only after the visitor agrees) or "none".
import siteConfig from "./site-config.json";

const said = siteConfig && siteConfig.runtimePrivacy && siteConfig.runtimePrivacy.analytics;
const measurementMode = said === "session" || said === "none" ? said : "aggregate";
export default measurementMode;
