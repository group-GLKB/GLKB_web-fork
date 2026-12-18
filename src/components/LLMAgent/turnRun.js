/* Which run a turn's recovery may take its answer from.

   When the stream of a turn dies, the turn asks the server for its run — by session id, which is
   the conversation's, not the turn's. Until the new run has registered (the agent names it on
   its `Started` frame), the latest run on that session is the PREVIOUS turn's, finished, and its
   answer used to be pasted in as the answer to the new question (prod report 2026-12-15).

   A polled run is taken as this turn's only when that can be shown:
   - the turn knows its run id (from `Started`, or adopted below) and the run carries it; or
   - the id is not known yet, and the run is RUNNING and is not one known to precede the turn.
     A conversation never starts a turn while one of its runs is still running (the submit
     refuses, the backend holds a per-conversation lock), so a run seen running on its session
     after this request went out is this turn's. Its id is adopted from then on.
   A finished run whose id the turn never learned cannot be told from the previous turn's, so it
   is not taken: the caller shows its ordinary failure state instead of someone else's answer. */

export const RUN_MINE = 'mine';
export const RUN_OTHER = 'other';

export const createTurnRun = ({ precedingRunIds = [] } = {}) => {
    const preceding = new Set(precedingRunIds.filter(Boolean).map(String));
    let runId = null;
    return {
        /** The run id the turn has learned, or null. */
        get runId() {
            return runId;
        },
        /** The id the run announced on its `Started` frame. */
        started(id) {
            if (id && !runId) runId = String(id);
        },
        /** RUN_MINE when `run` is provably this turn's, RUN_OTHER otherwise. */
        claim(run) {
            const id = run?.run_id ? String(run.run_id) : '';
            if (!id) return RUN_OTHER;
            if (runId) return id === runId ? RUN_MINE : RUN_OTHER;
            if (preceding.has(id)) return RUN_OTHER;
            if (run.status === 'running') {
                runId = id;
                return RUN_MINE;
            }
            return RUN_OTHER;
        },
    };
};

/* How many polls a recovery waits for its own run to appear before it gives up on it. The
   session keeps answering with the previous turn's run until this one registers, which takes
   seconds; a request that never reached the server never registers at all. */
export const FOREIGN_RUN_POLL_LIMIT = 10;
