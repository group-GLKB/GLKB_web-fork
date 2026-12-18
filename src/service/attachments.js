/**
 * Files attached to a chat question: images, PDFs, code, notebooks, Office files, text
 * (2026-10-04; any type since round 2).
 *
 * A file is uploaded the moment it is picked — `POST /api/v1/attachments` — and the question
 * then carries only the ids it got back (`attachments: [id]` on the chat stream). The backend
 * checks each file's real type, extracts a PDF's text, and keeps the file with its owner; a
 * reload shows the attachments again from the conversation's history.
 *
 * Any type goes to the backend, which reads it as a picture or as text (see below).
 * Signed-in readers only: a guest's question has no owner to keep a file for. AI Chat takes any
 * type; Investigate (deep research, since 2026-11-02) takes documents only — it reads them as
 * text to shape the research and relate them to the literature, and has no use for a picture
 * (`INVESTIGATE_ATTACH_LIMITS`). Both composers enforce that before anything is uploaded or
 * sent; the backend refuses it anyway (`INVESTIGATE_DOCUMENTS_ONLY`).
 *
 * Everything that talks to the API, checks a file, or turns an error into words lives here, so
 * the home composer and the chat composer behave the same.
 */
// The configured instance: it carries `baseURL` (the reorg-api prefix) and the JWT.
import axios from '../utils/axiosConfig';
import { formatBytes, normalizeAttachment } from '../utils/attachmentList';

// The shape helpers have no dependencies (history parsing imports them without axios).
export {
    attachmentIdsOf,
    attachmentMetaText,
    defaultQuestionFor,
    formatBytes,
    formatLabelForName,
    isCodeFormat,
    normalizeAttachment,
    normalizeAttachmentList,
} from '../utils/attachmentList';

export const ATTACHMENTS_ENDPOINT = '/api/v1/attachments';

/* Images go to the model as pictures; every other file is turned into text by the backend
   (glkb-backend `attachment_service`, MarkItDown for Office files and notebooks) — the way
   Claude, ChatGPT and Open WebUI / LibreChat ("upload as text") handle documents and code. So
   the client sends any type and lets the backend decide; it only turns away what can never be
   read as text or as a picture (media, archives, executables). */
export const IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
export const PDF_MIME_TYPE = 'application/pdf';

// The backend's limits, checked here too so a file that cannot be sent is never uploaded.
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_FILE_BYTES = 30 * 1024 * 1024;
export const MAX_IMAGES_PER_MESSAGE = 5;
export const MAX_FILES_PER_MESSAGE = 10;
/* The model reads an image at most 2048 px on its long side, so anything larger is resized here
   before it is uploaded: a phone photo shrinks from several MB to a few hundred KB and the model
   sees exactly the same picture. */
export const MAX_IMAGE_EDGE = 2048;
/* nginx in front of /reorg-api accepts request bodies up to 1 MB. A file larger than this goes
   up in chunks of this size (`/attachments/uploads`), each a request of its own. */
export const CHUNK_THRESHOLD_BYTES = 768 * 1024;
const CHUNK_RETRIES = 2;
/* A paste longer than this becomes an attachment ("Pasted text.txt") instead of filling the
   message box — as Claude does with long pastes. */
export const LONG_PASTE_CHARS = 4000;
export const PASTED_TEXT_NAME = 'Pasted text.txt';

export const GUEST_ATTACH_REASON = "Sign in to attach files — it's free.";
/* Extra effort's (Investigate's) "+" and the note when an image is waiting on an Extra question
   (attached at Medium, then the effort switched), which holds the send back until it is removed. */
export const INVESTIGATE_ATTACH_LABEL = 'Attach a document (PDF, Word, text)';
export const INVESTIGATE_IMAGES_NOTE = 'Images work at Medium — Extra reads documents (PDF, Word, text).';
export const UNSUPPORTED_TYPE_MESSAGE = "This file type can't be attached.";

const EXTENSION_MIME = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    pdf: PDF_MIME_TYPE,
};

// Never text, never a picture the model reads: refused before anything is uploaded.
const BLOCKED_EXTENSIONS = new Set([
    'exe', 'dll', 'so', 'dylib', 'bin', 'iso', 'dmg', 'zip', 'tar', 'gz', '7z', 'rar', 'jar', 'apk',
]);

export const extensionOf = (name) => {
    const text = String(name || '');
    const dot = text.lastIndexOf('.');
    return dot > 0 && dot < text.length - 1 ? text.slice(dot + 1).toLowerCase() : '';
};

/** The file's MIME type, from the browser or (when it reports none) the extension. */
export const mimeTypeOf = (file) => {
    const reported = String(file?.type || '').trim().toLowerCase();
    if (reported) return reported === 'image/jpg' ? 'image/jpeg' : reported;
    return EXTENSION_MIME[extensionOf(file?.name)] || '';
};

/** 'image' | 'pdf' | 'file' — every file is something; whether it can be read is the backend's call. */
export const kindOf = (file) => {
    const mime = mimeTypeOf(file);
    if (IMAGE_MIME_TYPES.includes(mime)) return 'image';
    if (mime === PDF_MIME_TYPE) return 'pdf';
    return 'file';
};


/** Why this one file cannot be attached, or null when it can. */
export const validateFile = (file) => {
    const mime = mimeTypeOf(file);
    if (mime.startsWith('video/') || mime.startsWith('audio/') || BLOCKED_EXTENSIONS.has(extensionOf(file?.name))) {
        return UNSUPPORTED_TYPE_MESSAGE;
    }
    const size = Number(file?.size) || 0;
    if (kindOf(file) === 'image') {
        return size > MAX_IMAGE_BYTES ? `Images can be up to ${formatBytes(MAX_IMAGE_BYTES)}.` : null;
    }
    return size > MAX_FILE_BYTES ? `Files can be up to ${formatBytes(MAX_FILE_BYTES)}.` : null;
};

/* A Literature Review's own papers (glkb-backend literature_review.py MAX_PAPERS): documents
   only — a picture has no text to review — and up to 50 of them. The file picker offers the
   formats a paper comes in; the backend reads any of them as text (PDF, Word including the old
   .doc, LaTeX, RTF, OpenDocument, Markdown, plain text, HTML). */
export const REVIEW_PAPER_LIMITS = {
    maxFiles: 50,
    maxImages: 0,
    per: 'review',
    imageNotice: "Pictures can't be used as papers — add the paper's PDF or document.",
};
export const PAPER_ACCEPT = '.pdf,.doc,.docx,.tex,.latex,.rtf,.odt,.txt,.md,.markdown,.html,.htm';
export const PAPER_FORMATS_TEXT = 'PDF, Word (.docx, .doc), LaTeX (.tex), RTF, OpenDocument or text';

/* An Investigate question's files (glkb-backend: the deep-research stream's `attachments`):
   a chat message's ten, but documents only — the backend refuses an image there. An image
   dropped or pasted on Investigate is turned away before it is uploaded, with the reason.
   The picker offers documents, spreadsheets, slides and the text and code formats the backend
   names (attachment_convert.py); a file outside the list can still be dropped, and the backend
   reads anything that decodes as text. */
export const INVESTIGATE_ATTACH_LIMITS = {
    maxFiles: MAX_FILES_PER_MESSAGE,
    maxImages: 0,
    per: 'message',
    imageNotice: INVESTIGATE_IMAGES_NOTE,
};
export const DOCUMENT_ACCEPT = [
    'pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'odt', 'rtf', 'epub', 'ipynb',
    'txt', 'md', 'markdown', 'rst', 'tex', 'latex', 'bib', 'html', 'htm', 'xml', 'log',
    'csv', 'tsv', 'json', 'jsonl', 'yaml', 'yml', 'toml',
    'py', 'r', 'rmd', 'qmd', 'js', 'ts', 'java', 'go', 'rs', 'c', 'h', 'cpp', 'm', 'jl', 'sh', 'sql',
    'fasta', 'fa', 'fastq', 'vcf', 'bed', 'gff', 'gtf', 'sam', 'pdb', 'nf', 'smk',
].map((ext) => `.${ext}`).join(',');
// The "+" on Investigate, in both composers: what it says and which files the picker offers.
export const INVESTIGATE_ATTACH = {
    label: INVESTIGATE_ATTACH_LABEL,
    itemLabel: 'Add documents',
    itemHint: 'PDF, Word, PowerPoint, Excel or text',
    accept: DOCUMENT_ACCEPT,
};

/**
 * Which of `files` fit beside the attachments already on the message (`existing`, each with a
 * `kind`; leave out the ones that failed). Files past the limits — a chat message's by default,
 * or `limits` ({ maxFiles, maxImages, per }) — are left out and `notice` says why. A file that
 * fails `validateFile` is still accepted, so it can be shown with its reason — but it takes none
 * of the message's places. Where images are not taken at all (`maxImages: 0`), `imageNotice`
 * says why.
 */
export const planAdditions = (existing, files, {
    maxFiles = MAX_FILES_PER_MESSAGE, maxImages = MAX_IMAGES_PER_MESSAGE, per = 'message',
    imageNotice = REVIEW_PAPER_LIMITS.imageNotice,
} = {}) => {
    const list = Array.from(files || []);
    let total = (existing || []).length;
    let images = (existing || []).filter((item) => item?.kind === 'image').length;
    const accepted = [];
    let notice = null;
    list.forEach((file) => {
        if (validateFile(file)) {
            accepted.push(file);
            return;
        }
        const kind = kindOf(file);
        if (kind === 'image' && maxImages === 0) {
            notice = imageNotice;
            return;
        }
        if (total >= maxFiles) {
            notice = `Up to ${maxFiles} files per ${per}.`;
            return;
        }
        if (kind === 'image' && images >= maxImages) {
            notice = `Up to ${maxImages} images per ${per}.`;
            return;
        }
        accepted.push(file);
        total += 1;
        if (kind === 'image') images += 1;
    });
    return { accepted, notice };
};

/** A long pasted text as the file it is attached as. */
export const pastedTextFile = (text) => {
    const body = String(text || '');
    try {
        return new File([body], PASTED_TEXT_NAME, { type: 'text/plain', lastModified: Date.now() });
    } catch (error) {
        const blob = new Blob([body], { type: 'text/plain' });
        blob.name = PASTED_TEXT_NAME;
        return blob;
    }
};

/**
 * What a paste should attach: every file it carries (any type), or — when it carries none and
 * `longText` is allowed — its text as "Pasted text.txt" once it is longer than LONG_PASTE_CHARS.
 * An empty list means "let the paste through".
 */
export const pastedAttachments = (clipboardData, { longText = true } = {}) => {
    if (!clipboardData) return [];
    const fromFiles = Array.from(clipboardData.files || []);
    const files = fromFiles.length
        ? fromFiles
        : Array.from(clipboardData.items || [])
            .filter((item) => item?.kind === 'file')
            .map((item) => item.getAsFile?.())
            .filter(Boolean);
    if (files.length) return files;
    if (!longText) return [];
    let text = '';
    try { text = clipboardData.getData?.('text/plain') || clipboardData.getData?.('text') || ''; } catch (error) { text = ''; }
    return text.length > LONG_PASTE_CHARS ? [pastedTextFile(text)] : [];
};

const canvasToBlob = (canvas, type, quality) => new Promise((resolve) => {
    try {
        canvas.toBlob((blob) => resolve(blob || null), type, quality);
    } catch (error) {
        resolve(null);
    }
});

const ALPHA_SAMPLE_EDGE = 256;

const newCanvas = (width, height) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    return canvas;
};

/**
 * Whether a decoded image has see-through pixels. Read from a small copy (at most 256 px on its long
 * side): enough to find a transparent background, and cheap. False when this browser will not let
 * the page read a canvas back.
 */
export const hasTransparentPixels = (bitmap) => {
    try {
        const scale = Math.min(1, ALPHA_SAMPLE_EDGE / Math.max(bitmap.width, bitmap.height));
        const canvas = newCanvas(bitmap.width * scale, bitmap.height * scale);
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return false;
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
        for (let i = 3; i < data.length; i += 4) {
            if (data[i] < 255) return true;
        }
        return false;
    } catch (error) {
        return false;
    }
};

/**
 * What is uploaded for a picture.
 *
 * - The file itself when its long side is within MAX_IMAGE_EDGE and it has no transparency (or it is
 *   not an image, or a GIF, or this browser cannot decode it here).
 * - A copy on WHITE when it has transparent pixels (analytics list item 14, 2026-12-18): a paper
 *   screenshot with a transparent background — a region copied from a PDF viewer, a figure copied
 *   from a web page — went to the model as it was, the model saw the transparency as black, and black
 *   text on it read as "a black bar" or "blank". The page shows the picture on white, so white is
 *   what the reader saw.
 * - A resized copy when its long side is over MAX_IMAGE_EDGE, on white too.
 *
 * PNG stays PNG (figures with text stay sharp); JPEG and WebP become JPEG at quality 0.9. A resize
 * alone is kept only when it is smaller than the original. A flattened copy is always used, unless it
 * would be over MAX_IMAGE_BYTES as a PNG, when it goes as JPEG. Never throws: anything that fails
 * uploads the original, and the backend's size limit still applies.
 */
export const resizeImageIfNeeded = async (file) => {
    // A GIF goes up as it is: a canvas would keep only its first frame.
    if (kindOf(file) !== 'image' || mimeTypeOf(file) === 'image/gif') return file;
    if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return file;
    let bitmap = null;
    try {
        bitmap = await createImageBitmap(file);
        const longest = Math.max(bitmap.width, bitmap.height);
        if (!longest) return file;
        const mime = mimeTypeOf(file);
        const resize = longest > MAX_IMAGE_EDGE;
        // A JPEG has no alpha channel to look at.
        const flatten = mime !== 'image/jpeg' && hasTransparentPixels(bitmap);
        if (!resize && !flatten) return file;
        const scale = resize ? MAX_IMAGE_EDGE / longest : 1;
        const canvas = newCanvas(bitmap.width * scale, bitmap.height * scale);
        const context = canvas.getContext('2d');
        if (!context) return file;
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        let keepPng = mime === 'image/png';
        let blob = await canvasToBlob(canvas, keepPng ? 'image/png' : 'image/jpeg', keepPng ? undefined : 0.9);
        if (flatten && keepPng && blob && blob.size > MAX_IMAGE_BYTES) {
            keepPng = false;
            blob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
        }
        if (!blob) return file;
        if (!flatten && blob.size >= (Number(file.size) || Infinity)) return file;
        if (flatten && blob.size > MAX_IMAGE_BYTES) return file;
        const type = keepPng ? 'image/png' : 'image/jpeg';
        const base = String(file.name || 'image').replace(/\.[^.]+$/, '');
        const name = keepPng ? `${base}.png` : `${base}.jpg`;
        try {
            return new File([blob], name, { type, lastModified: Date.now() });
        } catch (error) {
            blob.name = name;
            return blob;
        }
    } catch (error) {
        return file;
    } finally {
        try { bitmap?.close?.(); } catch (error) { /* already released */ }
    }
};

const detailOf = (error) => {
    const data = error?.response?.data;
    if (typeof data === 'string') {
        try {
            return JSON.parse(data)?.detail ?? null;
        } catch (parseError) {
            return null; // an HTML page from the proxy, not ours to show
        }
    }
    return data?.detail ?? null;
};

/** The words for an upload that did not work: the backend's own message when it sent one. */
export const attachmentErrorMessage = (error) => {
    if (typeof error?.attachmentMessage === 'string') return error.attachmentMessage;
    const detail = detailOf(error);
    if (detail && typeof detail === 'object' && typeof detail.message === 'string' && detail.message.trim()) {
        return detail.message.trim();
    }
    if (typeof detail === 'string' && detail.trim() && !detail.trim().startsWith('<')) {
        return detail.trim();
    }
    const status = Number(error?.response?.status);
    if (status === 413) return 'This file is too large to upload.';
    if (status === 415) return UNSUPPORTED_TYPE_MESSAGE;
    if (status === 507) return 'There is no room to store this file right now. Please try again later.';
    if (status === 401 || status === 403) return 'Sign in to attach files.';
    if (!error?.response) return 'Upload failed — check your connection and try again.';
    return 'Upload failed. Please try again.';
};

/** The code the backend refused an upload with (`detail.code`), or null. */
export const attachmentErrorCode = (error) => {
    const detail = detailOf(error);
    return detail && typeof detail === 'object' && typeof detail.code === 'string' ? detail.code : null;
};

const asAttachment = (data) => {
    const attachment = normalizeAttachment(data);
    if (!attachment) {
        const error = new Error('Upload returned no attachment');
        error.attachmentMessage = 'Upload failed. Please try again.';
        throw error;
    }
    return attachment;
};

const canceled = (error, signal) => Boolean(
    signal?.aborted || error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError',
);

// Worth another try: the network, a timeout, the server's own trouble. A 4xx is an answer.
const retryable = (error) => {
    const status = Number(error?.response?.status);
    if (!error?.response) return true;
    return status >= 500 || status === 408 || status === 429;
};

const abortedError = () => {
    const error = new Error('canceled');
    error.name = 'CanceledError';
    error.code = 'ERR_CANCELED';
    return error;
};

/**
 * Upload in chunks (`/attachments/uploads`), for a file over CHUNK_THRESHOLD_BYTES: nginx in
 * front of the API takes at most 1 MB per request. Start the upload, send each slice in order
 * (a failed slice is retried up to CHUNK_RETRIES times), then complete it — which answers like
 * the single-shot upload.
 */
export const uploadInChunks = async (file, { onProgress, signal, name } = {}) => {
    const total = Number(file?.size) || 0;
    const init = await axios.post(`${ATTACHMENTS_ENDPOINT}/uploads`, {
        filename: name || file?.name || 'file',
        size_bytes: total,
    }, { signal });
    const uploadId = init?.data?.upload_id;
    const chunkBytes = Number(init?.data?.chunk_bytes) || CHUNK_THRESHOLD_BYTES;
    const chunkCount = Number(init?.data?.chunk_count) || Math.max(1, Math.ceil(total / chunkBytes));
    if (!uploadId) {
        const error = new Error('Upload could not start');
        error.attachmentMessage = 'Upload failed. Please try again.';
        throw error;
    }
    const base = `${ATTACHMENTS_ENDPOINT}/uploads/${encodeURIComponent(uploadId)}`;
    let sent = 0;
    for (let index = 0; index < chunkCount; index += 1) {
        if (signal?.aborted) throw abortedError();
        const slice = file.slice(index * chunkBytes, Math.min(total, (index + 1) * chunkBytes));
        const size = Number(slice?.size) || 0;
        const sentBefore = sent; // a constant for the progress callback below
        for (let attempt = 0; ; attempt += 1) {
            try {
                // eslint-disable-next-line no-await-in-loop
                await axios.put(`${base}/chunks/${index}`, slice, {
                    signal,
                    headers: { 'Content-Type': 'application/octet-stream' },
                    onUploadProgress: (event) => {
                        if (!onProgress || !total) return;
                        const loaded = Math.min(size, Number(event?.loaded) || 0);
                        onProgress(Math.min(1, (sentBefore + loaded) / total));
                    },
                });
                break;
            } catch (error) {
                if (canceled(error, signal) || attempt >= CHUNK_RETRIES || !retryable(error)) throw error;
            }
        }
        sent += size;
        if (onProgress && total) onProgress(Math.min(1, sent / total));
    }
    const done = await axios.post(`${base}/complete`, null, { signal });
    return asAttachment(done?.data);
};

/**
 * Upload one file. Resolves to the normalized attachment; rejects with the axios error (read it
 * with `attachmentErrorMessage`). `onProgress` gets 0..1. Small files go up in one request,
 * larger ones in chunks (`uploadInChunks`).
 */
export const uploadAttachment = async (file, { onProgress, signal } = {}) => {
    const name = file?.name || (kindOf(file) === 'image' ? 'image' : 'file');
    if ((Number(file?.size) || 0) > CHUNK_THRESHOLD_BYTES) {
        return uploadInChunks(file, { onProgress, signal, name });
    }
    const form = new FormData();
    form.append('file', file, name);
    const response = await axios.post(ATTACHMENTS_ENDPOINT, form, {
        signal,
        onUploadProgress: (event) => {
            if (!onProgress) return;
            const total = Number(event?.total) || Number(file?.size) || 0;
            if (total > 0) onProgress(Math.min(1, Number(event.loaded || 0) / total));
        },
    });
    return asAttachment(response?.data);
};

/** Delete an uploaded file that was never sent. Fire-and-forget: a failure changes nothing. */
export const deleteAttachment = (id) => {
    if (!id) return Promise.resolve();
    return axios.delete(`${ATTACHMENTS_ENDPOINT}/${encodeURIComponent(id)}`).catch(() => {});
};

/* Object URLs for attachments shown in the conversation, by id. `<img src>` cannot carry the JWT,
   so the bytes are fetched once and kept for the page's life — re-renders and re-opened
   conversations reuse them. Bounded, oldest first out (and revoked). */
const OBJECT_URL_LIMIT = 60;
const objectUrls = new Map(); // id -> Promise<string>

const remember = (id, promise) => {
    objectUrls.delete(id);
    objectUrls.set(id, promise);
    while (objectUrls.size > OBJECT_URL_LIMIT) {
        const [oldestId, oldest] = objectUrls.entries().next().value;
        objectUrls.delete(oldestId);
        Promise.resolve(oldest).then((url) => {
            try { URL.revokeObjectURL(url); } catch (error) { /* nothing to free */ }
        }).catch(() => {});
    }
    return promise;
};

/** Seed the cache from a file this tab just uploaded, so the sent message needs no download. */
export const primeAttachmentUrl = (id, blob) => {
    if (!id || !blob || typeof URL?.createObjectURL !== 'function') return;
    if (objectUrls.has(String(id))) return;
    try {
        remember(String(id), Promise.resolve(URL.createObjectURL(blob)));
    } catch (error) {
        /* no object URLs here: the bubble downloads it instead */
    }
};

/** An object URL for the attachment's bytes. Rejects (and is not cached) when it cannot be read. */
export const attachmentObjectUrl = (id) => {
    const key = String(id || '');
    if (!key) return Promise.reject(new Error('no attachment id'));
    const cached = objectUrls.get(key);
    if (cached) return cached;
    const promise = axios.get(`${ATTACHMENTS_ENDPOINT}/${encodeURIComponent(key)}/content`, {
        responseType: 'blob',
    }).then((response) => URL.createObjectURL(response.data));
    remember(key, promise);
    promise.catch(() => {
        if (objectUrls.get(key) === promise) objectUrls.delete(key);
    });
    return promise;
};

/** Test hook: forget every cached URL. */
export const resetAttachmentUrlCache = () => {
    objectUrls.clear();
};
