/**
 * Which polled run a turn's recovery may take its answer from (turnRun.js).
 *
 * prod report 2026-12-15: after a network drop the recovery polled the conversation's session,
 * got the PREVIOUS turn's finished run (the new one had not registered yet), and showed its
 * answer under the new question.
 */
import { createTurnRun, RUN_MINE, RUN_OTHER } from './turnRun';

const run = (patch) => ({ run_id: 'r-new', status: 'running', response: null, ...patch });

describe('a turn that knows its run id', () => {
    it('takes only that run', () => {
        const turn = createTurnRun({ precedingRunIds: ['r-old'] });
        turn.started('r-new');
        expect(turn.claim(run({ status: 'complete', response: 'new answer' }))).toBe(RUN_MINE);
        expect(turn.claim(run({ run_id: 'r-old', status: 'complete', response: 'old answer' }))).toBe(RUN_OTHER);
        expect(turn.claim(run({ run_id: 'r-other' }))).toBe(RUN_OTHER);
    });

    it('keeps the first id it was told', () => {
        const turn = createTurnRun();
        turn.started('r-new');
        turn.started('r-later');
        expect(turn.runId).toBe('r-new');
    });
});

describe('a turn whose stream died before Started', () => {
    it('never takes the previous turn\'s finished run — the reported bug', () => {
        const turn = createTurnRun({ precedingRunIds: ['r-old'] });
        expect(turn.claim(run({ run_id: 'r-old', status: 'complete', response: 'previous answer' })))
            .toBe(RUN_OTHER);
        expect(turn.runId).toBeNull();
    });

    it('never takes a finished run it never saw start, even one it was not told about', () => {
        // A conversation reopened from History: the view never learned the previous run's id.
        const turn = createTurnRun({ precedingRunIds: [null] });
        expect(turn.claim(run({ run_id: 'r-unknown', status: 'complete', response: 'x' }))).toBe(RUN_OTHER);
        expect(turn.claim(run({ run_id: 'r-unknown', status: 'cancelled' }))).toBe(RUN_OTHER);
        expect(turn.claim(run({ run_id: 'r-unknown', status: 'error' }))).toBe(RUN_OTHER);
    });

    it('adopts a run it sees running, and then follows it to the end', () => {
        const turn = createTurnRun({ precedingRunIds: ['r-old'] });
        expect(turn.claim(run({ run_id: 'r-old', status: 'complete' }))).toBe(RUN_OTHER);
        expect(turn.claim(run())).toBe(RUN_MINE);
        expect(turn.runId).toBe('r-new');
        expect(turn.claim(run({ status: 'complete', response: 'new answer' }))).toBe(RUN_MINE);
        expect(turn.claim(run({ run_id: 'r-old', status: 'complete' }))).toBe(RUN_OTHER);
    });

    it('does not adopt a preceding run that still reads as running', () => {
        const turn = createTurnRun({ precedingRunIds: ['r-old'] });
        expect(turn.claim(run({ run_id: 'r-old', status: 'running' }))).toBe(RUN_OTHER);
        expect(turn.runId).toBeNull();
    });

    it('takes nothing without an id', () => {
        const turn = createTurnRun();
        expect(turn.claim(null)).toBe(RUN_OTHER);
        expect(turn.claim(run({ run_id: '' }))).toBe(RUN_OTHER);
    });
});
