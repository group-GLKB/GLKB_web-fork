/**
 * "Share a suggestion" (2026-12-10; about GLKB in general since 2026-12-27): the reader writes what
 * GLKB could do better, and the backend saves it with their account (service/Suggestions.js). The
 * team reads them beside the feedback on answers and, for ones it finds useful, adds free credits:
 * the dialog says so, and promises nothing more. Comments on one answer go in its Feedback dialog.
 *
 * Styled like FeedbackDialog.
 */
import React, { useEffect, useState } from 'react';
import { Box, Dialog, IconButton, Button as MuiButton, TextField, Typography } from '@mui/material';
import { Clear as ClearIcon } from '@mui/icons-material';

import { SUGGESTION_MAX_LENGTH, submitSuggestion } from '../../service/Suggestions';
import { feedbackErrorText } from '../../service/Feedback';

const FONT = 'DM Sans, sans-serif';

const textSx = (size, weight = 400, color = 'var(--color-text-secondary)') => ({
    fontFamily: FONT,
    fontSize: size,
    fontWeight: `${weight} !important`,
    lineHeight: 1.5,
    color,
});

const fieldSx = {
    '& .MuiOutlinedInput-root': {
        borderRadius: '8px',
        fontFamily: FONT,
        fontSize: '16px',
        fontWeight: '400 !important',
        color: 'var(--color-text-secondary)',
        '& fieldset': { borderColor: 'var(--color-grey-400)' },
    },
    '& .MuiInputBase-input::placeholder': { color: 'var(--color-grey-400)', opacity: 1 },
};

export const SUGGESTION_INTRO = 'What could GLKB do better? Tell us what you’d like added, changed or fixed. '
    + 'To comment on one answer, use Feedback under that answer.';
export const SUGGESTION_REWARD_NOTE = 'If we find your suggestion useful, we’ll add free credits to your account.';
export const SUGGESTION_CONTACT_NOTE = 'We may reply to your account email.';
export const SUGGESTION_SAVED_TEXT = 'Thanks! Your suggestion has been saved.';

export default function SuggestionDialog({ open, page, onClose, onSubmitted }) {
    const [text, setText] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!open) return;
        setText('');
        setSubmitting(false);
        setError('');
    }, [open]);

    const canSubmit = text.trim() !== '' && !submitting;

    const submit = async () => {
        if (!canSubmit) return;
        setSubmitting(true);
        setError('');
        try {
            const result = await submitSuggestion({ page, suggestion: text });
            if (result?.ok !== true) throw new Error(result?.message || 'Suggestion submission failed.');
            onSubmitted({ text: SUGGESTION_SAVED_TEXT });
        } catch (err) {
            setSubmitting(false);
            setError(feedbackErrorText(err, 'Failed to send your suggestion. Please try again.'));
        }
    };

    return (
        <Dialog
            open={open}
            onClose={submitting ? undefined : onClose}
            fullWidth
            maxWidth={false}
            aria-labelledby="suggestion-dialog-title"
            PaperProps={{
                sx: {
                    width: '100%',
                    maxWidth: '512px',
                    borderRadius: '16px',
                    boxShadow: '0 0 10px rgba(0, 0, 0, 0.1)',
                },
            }}
        >
            <Box sx={{ p: { xs: '24px', sm: '40px' }, display: 'flex', flexDirection: 'column', gap: '24px' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Typography id="suggestion-dialog-title" sx={{ ...textSx('24px', 700), lineHeight: 1.3 }}>
                        Share a suggestion
                    </Typography>
                    <IconButton onClick={onClose} aria-label="Close suggestion dialog" disabled={submitting}>
                        <ClearIcon sx={{ color: 'var(--color-text-tertiary)' }} />
                    </IconButton>
                </Box>

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <Typography sx={textSx('16px')}>{SUGGESTION_INTRO}</Typography>
                    <Box
                        sx={{
                            borderRadius: '12px',
                            backgroundColor: 'var(--color-background-subtle, #F5F7FA)',
                            px: '12px',
                            py: '8px',
                        }}
                        data-testid="suggestion-reward-note"
                    >
                        <Typography sx={textSx('15px', 600, 'var(--color-brand-primary)')}>
                            {SUGGESTION_REWARD_NOTE}
                        </Typography>
                    </Box>
                    <TextField
                        multiline
                        minRows={5}
                        value={text}
                        onChange={(event) => { setText(event.target.value); setError(''); }}
                        placeholder="Your suggestion"
                        inputProps={{ 'aria-label': 'Your suggestion', maxLength: SUGGESTION_MAX_LENGTH }}
                        fullWidth
                        autoFocus
                        sx={fieldSx}
                    />
                    <Typography sx={textSx('14px', 400, 'var(--color-text-tertiary)')}>
                        {SUGGESTION_CONTACT_NOTE}
                    </Typography>
                </Box>

                {error ? (
                    <Typography role="alert" sx={textSx('14px', 400, 'var(--color-status-error-text)')}>
                        {error}
                    </Typography>
                ) : null}

                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '16px' }}>
                    <MuiButton
                        onClick={onClose}
                        disabled={submitting}
                        sx={{
                            ...textSx('16px'),
                            lineHeight: 1.3,
                            borderRadius: '8px',
                            border: '1px solid var(--color-border-strong)',
                            backgroundColor: 'var(--color-background-surface)',
                            textTransform: 'none',
                            px: '16px',
                            py: '8px',
                            minWidth: '96px',
                        }}
                    >
                        Cancel
                    </MuiButton>
                    <MuiButton
                        onClick={submit}
                        disabled={!canSubmit}
                        sx={{
                            ...textSx('16px', 400, 'var(--color-neutral-white)'),
                            lineHeight: 1.3,
                            borderRadius: '8px',
                            backgroundColor: 'var(--color-brand-primary)',
                            textTransform: 'none',
                            px: '16px',
                            py: '8px',
                            minWidth: { xs: 0, sm: '170px' },
                            whiteSpace: 'nowrap',
                            '&:hover': { backgroundColor: 'var(--color-blue-600)' },
                            '&.Mui-disabled': {
                                backgroundColor: 'var(--color-blue-200)',
                                color: 'var(--color-neutral-white)',
                            },
                        }}
                    >
                        {submitting ? 'Submitting...' : 'Submit suggestion'}
                    </MuiButton>
                </Box>
            </Box>
        </Dialog>
    );
}
