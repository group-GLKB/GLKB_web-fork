/* IndexNow: tells Bing, Yandex, Naver, Seznam and the other IndexNow engines that glkb.org's
   public pages changed, so they recrawl them sooner. Google does not take part in IndexNow.

   The build does not run this. Run it by hand once a production deploy is live:
     npm run indexnow                                   # dry run: checks, then prints what it would send
     npm run indexnow -- --submit                       # sends every URL in the live sitemap
     npm run indexnow -- --submit https://glkb.org/contact   # sends only these URLs

   Before sending anything it checks that https://glkb.org/<KEY>.txt is live and holds the key, so
   it cannot submit before production serves the key file (public/<KEY>.txt). The key is public by
   design: the engines verify ownership by fetching that file. Submit changed pages only, not the
   same unchanged URLs after every deploy.

   INDEXNOW_SITE points the checks at another origin (e.g. a local copy of build/) for testing;
   --submit refuses anything but https://glkb.org. */
const KEY = 'bff4c60a48d6d0f79227c55eb1433d2c';
const SITE = 'https://glkb.org';
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const keyFile = `${KEY}.txt`;

async function get(url) {
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000) });
    return { status: response.status, text: await response.text() };
}

async function main(argv) {
    const submit = argv.includes('--submit');
    const site = (process.env.INDEXNOW_SITE || SITE).replace(/\/+$/, '');
    if (submit && site !== SITE) throw new Error(`--submit only sends for ${SITE}, not ${site}.`);
    const host = new URL(site).host;

    const key = await get(`${site}/${keyFile}`);
    if (key.status !== 200 || key.text.trim() !== KEY) {
        throw new Error(`${site}/${keyFile} is not live (HTTP ${key.status}). Deploy public/${keyFile} first; nothing was sent.`);
    }

    let urls = argv.filter(arg => !arg.startsWith('--'));
    if (!urls.length) {
        const sitemap = await get(`${site}/sitemap.xml`);
        if (sitemap.status !== 200) throw new Error(`${site}/sitemap.xml returned HTTP ${sitemap.status}; nothing was sent.`);
        urls = [...sitemap.text.matchAll(/<loc>\s*(.*?)\s*<\/loc>/g)].map(match => match[1]);
        // The sitemap always names https://glkb.org; a test origin checks the same paths on itself.
        if (site !== SITE) urls = urls.map(url => site + new URL(url).pathname);
    }
    if (!urls.length) throw new Error('No URLs to send.');
    if (urls.length > 10000) throw new Error(`IndexNow takes at most 10,000 URLs per request, got ${urls.length}.`);
    for (const url of urls) {
        const parsed = new URL(url);
        if (parsed.origin !== site) throw new Error(`${url} is not on ${site}; IndexNow only accepts the key's own host.`);
    }

    const body = { host, key: KEY, keyLocation: `${site}/${keyFile}`, urlList: [...new Set(urls)] };
    if (!submit) {
        console.log(`Dry run: key file is live. Would POST ${body.urlList.length} URL(s) to ${ENDPOINT}:`);
        console.log(JSON.stringify(body, null, 2));
        console.log('Add --submit to send.');
        return;
    }

    const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30000),
    });
    const meaning = {
        200: 'accepted',
        202: 'received; the key is still being verified',
        400: 'bad request',
        403: 'key not valid (key file missing or different)',
        422: 'URLs do not belong to the host, or the key does not match',
        429: 'too many requests; wait before sending again',
    }[response.status] || 'unexpected response';
    console.log(`IndexNow answered HTTP ${response.status} (${meaning}) for ${body.urlList.length} URL(s).`);
    if (response.status !== 200 && response.status !== 202) {
        const text = (await response.text()).slice(0, 500);
        if (text) console.log(text);
        process.exitCode = 1;
    }
}

module.exports = { KEY, keyFile };
if (require.main === module) {
    main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}
