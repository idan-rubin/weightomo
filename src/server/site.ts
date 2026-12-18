import { createSiteWorker, type SiteAssets } from "./worker.ts";

// The build supplies generated pages, browser modules and assets.
declare const SITE_ASSETS: SiteAssets;
export default createSiteWorker(SITE_ASSETS);
