/**
 * How a turn finds, stops and replaces its OWN run (prod report 2026-12-15).
 *
 * The rules are unit-tested in turnRun.test.js; what is left is glue inside a component of
 * several thousand lines with a live stream behind it, asserted in the source as the other
 * wiring tests do.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const source = readFileSync(join(__dirname, 'index.jsx'), 'utf-8');
const between = (start, end) => {
    const from = source.indexOf(start);
    expect(from).toBeGreaterThan(-1);
    const to = source.indexOf(end, from);
    expect(to).toBeGreaterThan(from);
    return source.slice(from, to);
};

describe('recovering a turn after the stream drops', () => {
    const submit = () => between('const handleSubmit = async', 'const updateClarificationDraft');

    it('forgets the previous turn\'s run id when a turn starts', () => {
        const body = submit();
        const reset = body.indexOf('runIdRef.current = null;');
        expect(reset).toBeGreaterThan(-1);
        expect(body.indexOf('const turnRun = createTurnRun({ precedingRunIds: [runIdRef.current] });'))
            .toBeLessThan(reset);
        // Before anything is drawn or sent.
        expect(reset).toBeLessThan(body.indexOf('const optimisticRunHistory'));
    });

    it('learns its run id from its own Started frame', () => {
        expect(submit()).toMatch(/case 'started':\s*turnRun\.started\(update\.runId\);/);
    });

    it('polls an investigation by the turn\'s run id, never the shared ref', () => {
        const body = submit();
        expect(body).toContain('const run = await llmService.getRun({ runId: turnRun.runId });');
        expect(body).not.toContain('llmService.getRun({ runId: runIdRef.current })');
    });

    it('reads a run polled by session only when it is this turn\'s, and gives up on one that never is', () => {
        const loop = between('let foreignPolls = 0;\n                for (let attempt = 0; attempt < 100; attempt += 1) {',
            'streamOutcome = outcome;');
        const guard = loop.indexOf('turnRun.claim(run) !== RUN_MINE');
        expect(guard).toBeGreaterThan(-1);
        expect(loop).toContain("if (foreignPolls >= FOREIGN_RUN_POLL_LIMIT) { outcome = 'lost'; break; }");
        // Before anything of the run is used.
        expect(guard).toBeLessThan(loop.indexOf('applyRunProgress(run, investigateEnabled);'));
        expect(guard).toBeLessThan(loop.indexOf("run?.status === 'cancelled'"));
        expect(guard).toBeLessThan(loop.indexOf("run.status === 'complete' || run.response"));
    });

    it('a background follow-up does the same', () => {
        const turn = between('const runBackgroundTurn = async', 'const stableRunBackgroundTurn');
        expect(turn).toMatch(/case 'started':\s*turnRun\.started\(update\.runId\);/);
        const guard = turn.indexOf('turnRun.claim(run) !== RUN_MINE');
        expect(guard).toBeGreaterThan(-1);
        expect(guard).toBeLessThan(turn.indexOf("if (run && (run.status === 'complete' || run.response)) {"));
    });
});

describe('Stop before the run has a name', () => {
    const stop = () => between('const handleStopStreaming = useCallback(() => {', 'const renderMessages = () => {');

    it('keeps the socket open, so the Started frame that names the run still arrives', () => {
        const body = stop();
        const branch = between('if (awaitingStart) {', 'if (runId) {\n            llmService.cancelRun(runId');
        expect(body).toContain('const awaitingStart = Boolean(pendingStreamId) && !runId && !isGuest');
        expect(branch).toContain('stopRequestedStreamRef.current = pendingStreamId;');
        // It returns before the ordinary Stop's abort; the only abort in it is the fallback's.
        expect(branch.trim().endsWith('return;\n        }')).toBe(true);
        const fallback = branch.indexOf('window.setTimeout(async () => {');
        expect(fallback).toBeGreaterThan(-1);
        expect(branch.indexOf('abortControllerRef.current.abort()')).toBeGreaterThan(fallback);
    });

    it('the fallback lets go only if Started never dealt with it, and cancels only this turn\'s run', () => {
        const branch = between('if (awaitingStart) {', 'if (runId) {\n            llmService.cancelRun(runId');
        expect(branch).toContain('if (stopRequestedStreamRef.current !== pendingStreamId) return;');
        expect(branch).toMatch(/if \(run\?\.run_id && turn\.claim\(run\) === RUN_MINE\) \{\s*if \(run\.status === 'running'\) \{/);
    });

    it('the submit cancels the run by the id its Started frame names, then lets go', () => {
        const started = between('if (stopRequestedStreamRef.current === streamId) {', '/* The Started frame\'s phase');
        expect(started).toContain('stoppedAtStart = true;');
        expect(started).toMatch(/llmService\.cancelRun\(update\.runId, \{\s*investigate: investigateEnabled,/);
        expect(started.indexOf('llmService.cancelRun(update.runId'))
            .toBeLessThan(started.indexOf('abortController.abort();'));
        // Frames behind Started in the same chunk are not drawn.
        expect(between('let stoppedAtStart = false;', 'trackQuerySubmitSuccess(update);'))
            .toContain('if (stoppedAtStart) return;');
    });
});
