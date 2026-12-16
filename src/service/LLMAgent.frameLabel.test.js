/**
 * The Investigate panel's label for the agent's own marker frame.
 *
 * Since 2026-12-16 the agent has one name, GLKBAgent, at every effort level; deep research used to
 * announce itself as "GLKBHarness", and step.json turned that into "Running deep investigation".
 * The panel now says what kind of run it is from the stream it reads (`investigate`), so an
 * Investigate run still opens with that wording and a chat turn is unchanged.
 */
import { frameToUpdate, INVESTIGATE_AGENT_LABEL } from './LLMAgent';

const agentStart = { step: 'Processing', content: '[AGENT START] GLKBAgent' };

describe('the label of the agent marker frame', () => {
    it('reads as a deep investigation on the Investigate stream', () => {
        const update = frameToUpdate(agentStart, { investigate: true });
        expect(update).toBeTruthy();
        expect(update.label).toBe(INVESTIGATE_AGENT_LABEL);
        expect(INVESTIGATE_AGENT_LABEL).toBe('Running deep investigation');
    });

    it('keeps the chat wording on a chat stream, and when no mode is given', () => {
        expect(frameToUpdate(agentStart, { investigate: false }).label).toBe('Agent is thinking');
        expect(frameToUpdate(agentStart).label).toBe('Agent is thinking');
    });

    it('still names an old saved trace by its old agent name', () => {
        const old = { step: 'Processing', content: '[AGENT START] GLKBHarness' };
        expect(frameToUpdate(old).label).toBe('Running deep investigation');
    });

    it('never puts a tool payload in the label, in either mode', () => {
        const tool = { step: 'Processing', content: '[TOOL CALL] secret_tool | Input: {"token": "x"}' };
        for (const investigate of [true, false]) {
            const update = frameToUpdate(tool, { investigate });
            expect(String(update?.label || '')).not.toMatch(/Input|token|secret/);
        }
    });

    it('an explicit label from the agent wins over the marker wording', () => {
        const frame = { ...agentStart, label: 'Planning the investigation' };
        expect(frameToUpdate(frame, { investigate: true }).label).toBe('Planning the investigation');
    });
});
