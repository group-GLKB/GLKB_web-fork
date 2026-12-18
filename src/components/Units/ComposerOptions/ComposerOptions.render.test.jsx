/**
 * The Options drawer as the reader sees it (owner, 2026-12-18): Knowledge Graph starts on Auto,
 * and at High and Extra it is marked "Recommended". Low and Medium carry no mark.
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';

import ComposerOptions, { DEFAULT_COMPOSER_OPTIONS } from './index';

jest.mock('../../../utils/gtag', () => ({ trackGtagEvent: jest.fn() }));

const drawer = (effort, props = {}) => render(
    <ComposerOptions open effort={effort} value={DEFAULT_COMPOSER_OPTIONS} onChange={jest.fn()} {...props} />,
);

const graphRow = () => screen.getByRole('radiogroup', { name: 'Knowledge Graph' }).closest('.composer-options-tool');

describe('the Knowledge Graph row', () => {
    it.each(['high', 'extra'])('is marked Recommended at %s', (effort) => {
        drawer(effort);
        expect(within(graphRow()).getByText('Recommended')).toBeTruthy();
        // Only the graph: Figures is not marked.
        expect(screen.getAllByText('Recommended')).toHaveLength(1);
    });

    it.each(['low', 'medium'])('is not marked at %s', (effort) => {
        drawer(effort);
        expect(screen.queryByText('Recommended')).toBeNull();
    });

    it('starts on Auto, which the hint says is from High up', () => {
        drawer('high');
        const group = screen.getByRole('radiogroup', { name: 'Knowledge Graph' });
        expect(within(group).getByRole('radio', { name: 'Auto' }).getAttribute('aria-checked')).toBe('true');
        expect(within(group).getByRole('radio', { name: 'Off' }).getAttribute('aria-checked')).toBe('false');
        expect(within(graphRow()).getByText('Auto uses it from High effort up.')).toBeTruthy();
    });

    it('can be turned off at High', () => {
        const onChange = jest.fn();
        drawer('high', { onChange });
        const group = screen.getByRole('radiogroup', { name: 'Knowledge Graph' });
        fireEvent.click(within(group).getByRole('radio', { name: 'Off' }));
        expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_COMPOSER_OPTIONS, kg: 'off' });
    });

    it('at Extra says it is always included, and its choices are locked', () => {
        drawer('extra');
        expect(within(graphRow()).getByText('Extra always includes it.')).toBeTruthy();
        within(screen.getByRole('radiogroup', { name: 'Knowledge Graph' }))
            .getAllByRole('radio').forEach((radio) => expect(radio.disabled).toBe(true));
    });
});
