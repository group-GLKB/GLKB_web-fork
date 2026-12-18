/**
 * Which turn a Regenerate or an Edit rewinds (rewindTarget.js).
 *
 * prod report 2026-12-15: an Edit could delete the PREVIOUS exchange on the server (its id was
 * looked up on the message before the question), a stopped or failed answer could not be
 * regenerated at all (no invocation id), and a refetched list was indexed with the screen's index.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { localTurnTarget, serverTurnTarget, turnQuestionIndex } from './rewindTarget';

const q = (content, patch = {}) => ({ role: 'user', content, ...patch });
const a = (content, patch = {}) => ({ role: 'assistant', content, ...patch });

describe('the turn a message belongs to', () => {
    const messages = [q('one'), a('first'), q('two'), a('second')];
    it('is its own question, or the question right before an answer', () => {
        expect(turnQuestionIndex(messages, 2)).toBe(2);
        expect(turnQuestionIndex(messages, 3)).toBe(2);
        expect(turnQuestionIndex([a('orphan')], 0)).toBe(-1);
    });
});

describe('the address the screen already has', () => {
    it('never reaches into the previous turn — the Edit that deleted the earlier exchange', () => {
        // The edited question has no id of its own; the turn BEFORE it does.
        const messages = [q('one', { invocationId: 'inv-1' }), a('first', { invocationId: 'inv-1', messageId: 11 }), q('two'), a('')];
        expect(localTurnTarget(messages, 2)).toBeNull();
    });

    it('prefers a row id, from either message of the turn', () => {
        expect(localTurnTarget([q('one', { id: 21 }), a('x', { id: 22 })], 0)).toEqual({ messageId: 21 });
        expect(localTurnTarget([q('one', { invocationId: 'inv-1' }), a('x', { invocationId: 'inv-1', messageId: 22 })], 0))
            .toEqual({ messageId: 22 });
    });

    it('falls back to the turn\'s invocation id', () => {
        expect(localTurnTarget([q('one', { invocationId: 'inv-1' }), a('x')], 0)).toEqual({ invocationId: 'inv-1' });
    });
});

describe('a turn the screen has no address for (stopped or failed)', () => {
    const screen = [q('one', { id: 1 }), a('first', { id: 2 }), q('two'), a('Stopped.')];

    it('is found in the server\'s copy by its place and its words', () => {
        const server = [q('one', { id: 1 }), a('first', { id: 2 }), q('two', { id: 3 }), a('Stopped.', { id: 4 })];
        expect(serverTurnTarget(server, screen, 2)).toEqual({ messageId: 3 });
    });

    it('is not on the server when it never got there: nothing to rewind', () => {
        const server = [q('one', { id: 1 }), a('first', { id: 2 })];
        expect(serverTurnTarget(server, screen, 2)).toEqual({ unsaved: true });
    });

    it('is found by its words alone when an earlier turn never reached the server', () => {
        const local = [q('refused'), a('Not enough credits.'), q('two'), a('')];
        const server = [q('two', { id: 7 }), a('Stopped.', { id: 8 })];
        expect(serverTurnTarget(server, local, 2)).toEqual({ messageId: 7 });
    });

    it('deletes nothing when it cannot be told apart', () => {
        const local = [q('refused'), a(''), q('same'), a('')];
        const server = [q('same', { id: 1 }), a('x', { id: 2 }), q('other', { id: 3 }), a('y', { id: 4 }), q('same', { id: 5 }), a('', { id: 6 })];
        expect(serverTurnTarget(server, local, 2)).toEqual({ ambiguous: true });
        expect(serverTurnTarget([q('different', { id: 9 })], [q('mine'), a('')], 0)).toEqual({ ambiguous: true });
    });
});

describe('Regenerate and Edit (index.jsx)', () => {
    const source = readFileSync(join(__dirname, 'index.jsx'), 'utf-8');
    const between = (start, end) => {
        const from = source.indexOf(start);
        expect(from).toBeGreaterThan(-1);
        const to = source.indexOf(end, from);
        expect(to).toBeGreaterThan(from);
        return source.slice(from, to);
    };

    it('rewind the turn itself — the question for an Edit, the one before the answer for a Regenerate', () => {
        expect(between('const handleSaveEdit = async', 'const handleCopyMessage'))
            .toContain('const rewound = await rewindTurnOnServer(historyId, index);');
        expect(between('const handleRegenerateResponse = async', 'const handleAskInInvestigate'))
            .toContain('const rewound = await rewindTurnOnServer(historyId, index - 1);');
    });

    it('never replace the screen with a refetched list, nor index into one', () => {
        const helper = between('const rewindTurnOnServer = async', 'const handleRegenerateResponse');
        expect(helper).not.toContain('setChatHistory');
        expect(source).not.toContain('getInvocationIdForTurn');
        expect(helper).toContain('if (found.unsaved) return \'ok\';');
    });
});
