import axios from '../utils/axiosConfig';
import { followupRouteOf, followupRouteText } from './followupRoute';
import { effortForRequest, effortOf } from './effortLevels';
import { PHASE_PERCENT_FLOOR } from './investigatePhases';
import { humanizeTrace } from './traceLabel';

const DEFAULT_STREAM_ENDPOINT = '/api/v1/new-llm-agent/stream';
const INVESTIGATE_STREAM_ENDPOINT = process.env.REACT_APP_INVESTIGATE_STREAM_ENDPOINT || '/api/v1/deep-research/stream';
const INVESTIGATE_CLARIFY_ENDPOINT = process.env.REACT_APP_INVESTIGATE_CLARIFY_ENDPOINT || '/api/v1/deep-research/clarify';
const INVESTIGATE_RUN_ENDPOINT = process.env.REACT_APP_INVESTIGATE_RUN_ENDPOINT || '/api/v1/deep-research/run';
// Cap on the references a deep-research answer returns. The backend accepts up to 100.
export const INVESTIGATE_MAX_REFERENCES = 50;

const INVESTIGATE_API_BASE_URL = (process.env.REACT_APP_INVESTIGATE_API_BASE_URL || '').trim().replace(/\/+$/, '');

const normalizePath = (path = '') => {
    if (!path || typeof path !== 'string') return '';
    if (/^(https?:)?\/\//i.test(path)) return path;
    return path.startsWith('/') ? path : `/${path}`;
};

const resolveInvestigateUrl = (endpoint, fallback) => {
    const normalizedEndpoint = normalizePath(endpoint || fallback);
    if (!normalizedEndpoint) return fallback;
    if (/^(https?:)?\/\//i.test(normalizedEndpoint)) return normalizedEndpoint;
    if (!INVESTIGATE_API_BASE_URL) return normalizedEndpoint;
    return `${INVESTIGATE_API_BASE_URL}${normalizedEndpoint}`;
};

const resolveInvestigateStreamUrl = () =>
    resolveInvestigateUrl(INVESTIGATE_STREAM_ENDPOINT, DEFAULT_STREAM_ENDPOINT);

/**
 * A request the backend turned away BEFORE the stream opened, read out of the HTTP error:
 * `{ status, code, message, ...detail }`, or null for anything else (a dropped connection, an
 * abort, a 5xx with no detail).
 *
 * Credits and guest limits are checked before the agent runs, so a refusal is always an HTTP
 * error rather than an SSE frame (glkb-backend docs/frontend-credits.md):
 *   429 INSUFFICIENT_CREDITS  { message, required, remaining, cheaper_option }
 *   429 GUEST_LIMIT_REACHED   { message, pipeline, limit, used, resets_at }
 *   403 GUEST_LOGIN_REQUIRED  { message, reason }
 *   503 CREDITS_BUSY          retried once by `chat`
 *   400 / 422                 a string or a validation list
 *
 * The stream is posted with `responseType: 'text'`, so the body arrives as a string and has to
 * be parsed here; a JSON body (other requests) is used as is.
 */
/* Run polling and cancel need the run owner's JWT, so a guest — whose runs have no owner —
   cannot use them: the backend answers 401, and the axios interceptor treats a signed-out 401
   as "send them to /login", which would throw a guest out of the very chat they were using. So
   neither is sent without a token. Polling reads as a run the server does not have (a 404, the
   callers' "lost"), and Stop only lets go of the stream. */
const hasStoredToken = () => {
    try {
        return Boolean(localStorage.getItem('access_token'));
    } catch (error) {
        return false;
    }
};

/* A guest's requests have to carry the `glkb_guest` cookie: the backend counts a guest's
   credits per browser by it (`deps.get_guest_id`), and the API is on another site than the
   page, so the browser leaves the cookie off — and ignores the one the answer sets — unless the
   request is sent with credentials. Without it every guest question arrived as a new browser
   and the per-browser allowance never ran out (prod report 2026-12-15). The backend sets the
   cookie `SameSite=None; Secure; HttpOnly` and answers CORS with credentials allowed. Only
   without a token: a signed-in request is identified by its JWT. */
export const guestCookieConfig = () => (hasStoredToken() ? {} : { withCredentials: true });

const runUnavailableToGuests = () => {
    const error = new Error('A guest\'s run cannot be polled');
    error.response = { status: 404, data: { detail: 'Run polling needs a signed-in account' } };
    return error;
};

export const refusalOf = (error) => {
    const response = error?.response;
    const status = Number(response?.status);
    if (!response || !Number.isFinite(status) || status < 400) return null;
    let body = response.data;
    if (typeof body === 'string') {
        try {
            body = JSON.parse(body);
        } catch (parseError) {
            body = { detail: body };
        }
    }
    const detail = body?.detail;
    if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
        return { ...detail, status, code: detail.code || null, message: detail.message || '' };
    }
    if (typeof detail === 'string') return { status, code: null, message: detail };
    return { status, code: null, message: '' };
};

const resolveInvestigateClarifyUrl = () =>
    resolveInvestigateUrl(INVESTIGATE_CLARIFY_ENDPOINT, '/api/v1/deep-research/clarify');

const resolveInvestigateRunUrl = (runId) => {
    const base = resolveInvestigateUrl(INVESTIGATE_RUN_ENDPOINT, '/api/v1/deep-research/run');
    if (!runId) return base;
    return `${base.replace(/\/+$/, '')}/${encodeURIComponent(runId)}`;
};

// Phase table lives in its own dependency-free module (the progress panel imports it without
// dragging axios in); re-exported here so existing import sites keep working.
export {
    INVESTIGATE_PHASE_META,
    INVESTIGATE_PHASE_ORDER,
    PHASE_PERCENT_FLOOR,
    phaseIndex,
    phasePercentCap,
} from './investigatePhases';

// Use the shared axios instance (baseURL + JWT interceptors from axiosConfig).
// Do NOT use axios.create() — bare clients miss /reorg-api prefix and auth.

/** Pull optional numeric funnel fields from an agent SSE payload. */
export const extractFunnelMetrics = (data = {}) => {
    const detail = data.detail && typeof data.detail === 'object' ? data.detail : {};
    const source = { ...data, ...detail, ...(data.metrics || {}), ...(data.funnel || {}) };
    const pick = (...keys) => {
        for (const key of keys) {
            const value = source?.[key];
            // An absent or blank field just means "not this alias" — keep looking. This used to
            // `return null` here, which aborted the whole chain on the first missing key: every
            // alias after the first was dead unless the first one happened to be present.
            if (value === null || value === undefined || value === '' || value === '-') continue;
            const num = Number(value);
            if (Number.isFinite(num) && num >= 0) return num;
        }
        return null;
    };

    const retrieved = pick('retrieved', 'retrieved_count', 'n_retrieved', 'n_pool', 'Retrieved');
    const screened = pick('screened', 'screened_count', 'n_screened', 'filtered', 'Screened');
    const extracted = pick(
        'extracted',
        'extracted_papers',
        'extracted_count',
        'n_extracted',
        'Extracted',
    );
    // The agent reports this one as `cited_provisional`; a plain `cited` still wins if it shows up.
    const cited = pick(
        'cited',
        'cited_provisional',
        'cited_count',
        'n_cited',
        'citations',
        'Cited',
    );

    if (
        retrieved === null &&
        screened === null &&
        extracted === null &&
        cited === null
    ) {
        return null;
    }

    return { retrieved, screened, extracted, cited };
};

/** Normalize keywords/queries from progress detail. */
export const extractKeywords = (data = {}) => {
    const detail = data.detail && typeof data.detail === 'object' ? data.detail : {};
    const raw =
        data.queries ||
        data.keywords ||
        data.search_keywords ||
        detail.queries ||
        detail.keywords ||
        detail.search_keywords ||
        null;
    if (!raw) return null;
    const list = Array.isArray(raw) ? raw : [raw];
    const out = list
        .map((item) => {
            if (typeof item === 'string') return item.trim();
            if (item && typeof item === 'object') {
                return String(item.query || item.keyword || item.text || item.label || '').trim();
            }
            return '';
        })
        .filter(Boolean);
    return out.length ? Array.from(new Set(out)) : null;
};

/** Normalize paper objects from progress detail. */
export const extractPapers = (data = {}) => {
    const detail = data.detail && typeof data.detail === 'object' ? data.detail : {};
    const raw =
        data.papers ||
        data.articles ||
        detail.papers ||
        detail.articles ||
        detail.reading ||
        null;
    if (!Array.isArray(raw) || !raw.length) return null;
    const out = raw.map((item, index) => {
        if (typeof item === 'string') {
            const pmidMatch = item.match(/\b(\d{5,9})\b/);
            return {
                id: pmidMatch ? pmidMatch[1] : `p-${index}`,
                pmid: pmidMatch ? pmidMatch[1] : null,
                title: item,
                journal: null,
                year: null,
            };
        }
        const pmid = item?.pmid || item?.PMID || item?.id || null;
        return {
            id: String(pmid || item?.title || index),
            pmid: pmid ? String(pmid) : null,
            title: item?.title || item?.name || (pmid ? `PMID ${pmid}` : 'Untitled'),
            journal: item?.journal || item?.journal_name || null,
            year: item?.year || item?.pub_year || null,
        };
    });
    return out.length ? out : null;
};

/** Clamp percent 0-100; null if missing. */
export const normalizePercent = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const num = Number(value);
    if (!Number.isFinite(num)) return null;
    return Math.max(0, Math.min(100, Math.round(num)));
};

/**
 * The live position of a run, read back from `GET /run` rather than off the stream.
 *
 * A reader who reloads (or opens the conversation on another device) is no longer on the
 * socket the progress frames travel down, and the poll that replaces it used to answer
 * "still running" and nothing else. So the panel sat on whatever the tab had saved — frozen
 * at the phase and the counters of the moment the page went away — or, with nothing saved,
 * empty at zero, for the rest of a run that can take fifteen minutes. Both are what the
 * reader means by "it started again".
 *
 * The agent now folds its progress frames into the run record (`service/run_store.py`), and
 * this reads that snapshot back through the SAME extractors the SSE path uses, so the panel
 * cannot disagree with itself depending on how the frame arrived.
 *
 * `started_at` is the agent's epoch SECONDS; the panel's clock is in milliseconds.
 */
export const extractProgress = (progress) => {
    if (!progress || typeof progress !== 'object') return null;
    const detail = progress.detail && typeof progress.detail === 'object' ? progress.detail : {};
    const startedAtSeconds = Number(progress.started_at);
    return {
        phase: progress.phase || detail.phase || null,
        funnel: extractFunnelMetrics(progress),
        keywords: extractKeywords(progress),
        papers: extractPapers(progress),
        percent: normalizePercent(progress.percent ?? detail.percent ?? null),
        label: progress.label || detail.label || '',
        detail,
        startedAt: Number.isFinite(startedAtSeconds) && startedAtSeconds > 0
            ? Math.round(startedAtSeconds * 1000)
            : null,
    };
};

/** Infer investigate phase label from step/content text (Figma stages). */
export const inferInvestigatePhase = (step = '', content = '') => {
    const text = `${step} ${content}`.toLowerCase();
    if (/summary|done —|done -/.test(text)) return 'summary';
    if (/polish|finaliz|placing figures/.test(text)) return 'finalizing';
    if (/verif|check(ing)? every conclusion|evidence.?gate/.test(text)) return 'verifying';
    if (/writ(e|ing)|6-section|investigation report|formulat/.test(text)) return 'writing';
    if (/analyz|organis|organiz|claims|facets|angles|hypothesis/.test(text)) return 'analyzing';
    if (/read(ing)?|fulltext|abstract|fetch_abstract|get_fulltext|paper/.test(text)) return 'reading';
    if (/narrow(ing)? down|screen/.test(text)) return 'screening';
    if (/plan(ning)?\b|investigating/.test(text)) return 'planning';
    if (/search|retriev|keyword|article_search|search_pubmed|clarif/.test(text)) return 'searching';
    if (/start|instruction|mapping|research angles/.test(text)) return 'searching';
    return null;
};

/** Heuristic funnel counts from free-text tool logs when agent omits metrics. */
export const inferFunnelFromText = (lines = []) => {
    const joined = (Array.isArray(lines) ? lines : [lines]).map(String).join('\n');
    const funnel = {
        retrieved: null,
        screened: null,
        extracted: null,
        cited: null,
    };

    const matchNum = (re) => {
        const m = joined.match(re);
        if (!m) return null;
        const n = Number(String(m[1]).replace(/,/g, ''));
        return Number.isFinite(n) ? n : null;
    };

    funnel.retrieved =
        matchNum(/(\d[\d,]*)\s*(?:papers?|articles?)?\s*retriev/i) ||
        matchNum(/retriev(?:ed|ing)?\s*[:=]?\s*(\d[\d,]*)/i) ||
        matchNum(/found\s+(\d[\d,]*)\s*(?:papers?|articles?)/i);
    funnel.screened =
        matchNum(/(\d[\d,]*)\s*(?:papers?|articles?)?\s*screen/i) ||
        matchNum(/screen(?:ed|ing)?\s*[:=]?\s*(\d[\d,]*)/i) ||
        matchNum(/reading\s+(\d[\d,]*)\s*paper/i) ||
        matchNum(/read\s+(\d[\d,]*)\s*paper/i);
    funnel.extracted =
        matchNum(/(\d[\d,]*)\s*(?:papers?|articles?|claims?)?\s*extract/i) ||
        matchNum(/extract(?:ed|ing)?\s*[:=]?\s*(\d[\d,]*)/i) ||
        matchNum(/(\d+)\s*claims?/i);
    funnel.cited =
        matchNum(/(\d[\d,]*)\s*(?:papers?|articles?)?\s*cit/i) ||
        matchNum(/cit(?:ed|ing|ations?)?\s*[:=]?\s*(\d[\d,]*)/i);

    if (
        funnel.retrieved === null &&
        funnel.screened === null &&
        funnel.extracted === null &&
        funnel.cited === null
    ) {
        return null;
    }
    return funnel;
};

/**
 * One parsed SSE frame as the update the chat view consumes, or null for a frame it ignores.
 *
 * Pure, and exported, because a stream is read twice: live, as it arrives, and again when a
 * finished turn is reloaded — the backend stores the frames the reader watched with the
 * answer (`trace` on a history message) and `replayTrace` feeds them back through here, so a
 * reloaded turn is built by the same mapping as the live one rather than by a copy of it.
 */
/** `{figures?: true, graph?: true}` from an agent's `answer_options`; `{}` for anything else. */
export const answerOptionsOf = (value) => {
    if (!value || typeof value !== 'object') return {};
    const out = {};
    if (value.figures === true) out.figures = true;
    if (value.graph === true) out.graph = true;
    return out;
};

/**
 * Why a chat answer's search was cut short, from the agent's `search_limit` on `Complete`:
 * 'context' (the turn's material outgrew the model's context, so it answered from what it had),
 * 'calls' (it reached its cap on model calls), or null — the answer was not cut short, or the
 * value is one this client does not know. Chat only; deep research never sets it.
 */
export const searchLimitOf = (value) => (value === 'context' || value === 'calls' ? value : null);

// The wording an agent marker gets on the Investigate panel. The agent's frames carry one name,
// GLKBAgent, for chat and deep research alike, so the panel says what kind of run it is from the
// stream it is reading, not from the name.
export const INVESTIGATE_AGENT_LABEL = 'Running deep investigation';

export const frameToUpdate = (data, { investigate = false } = {}) => {
    if (!data || typeof data !== 'object') return null;
    const detail = data.detail && typeof data.detail === 'object' ? data.detail : {};
    const funnel = extractFunnelMetrics(data);
    const keywords = extractKeywords(data);
    const papers = extractPapers(data);
    const percent = normalizePercent(
        data.percent ?? data.progress_percent ?? detail.percent ?? null,
    );
    // `data.content` on a tool frame is an internal trace
    // ("[TOOL CALL] article_search | Input: {…}"), so it is mapped to its
    // step.json wording before it can reach the panel as a label.
    const label = data.label || detail.label || data.message
        || humanizeTrace(data.content, investigate ? { agentLabel: INVESTIGATE_AGENT_LABEL } : {}) || '';
    const phase =
        data.phase ||
        detail.phase ||
        data.stage_label ||
        inferInvestigatePhase(data.step || data.type, label);

    // Agent DR progress frames: type === "progress" (or tool_name progress)
    const isProgressFrame =
        data.type === 'progress' ||
        data.tool_name === 'progress' ||
        (data.percent != null && data.phase);

    if (data.step === 'Started') {
        return {
            type: 'started',
            runId: data.run_id || null,
            sessionId: data.session_id || null,
            phase: phase || 'searching',
            funnel,
            percent: percent ?? PHASE_PERCENT_FLOOR.searching,
            keywords,
            papers,
            label: label || 'Starting investigation…',
        };
    } else if (data.type === 'clarification' || data.step === 'Clarifying the question') {
        return {
            type: 'clarification',
            invocationId: data.invocation_id || null,
            stage: data.stage || null,
            reason: data.reason || '',
            questions: Array.isArray(data.questions) ? data.questions : [],
            sessionId: data.session_id || null,
            phase: phase || 'searching',
            funnel,
            percent, // hold bar during clarify
            keywords,
            papers,
        };
    } else if (data.type === 'question_rewritten') {
        // How an Investigate follow-up was read: the agent resolves "what about in mice?" into
        // a standalone question before anything else runs, and the whole report answers THAT
        // question (glkb-agent service/api.py: `step: 'Interpreting the question'`, `original`,
        // `question`). As a plain step it carried no text and showed nothing, so a misread was
        // only discovered when the report landed, minutes later. It now becomes a line in the
        // thoughts and, through `detail.interpreted_as`, a standing line on the progress panel.
        //
        // The phase is pinned to planning: inferring it from the text would read the QUESTION's
        // words ("papers", "analyze", "write") as the run's phase, and phases never go back.
        const rewritten = typeof data.question === 'string' ? data.question.trim() : '';
        const original = typeof data.original === 'string' ? data.original.trim() : '';
        return {
            type: 'step',
            step: data.step || 'Interpreting the question',
            content: rewritten ? `Interpreted as: ${rewritten}` : '',
            phase: 'planning',
            funnel: null,
            percent: null,
            keywords: null,
            papers: null,
            label: '',
            detail: rewritten ? { interpreted_as: rewritten, original_question: original } : {},
            isProgress: false,
        };
    } else if (data.type === 'followup_route') {
        // How the agent chose to answer an Investigate follow-up (service/followupRoute.js):
        // `{step: 'Choosing how to answer', type: 'followup_route', route, reason}`, sent after
        // the follow-up is resolved and before any retrieval, and never on a first turn. It
        // becomes a line in the thoughts and, through `detail.followup_route`, a standing line
        // on the progress panel — and, for `answer_from_prior`, the switch that turns the live
        // view from an investigation into a chat answer.
        //
        // Pinned to planning like `question_rewritten`, and for the same reason: the router's
        // reason is prose ("the report already compares the papers"), not a phase.
        const route = followupRouteOf(data.route);
        const reason = typeof data.reason === 'string' ? data.reason.trim() : '';
        return {
            type: 'step',
            step: data.step || 'Choosing how to answer',
            content: route ? followupRouteText(route, reason) : '',
            phase: 'planning',
            funnel: null,
            percent: null,
            keywords: null,
            papers: null,
            label: '',
            detail: route ? { followup_route: route, followup_reason: reason } : {},
            isProgress: false,
        };
    } else if (data.step === 'Thinking') {
        // The opening line, written by a cheap model while the agent is still
        // on its first turn. It is not the answer and never becomes it — the
        // real text arrives on `Delta`/`Answer` and supersedes it — so it goes
        // to the thought list, not the body.
        return {
            type: 'thinking',
            delta: typeof data.delta === 'string' ? data.delta : '',
        };
    } else if (data.step === 'Delta') {
        // A chunk of the answer as the model writes it. `delta` is the
        // INCREMENT, not the running total, so the client appends. `block`
        // rises on every tool call: in a ReAct loop the model also narrates
        // before each call ("I'll search PubMed for…") and that text streams
        // too, so only the NEWEST block is the answer. See the agent's
        // service/stream_delta.py.
        return {
            type: 'delta',
            block: Number(data.block) || 0,
            delta: typeof data.delta === 'string' ? data.delta : '',
        };
    } else if (data.step === 'Answer') {
        // The finished answer, shipped ahead of the reference/citation
        // payload it used to wait behind. Text only — `Complete` still
        // carries everything, including this same string, so this frame is
        // purely "show it sooner".
        return {
            type: 'answer',
            answer: data.response,
            sessionId: data.session_id || null,
        };
    } else if (data.step === 'Complete') {
        return {
            type: 'final',
            answer: data.response,
            references: data.references || [],
            // Per-citation evidence. Read `direct_citations`, never
            // `citations` — that is an unrelated agent field with a
            // different shape. The backend normalises this name for us
            // on every endpoint, this frame included.
            directCitations: data.direct_citations || [],
            // The statements the answer's in-text knowledge graph is drawn from
            // (components/AnswerGraph). Empty when the agent resolved no entity.
            kgQueryList: Array.isArray(data.kg_query_list) ? data.kg_query_list : [],
            // What an AI Chat turn asked for beyond the answer ({figures, graph}), echoed by the
            // agent; the graph under a chat answer is drawn only when it asked for one.
            answerOptions: answerOptionsOf(data.answer_options),
            // Set when the agent stopped searching early (see searchLimitOf); the answer then
            // offers to ask the same question in Investigate.
            searchLimit: searchLimitOf(data.search_limit),
            // How an Investigate follow-up was answered ('answer_from_prior' | 'incremental' |
            // 'full'), null on a first turn and on every chat turn (service/followupRoute.js).
            // An `answer_from_prior` Complete is a CHAT Complete — this same shape — and the
            // answer is drawn as a chat answer inside the Investigate conversation.
            route: followupRouteOf(data.route),
            // One of GLKB's example questions, answered from its stored answer (backend
            // services/example_answers.py): free, so a guest's question is not counted.
            example: data.example === true,
            // The level the agent resolved the turn to (service/effortLevels.js); '' from an
            // agent that predates efforts.
            effort: effortOf(data.effort),
            messages: data.messages || [],
            sessionId: data.session_id || null,
            trajectory: data.trajectory || null,
            funnel,
            phase: 'summary',
            percent: 100,
            keywords,
            papers,
        };
    } else if (data.step === 'Saved') {
        return {
            type: 'saved',
            historyId: data.history_id,
            sessionId: data.session_id || null,
            invocationId: data.invocation_id || null,
            // The answer's row (chat and Investigate; an Investigate answer has no invocation
            // id) — what the answer graph is asked for by — and the level it was saved at.
            messageId: Number.isFinite(Number(data.message_id)) && data.message_id !== null
                ? Number(data.message_id) : null,
            effort: effortOf(data.effort),
            credits: data.credits || null,
        };
    } else if (data.step === 'Error') {
        return {
            type: 'error',
            error: data.error || data.detail || 'Unknown error',
            credits: data.credits || null,
            funnel,
        };
    } else if (isProgressFrame || data.step) {
        return {
            type: 'step',
            step: data.step || data.phase || 'Processing',
            content: label || data.message || data.content || '',
            phase,
            funnel,
            percent,
            keywords,
            papers,
            label,
            // The frame's remaining structured fields (facets, n_claims,
            // n_conflicted, section/step/total, topic, …). The progress panel
            // renders these as the active step's detail block, so they have to
            // survive the trip instead of being flattened into a label string.
            detail,
            isProgress: Boolean(isProgressFrame),
        };
    }
    return null;
};

export class LLMAgentService {
    constructor() {
        this.messages = [];
    }

    async chat(question, abortController, onUpdate, options = {}) {
        try {
            if (Array.isArray(options.messagesOverride)) {
                this.messages = [...options.messagesOverride];
            } else {
                this.messages.push({
                    role: 'user',
                    content: question,
                });
            }

            let buffer = '';
            let processedLength = 0;

            const processSSEChunk = (chunk) => {
                buffer += chunk;
                const lines = buffer.split('\n');
                buffer = lines.pop() || '';

                for (const line of lines) {
                    if (!line.trim() || !line.startsWith('data: ')) continue;

                    try {
                        const jsonStr = line.substring(6);
                        const data = JSON.parse(jsonStr);
                        const update = frameToUpdate(data, { investigate: investigateEnabled });
                        if (update) onUpdate(update);
                    } catch (e) {
                        console.error('Error parsing stream chunk:', e, 'Line:', line);
                    }
                }
            };

            const sessionId = options.sessionId || null;
            const investigateEnabled = Boolean(options.investigateEnabled);
            const historyId = Number.isFinite(Number(options.historyId))
                ? Number(options.historyId)
                : null;
            const payload = investigateEnabled
                ? {
                    question,
                    messages: Array.isArray(this.messages)
                        ? this.messages.map((msg) => ({
                            role: msg?.role,
                            content: msg?.content,
                        }))
                        : [],
                    history_id: historyId,
                }
                : {
                    question,
                    history_id: historyId,
                };

            if (sessionId) {
                payload.session_id = sessionId;
            }
            if (Number.isFinite(Number(options.maxArticles))) {
                payload.max_articles = Number(options.maxArticles);
            } else if (investigateEnabled) {
                // `max_articles` truncates the REFERENCE list the agent returns
                // (service/api.py: `references = references[:request.max_articles]`); it never
                // reaches retrieval, so raising it costs nothing and only stops hiding sources the
                // run already found. Nothing sets it on the investigate path — the Search Options
                // control that fed it was removed under Investigate — so the request fell through
                // to the backend's schema default of 20 and the panel read "20 Citations" on every
                // deep-research run regardless of how many papers were actually cited.
                payload.max_articles = INVESTIGATE_MAX_REFERENCES;
            }
            // Deep Research drops filters/ranking_mode — it runs its own hybrid retrieval rather
            // than the agent's search tools. Sending them anyway would be worse than useless: the
            // backend PERSISTS filters onto the conversation, so a selection that did nothing for
            // the investigate turn would silently apply to the next ordinary chat turn.
            if (!investigateEnabled) {
                // Send the array even when empty. Omitting it means "no preference", and
                // the backend then keeps the filter stored on the conversation — so an
                // empty list was the one selection the user could never express, and
                // turning "reviews only" back off did nothing (issue #11).
                if (Array.isArray(options.filters)) {
                    payload.filters = options.filters;
                }
                if (typeof options.rankingMode === 'string' && options.rankingMode.trim()) {
                    payload.ranking_mode = options.rankingMode.trim();
                }
                // The answer options (the composer's Options → Include in the answer), only
                // when on: figures embedded from the cited papers, and the knowledge graph.
                if (options.figures) payload.figures = true;
                if (options.graph) payload.graph = true;
            }
            // Uploaded files (service/attachments.js), by id, on BOTH paths, omitted when there
            // are none. AI Chat takes any type; Investigate takes documents only (since
            // 2026-11-02) — the backend refuses an image there with INVESTIGATE_DOCUMENTS_ONLY,
            // and the composers never send one (attachmentBlockedNote holds the send back).
            const attachmentIds = Array.isArray(options.attachments)
                ? options.attachments
                    .map((id) => (typeof id === 'string' || typeof id === 'number' ? String(id).trim() : ''))
                    .filter(Boolean)
                : [];
            if (attachmentIds.length) {
                payload.attachments = attachmentIds;
            }
            // The service tier (service/serviceTiers.js), on BOTH paths: the backend prices the
            // query by it and the agent picks the model. Omitted when blank, which the backend
            // reads as its default (Standard). `model` is never sent — since the credit system
            // the backend answers it with a 422.
            const serviceTier = typeof options.serviceTier === 'string'
                ? options.serviceTier.trim().toLowerCase()
                : '';
            if (serviceTier) {
                payload.service_tier = serviceTier;
            }
            // The effort level (service/effortLevels.js), ONLY when it is not the pipeline's
            // default: Low or High on chat, Max on deep research. Medium and Extra — and anything
            // else, such as the `quick` a queue entry from before the credit system may still
            // carry — leave the field off, so those requests are exactly what they were before
            // efforts existed and a backend that predates them never sees one.
            const effort = effortForRequest(options.effort, investigateEnabled);
            if (effort) {
                payload.effort = effort;
            }
            // "Run a full investigation" under an answer the agent gave from the earlier
            // investigation: the same question again, and the agent skips its follow-up router
            // (glkb-agent docs/investigate-followup-routing.md). Investigate only, and only when
            // asked — absent means false, so every other request is exactly what it was.
            if (investigateEnabled && options.forceFullResearch === true) {
                payload.force_full_research = true;
            }
            // Backend PR #31: email when Deep Research hits Complete
            if (
                investigateEnabled &&
                typeof options.notifyEmail === 'string' &&
                options.notifyEmail.trim()
            ) {
                payload.notify_email = options.notifyEmail.trim();
            }

            const streamEndpoint = investigateEnabled ? resolveInvestigateStreamUrl() : DEFAULT_STREAM_ENDPOINT;

            const post = () => axios.post(streamEndpoint, payload, {
                ...guestCookieConfig(),
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'text/event-stream',
                },
                responseType: 'text',
                signal: abortController.signal,
                onDownloadProgress: (progressEvent) => {
                    const xhr = progressEvent.event?.target || progressEvent.target;
                    const responseText = xhr?.responseText;
                    if (!responseText) return;

                    const chunk = responseText.slice(processedLength);
                    if (!chunk) return;
                    processedLength = responseText.length;
                    processSSEChunk(chunk);
                },
            });
            // 503 CREDITS_BUSY: the balance covers the query but three concurrent charges raced
            // for it; the backend asks for one retry after a second. 503 SERVER_BUSY: the backend
            // ran out of database connections for a moment; it asks for a retry after 5 s. Nothing
            // was taken either way, so the reader never sees these.
            const BUSY_RETRIES = { CREDITS_BUSY: [1000], SERVER_BUSY: [5000, 5000, 10000] };
            for (let attempt = 0; ; attempt += 1) {
                try {
                    await post();
                    break;
                } catch (error) {
                    const waits = BUSY_RETRIES[refusalOf(error)?.code];
                    if (!waits || attempt >= waits.length) throw error;
                    await new Promise((resolve) => setTimeout(resolve, waits[attempt]));
                    // The refused response's body went through the progress handler; the retry
                    // is a new response, read from its start.
                    processedLength = 0;
                    buffer = '';
                }
            }

            // Flush trailing buffer without newline
            if (buffer.trim()) {
                processSSEChunk('\n');
            }
        } catch (error) {
            if (error.name === 'AbortError' || error.code === 'ERR_CANCELED') {
                return;
            }
            console.error('Chat error:', error);
            /* The connection dropped with no HTTP answer (axios's "Network Error": the reader's
               wifi blinking, a laptop waking). The run is still going on the server, and both
               callers poll it back in their catch. An 'error' update here would write
               "Error: Network Error" over an answer that is still being written (2026-11-02). */
            if (!error?.response) {
                error.connectionLost = true;
                throw error;
            }
            const refusal = refusalOf(error);
            onUpdate({
                type: 'error',
                error: refusal?.message || error.message,
                refusal,
            });
            if (refusal) error.refusal = refusal;
            throw error;
        }
    }

    async clarify(payload) {
        const endpoint = resolveInvestigateClarifyUrl();
        const response = await axios.post(endpoint, payload, {
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
            },
        });
        return response.data;
    }

    /**
     * Poll a detached deep-research run after SSE disconnect.
     * GET /api/v1/deep-research/run/{run_id}
     * GET /api/v1/deep-research/run?session_id=...
     */
    async getRun({ runId, sessionId } = {}) {
        if (!hasStoredToken()) throw runUnavailableToGuests();
        if (runId) {
            const endpoint = resolveInvestigateRunUrl(runId);
            const response = await axios.get(endpoint, {
                headers: { Accept: 'application/json' },
            });
            return response.data;
        }
        if (sessionId) {
            const endpoint = resolveInvestigateRunUrl();
            const response = await axios.get(endpoint, {
                params: { session_id: sessionId },
                headers: { Accept: 'application/json' },
            });
            return response.data;
        }
        throw new Error('getRun requires runId or sessionId');
    }

    /**
     * Stop a run on the server.
     *
     * Aborting the SSE only detaches this tab: on BOTH pipelines the backend relay and the
     * agent run are decoupled from the socket so an answer survives a closed tab. Stop
     * therefore left the run spending tokens and minutes on an answer nobody would read —
     * and, worse, left the conversation's exchange unfinished, which is what the sidebar
     * reads as "still answering".
     *
     * The two products have separate routers, and the cancel has to reach the one that owns
     * the relay task: cancelling the agent alone leaves the OTHER service's task parked on a
     * stream that will never produce another frame. Hence `investigate`.
     *
     * Best-effort by nature — the run may have finished a moment earlier, the id may have
     * been evicted — so a failure here must never stop the UI from letting go. The caller
     * aborts the stream regardless.
     */
    async cancelRun(runId, { investigate = false } = {}) {
        if (!runId || !hasStoredToken()) return null;
        const endpoint = investigate
            ? `${resolveInvestigateUrl(INVESTIGATE_RUN_ENDPOINT, '/api/v1/deep-research/run')
                .replace(/\/+$/, '')}/${encodeURIComponent(runId)}/cancel`
            : `/api/v1/new-llm-agent/run/${encodeURIComponent(runId)}/cancel`;
        const response = await axios.post(endpoint, null, {
            headers: { Accept: 'application/json' },
        });
        return response.data;
    }

    async getAnswer(question) {
        try {
            const response = await axios.post('/api/v1/new-llm-agent/chat', {
                question,
                messages: this.messages,
            });

            return {
                answer: response.data.answer,
                references: response.data.references || [],
                directCitations: response.data.direct_citations || [],
                messages: response.data.messages || [],
            };
        } catch (error) {
            console.error('LLM Agent error:', error);
            throw error;
        }
    }

    /**
     * Take a turn and everything after it off a conversation (`POST /rewind`). `target` is
     * `{ messageId }` — the backend's preferred, stable address: the row id of either message
     * of the turn — or `{ invocationId }` (legacy); a bare string is read as an invocation id.
     */
    async rewind(historyId, target) {
        const { messageId = null, invocationId = null } = typeof target === 'string'
            ? { invocationId: target }
            : (target || {});
        const payload = { history_id: historyId };
        if (Number.isInteger(Number(messageId)) && Number(messageId) > 0) {
            payload.message_id = Number(messageId);
        } else {
            payload.invocation_id = invocationId;
        }
        const response = await axios.post('/api/v1/new-llm-agent/rewind', payload);
        return response.data;
    }

    updateMessages(assistantMessage) {
        this.messages.push({
            role: 'assistant',
            content: assistantMessage,
        });
    }

    clearHistory() {
        this.messages = [];
    }
}
