import { answerFlags, searchFilters } from '../Units/ComposerOptions';

/* A Regenerate or an Edit asks a turn again. It used to go out with no search options at all,
   so `handleSubmit` priced and ran it at the default tier with no filters, ranking or answer
   options — whatever the reader had picked, a Premium question was regenerated as Standard
   (prod report 2026-12-15).

   What a turn was asked with is recorded on its question (`turnOptions`, below) and preferred;
   a turn that does not carry it — one reloaded from the server, which does not store these —
   goes out with what a follow-up from the composer would send right now: the picker's tier,
   the Options drawer's filters and ranking, and its answer options at the turn's level. The
   pipeline and the level are left to the caller (`effort`, and the conversation's mode). */

/** What to record on a turn's question: the options it was sent with. */
export const turnOptionsOf = (searchOptions) => {
    const out = {};
    if (!searchOptions || typeof searchOptions !== 'object') return out;
    if (typeof searchOptions.serviceTier === 'string' && searchOptions.serviceTier) {
        out.serviceTier = searchOptions.serviceTier;
    }
    if (Array.isArray(searchOptions.filters)) out.filters = [...searchOptions.filters];
    if (typeof searchOptions.rankingMode === 'string') out.rankingMode = searchOptions.rankingMode;
    if (Number.isFinite(Number(searchOptions.maxArticles)) && searchOptions.maxArticles !== null
        && searchOptions.maxArticles !== undefined) {
        out.maxArticles = Number(searchOptions.maxArticles);
    }
    return out;
};

/**
 * The `searchOptions` to re-ask a turn with.
 *
 * @param question       the turn's user message
 * @param answer         its assistant message, if any
 * @param serviceTier    the tier picker's current value
 * @param composerOptions the Options drawer's current choices
 * @param effort         the level the turn is re-asked at (for the drawer's "auto" answer options)
 */
export const resubmitSearchOptions = ({
    question, answer, serviceTier, composerOptions, effort,
} = {}) => {
    const stored = question?.turnOptions || {};
    const current = searchFilters(composerOptions);
    const tier = stored.serviceTier || (typeof serviceTier === 'string' ? serviceTier : '');
    /* The answer options the answer itself reports (the Complete frame's, replayed on reload)
       are what the turn asked for; without them, the drawer's. */
    const flags = answer?.answerOptions && typeof answer.answerOptions === 'object'
        ? answer.answerOptions
        : answerFlags(composerOptions, effort);
    return {
        serviceTier: tier,
        filters: Array.isArray(stored.filters) ? stored.filters : current.filters,
        rankingMode: typeof stored.rankingMode === 'string' ? stored.rankingMode : current.rankingMode,
        ...(Number.isFinite(stored.maxArticles) ? { maxArticles: stored.maxArticles } : {}),
        figures: Boolean(flags.figures),
        graph: Boolean(flags.graph),
    };
};
