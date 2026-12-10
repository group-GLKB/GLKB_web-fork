/**
 * GLKB Cite, the Mac menu-bar app: the one place that names the build offered for download.
 *
 * The disk image is a plain file under public/downloads/, so it is served as itself and the
 * router never sees it. To ship a new build: add the new .dmg there, delete the old one, and
 * change VERSION, FILE, SIZE_LABEL and NOTARIZED here. The page (components/CitePage), the
 * About section and the article link all read from this file; the install steps in the article
 * (Blog/content/glkb-cite.md) name the file and describe the first launch, so check them too.
 *
 * 1.0.0 is build 14 from github.com/RingoMao/GLKB-cite, release v1.0.0: the asset
 * GLKB-Cite-1.0.0-build14-internal.dmg, renamed, byte for byte (SHA-256 435c4966e82007ca
 * e88f5a21b5556646fe1a6562ecf647eb56e509f44124ad6a, as published on the release page). It is
 * an internal test build with an ad-hoc signature only: not signed with a Developer ID and not
 * notarized, so macOS blocks the first launch until the user clicks "Open Anyway" in System
 * Settings. The page and the article say so while NOTARIZED is false. 0.2.0 (build 12) was
 * signed "Developer ID Application: University of Michigan" and notarized, but it calls the
 * citation endpoint the app has since left.
 */
export const CITE_APP = {
    name: 'GLKB Cite',
    version: '1.0.0',
    file: 'GLKB-Cite-1.0.0.dmg',
    sizeLabel: '4.0 MB',
    minMacOS: 'macOS 13 Ventura',
    released: 'November 2026',
    notarized: false,
};

export const CITE_PAGE_PATH = '/cite';
export const CITE_GUIDE_PATH = '/blog/glkb-cite';
export const CITE_DOWNLOAD_URL = `${process.env.PUBLIC_URL || ''}/downloads/${CITE_APP.file}`;
