/**
 * The header's "Suggestions" dialog (2026-12-10): the reader writes a suggestion about the
 * conversation, is told useful ones earn free credits, and hears back once the backend saved it.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import SuggestionDialog, { SUGGESTION_REWARD_NOTE, SUGGESTION_SAVED_TEXT } from './SuggestionDialog';
import { submitSuggestion } from '../../service/Suggestions';

jest.mock('../../service/Suggestions', () => {
    const actual = jest.requireActual('../../service/Suggestions');
    return { ...actual, submitSuggestion: jest.fn() };
});

const open = (props = {}) => {
    const onSubmitted = jest.fn();
    const onClose = jest.fn();
    render(<SuggestionDialog open historyId={7} onClose={onClose} onSubmitted={onSubmitted} {...props} />);
    return { onSubmitted, onClose };
};

const type = (text) => fireEvent.change(screen.getByRole('textbox', { name: 'Your suggestion' }), { target: { value: text } });
const submitButton = () => screen.getByRole('button', { name: 'Submit suggestion' });

beforeEach(() => submitSuggestion.mockReset());

test('says useful suggestions earn free credits', () => {
    open();
    expect(screen.getByTestId('suggestion-reward-note')).toHaveTextContent(SUGGESTION_REWARD_NOTE);
});

test('submit is off until something is written', () => {
    open();
    expect(submitButton()).toBeDisabled();
    type('   ');
    expect(submitButton()).toBeDisabled();
    type('Show more recent trials');
    expect(submitButton()).toBeEnabled();
});

test('sends the suggestion with the conversation and reports it saved', async () => {
    submitSuggestion.mockResolvedValue({ ok: true, message: 'Suggestion saved', created_at: '2026-12-10T00:00:00' });
    const { onSubmitted } = open();
    type('Show more recent trials');
    fireEvent.click(submitButton());
    await waitFor(() => expect(onSubmitted).toHaveBeenCalledWith({ text: SUGGESTION_SAVED_TEXT }));
    expect(submitSuggestion).toHaveBeenCalledWith({ historyId: 7, suggestion: 'Show more recent trials' });
});

test('a failure stays in the dialog with the server’s message', async () => {
    submitSuggestion.mockRejectedValue({ response: { status: 500, data: { detail: 'Could not save your suggestion. Please try again.' } } });
    const { onSubmitted } = open();
    type('Something');
    fireEvent.click(submitButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save your suggestion. Please try again.');
    expect(onSubmitted).not.toHaveBeenCalled();
    expect(submitButton()).toBeEnabled();
});
