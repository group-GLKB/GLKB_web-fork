/**
 * Which About scenes scroll themselves. The opening (hero, statement) must not: a reader who
 * has just arrived and nudges the page was being carried off. The step-by-step scenes further
 * down still play on when the reader stops inside them.
 */
const fs = require('fs');
const path = require('path');

const read = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8');

describe('the idle auto-scroll wiring', () => {
    it('leaves the opening of the page alone', () => {
        const page = read('index.jsx');
        expect(page).not.toMatch(/useIdleAutoScroll/);
    });

    it('still plays the knowledge-base figures and the workflow steps on', () => {
        expect(read('ScaleScene.jsx')).toMatch(/useIdleAutoScroll\(sectionRef/);
        expect(read('WorkflowScene.jsx')).toMatch(/useIdleAutoScroll\(sectionRef/);
    });
});
