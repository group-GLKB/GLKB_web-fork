/**
 * "Share your feedback" on one answer (2026-12-09, owner's design; words and calls 2026-12-10).
 *
 * Stars, an optional comment, and — when the backend offers rewards (`GET /feedback/reward`):
 *   - a comment of at least `minCommentWords` words earns `instantCredits` at once, once per
 *     answer, up to `monthlyLimit` a month, on a conversation that was charged (`eligible`);
 *     stars alone are kept and earn nothing;
 *   - a comment goes to the team, who adopt useful ones for `reviewCredits` more and reach the
 *     reader the way they choose here: the account's email, another email, a text, or not at all;
 *   - the reader may offer a short call with the team, worth `interviewCredits` once it happens;
 *     that needs a way to reach them, so "Don't contact me" is off while it is ticked.
 *
 * A backend from before rewards (the terms cannot be read) gets the old dialog: stars and a
 * comment, no promise of credits, no contact question.
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
    Box,
    Checkbox,
    Dialog,
    FormControlLabel,
    IconButton,
    Button as MuiButton,
    Radio,
    RadioGroup,
    TextField,
    Typography,
} from '@mui/material';
import { Clear as ClearIcon, Star as StarIcon } from '@mui/icons-material';

import {
    CONTACT_ACCOUNT_EMAIL,
    CONTACT_NONE,
    CONTACT_OTHER_EMAIL,
    CONTACT_PHONE,
    canEarnReward,
    countWords,
    feedbackErrorText,
    fetchFeedbackReward,
    isValidEmail,
    isValidPhone,
    submitChatFeedback,
} from '../../service/Feedback';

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

const isAnswerId = (value) => Number.isInteger(Number(value)) && Number(value) > 0;

/** The line the page shows once the feedback is in. */
export const submittedText = (result) => {
    const credits = Number(result?.credits_granted) || 0;
    const reviewing = result?.review_status === 'pending';
    const call = result?.interview_status === 'requested' ? ' We’ll be in touch to set up a call.' : '';
    if (credits > 0) {
        return `Thanks! ${credits} credits added to your account.${reviewing ? ' Our team will review your suggestion.' : ''}${call}`;
    }
    if (result?.reward_reason === 'limit_reached') {
        return `Thanks for your feedback. You’ve used this month’s feedback rewards.${call}`;
    }
    if (result?.updated) return `Feedback updated.${call}`;
    if (reviewing) return `Thanks! Our team will review your suggestion.${call}`;
    return `Thanks for your feedback.${call}`;
};

/** What the reader is told before they write. */
export const introText = (info, { canEarn, alreadyRewarded }) => {
    if (canEarn) {
        return `Anything off, missing or useful in this answer? Tell us in ${info.minCommentWords} words or more and get ${info.instantCredits} free credits.`;
    }
    if (info?.enabled && alreadyRewarded) {
        return `You got ${info.instantCredits} credits for your feedback on this answer. You can still change it.`;
    }
    if (info?.enabled && info.instantCredits > 0 && info.eligible === false) {
        return 'Your feedback helps us improve GLKB. Feedback on free example answers doesn’t earn credits.';
    }
    if (info?.enabled && info.instantCredits > 0 && info.rewardsLeft <= 0) {
        return `Your feedback helps us improve GLKB. You’ve used this month’s ${info.monthlyLimit} feedback rewards, and we still read every comment.`;
    }
    return 'Your feedback helps us improve GLKB.';
};

/** The call offer's label, and the line under it. */
export const interviewText = (info, status) => {
    if (status === 'done') return { label: 'You talked with our team. Thank you!', note: '' };
    return {
        label: 'I’m open to a short call with the GLKB team',
        note: info?.interviewCredits > 0 ? `We’ll add ${info.interviewCredits} credits after the call.` : '',
    };
};

export default function FeedbackDialog({ open, historyId, messageId, onClose, onSubmitted }) {
    const [rating, setRating] = useState(0);
    const [text, setText] = useState('');
    const [contactMethod, setContactMethod] = useState(CONTACT_NONE);
    const [otherEmail, setOtherEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [interview, setInterview] = useState(false);
    const [info, setInfo] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    const answerId = isAnswerId(messageId) ? Number(messageId) : null;

    useEffect(() => {
        if (!open) return undefined;
        let live = true;
        setRating(0);
        setText('');
        setContactMethod(CONTACT_NONE);
        setOtherEmail('');
        setPhone('');
        setInterview(false);
        setInfo(null);
        setError('');
        setSubmitting(false);
        fetchFeedbackReward({ historyId, messageId: answerId }).then((terms) => {
            if (!live) return;
            setInfo(terms);
            const existing = terms?.existing;
            if (existing) {
                setRating(existing.rating);
                setText(existing.feedback);
                setContactMethod(existing.contactMethod || CONTACT_NONE);
                if (existing.contactMethod === CONTACT_OTHER_EMAIL) setOtherEmail(existing.contactValue);
                if (existing.contactMethod === CONTACT_PHONE) setPhone(existing.contactValue);
                setInterview(Boolean(existing.interviewStatus));
            } else if (terms?.accountEmail) {
                // The address they sign in with, shown in full beside the choice; one click away
                // from "Don't contact me".
                setContactMethod(CONTACT_ACCOUNT_EMAIL);
            }
        });
        return () => { live = false; };
    }, [open, historyId, answerId]);

    const rewardOn = Boolean(info?.enabled && info.instantCredits > 0);
    const alreadyRewarded = (info?.existing?.creditsGranted || 0) > 0;
    const canEarn = Boolean(answerId) && canEarnReward(info);
    const words = countWords(text);
    const meetsMin = canEarn && words >= info.minCommentWords;
    const interviewStatus = info?.existing?.interviewStatus || null;
    const offerCall = Boolean(info?.enabled) && Boolean(answerId);
    const callText = interviewText(info, interviewStatus);
    // Who to reach matters for a comment the team will read or a call to set up, and only a
    // backend that knows about rewards stores it.
    const showContact = Boolean(info) && (text.trim() !== '' || (offerCall && interview));
    const contactError = useMemo(() => {
        if (!showContact) return '';
        if (interview && contactMethod === CONTACT_NONE) return 'Choose how we can reach you to set up the call.';
        if (contactMethod === CONTACT_OTHER_EMAIL && !isValidEmail(otherEmail)) return 'Enter a valid email address.';
        if (contactMethod === CONTACT_PHONE && !isValidPhone(phone)) return 'Enter a valid phone number.';
        return '';
    }, [showContact, interview, contactMethod, otherEmail, phone]);

    const toggleInterview = (checked) => {
        setInterview(checked);
        setError('');
        // A call needs a way to reach them: start from their sign-in address.
        if (checked && contactMethod === CONTACT_NONE) {
            setContactMethod(info?.accountEmail ? CONTACT_ACCOUNT_EMAIL : CONTACT_OTHER_EMAIL);
        }
    };
    const canSubmit = rating >= 1 && !submitting && !contactError && Boolean(historyId);

    const submit = async () => {
        if (!canSubmit) return;
        setSubmitting(true);
        setError('');
        let method;
        if (info) method = showContact ? contactMethod : CONTACT_NONE;
        try {
            const result = await submitChatFeedback({
                sessionId: historyId,
                messageId: answerId,
                rating,
                feedback: text.trim(),
                contactMethod: method,
                contactValue: method === CONTACT_OTHER_EMAIL ? otherEmail : method === CONTACT_PHONE ? phone : '',
                interview: offerCall && interview,
            });
            if (result?.ok !== true) throw new Error(result?.message || 'Feedback submission failed.');
            onSubmitted({
                text: submittedText(result),
                creditsGranted: Number(result?.credits_granted) || 0,
            });
        } catch (err) {
            setSubmitting(false);
            setError(err?.response?.status === 404
                ? 'This answer could not be found. Reload the conversation and try again.'
                : feedbackErrorText(err, err?.response ? undefined : (err?.message || undefined)));
        }
    };

    const contactLabel = (label) => <Typography sx={textSx('15px')}>{label}</Typography>;

    return (
        <Dialog
            open={open}
            onClose={onClose}
            fullWidth
            maxWidth={false}
            aria-labelledby="feedback-dialog-title"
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
                    <Typography id="feedback-dialog-title" sx={{ ...textSx('24px', 700), lineHeight: 1.3 }}>
                        Share your feedback
                    </Typography>
                    <IconButton onClick={onClose} aria-label="Close feedback dialog">
                        <ClearIcon sx={{ color: 'var(--color-text-tertiary)' }} />
                    </IconButton>
                </Box>

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <Typography sx={textSx('16px')} data-testid="feedback-intro">
                        {introText(info, { canEarn, alreadyRewarded })}
                    </Typography>

                    <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        {[1, 2, 3, 4, 5].map((star) => (
                            <IconButton
                                key={star}
                                onClick={() => setRating(star)}
                                sx={{ p: 0, width: '40px', height: '40px' }}
                                aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                                aria-pressed={rating >= star}
                            >
                                <StarIcon
                                    sx={{ fontSize: 32, color: rating >= star ? '#F5AF18' : 'var(--color-grey-200)' }}
                                />
                            </IconButton>
                        ))}
                    </Box>

                    <TextField
                        multiline
                        minRows={4}
                        value={text}
                        onChange={(event) => { setText(event.target.value); setError(''); }}
                        placeholder={canEarn
                            ? 'What was useful, missing or wrong in this answer?'
                            : 'What did you think of this response?  (optional)'}
                        inputProps={{ 'aria-label': 'Your comment', maxLength: 5000 }}
                        fullWidth
                        sx={fieldSx}
                    />
                    {canEarn ? (
                        <Typography
                            sx={textSx('14px', meetsMin ? 600 : 400, meetsMin ? 'var(--color-brand-primary)' : 'var(--color-text-tertiary)')}
                            data-testid="feedback-progress"
                        >
                            {meetsMin
                                ? `You’ll get ${info.instantCredits} credits for this comment.`
                                : `${Math.min(words, info.minCommentWords)}/${info.minCommentWords} words to get ${info.instantCredits} credits`}
                        </Typography>
                    ) : null}
                </Box>

                {offerCall ? (
                    <Box
                        sx={{
                            borderRadius: '12px',
                            backgroundColor: 'var(--color-background-subtle, #F5F7FA)',
                            px: '12px',
                            py: '8px',
                        }}
                        data-testid="feedback-call"
                    >
                        <FormControlLabel
                            control={(
                                <Checkbox
                                    size="small"
                                    checked={interview || interviewStatus === 'done'}
                                    disabled={interviewStatus === 'done'}
                                    onChange={(event) => toggleInterview(event.target.checked)}
                                />
                            )}
                            label={<Typography sx={textSx('15px', 600)}>{callText.label}</Typography>}
                            sx={{ m: 0 }}
                        />
                        {callText.note ? (
                            <Typography sx={{ ...textSx('14px', 400, 'var(--color-text-tertiary)'), pl: '30px' }}>
                                {callText.note}
                            </Typography>
                        ) : null}
                    </Box>
                ) : null}

                {showContact ? (
                    <Box
                        component="fieldset"
                        sx={{ border: 0, p: 0, m: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}
                    >
                        <Typography component="legend" sx={{ ...textSx('16px', 600), p: 0, mb: '4px' }}>
                            {interview ? 'How can we reach you?' : 'May we contact you about it?'}
                        </Typography>
                        <Typography sx={textSx('14px', 400, 'var(--color-text-tertiary)')}>
                            {interview ? 'We’ll use this to set up the call. ' : ''}
                            {text.trim() !== '' && rewardOn && info.reviewCredits > 0
                                ? `If our team uses your suggestion, we’ll add ${info.reviewCredits} more credits and let you know. `
                                : ''}
                            {text.trim() !== '' && !(rewardOn && info.reviewCredits > 0) && !interview
                                ? 'Our team may want to ask you about your suggestion. '
                                : ''}
                            {info.reviewHours > 0
                                ? `We aim to reply within ${info.reviewHours} hours; weekends may take longer.`
                                : ''}
                        </Typography>
                        <RadioGroup
                            value={contactMethod}
                            onChange={(event) => setContactMethod(event.target.value)}
                            aria-label="How to contact you"
                            sx={{ gap: '2px' }}
                        >
                            {info.accountEmail ? (
                                <FormControlLabel
                                    value={CONTACT_ACCOUNT_EMAIL}
                                    control={<Radio size="small" />}
                                    label={contactLabel(`Email me at ${info.accountEmail}`)}
                                />
                            ) : null}
                            <FormControlLabel
                                value={CONTACT_OTHER_EMAIL}
                                control={<Radio size="small" />}
                                label={contactLabel('Email me at another address')}
                            />
                            {contactMethod === CONTACT_OTHER_EMAIL ? (
                                <TextField
                                    size="small"
                                    type="email"
                                    value={otherEmail}
                                    onChange={(event) => setOtherEmail(event.target.value)}
                                    placeholder="you@example.com"
                                    inputProps={{ 'aria-label': 'Email address', maxLength: 255 }}
                                    error={Boolean(otherEmail) && Boolean(contactError)}
                                    sx={{ ...fieldSx, ml: '30px', mb: '4px' }}
                                    autoFocus
                                />
                            ) : null}
                            <FormControlLabel
                                value={CONTACT_PHONE}
                                control={<Radio size="small" />}
                                label={contactLabel('Text me')}
                            />
                            {contactMethod === CONTACT_PHONE ? (
                                <TextField
                                    size="small"
                                    type="tel"
                                    value={phone}
                                    onChange={(event) => setPhone(event.target.value)}
                                    placeholder="Phone number"
                                    inputProps={{ 'aria-label': 'Phone number', maxLength: 40 }}
                                    error={Boolean(phone) && Boolean(contactError)}
                                    sx={{ ...fieldSx, ml: '30px', mb: '4px' }}
                                    autoFocus
                                />
                            ) : null}
                            <FormControlLabel
                                value={CONTACT_NONE}
                                control={<Radio size="small" />}
                                label={contactLabel('Don’t contact me')}
                                disabled={interview}
                            />
                        </RadioGroup>
                        <Typography sx={textSx('13px', 400, 'var(--color-text-tertiary)')}>
                            We’ll only use this to reach you about this feedback.
                        </Typography>
                    </Box>
                ) : null}

                {error ? (
                    <Typography role="alert" sx={textSx('14px', 400, 'var(--color-status-error-text)')}>
                        {error}
                    </Typography>
                ) : null}

                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '16px' }}>
                    <MuiButton
                        onClick={onClose}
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
                            minWidth: '170px',
                            '&:hover': { backgroundColor: 'var(--color-blue-600)' },
                            '&.Mui-disabled': {
                                backgroundColor: 'var(--color-blue-200)',
                                color: 'var(--color-neutral-white)',
                            },
                        }}
                    >
                        {submitting ? 'Submitting...' : 'Submit feedback'}
                    </MuiButton>
                </Box>
            </Box>
        </Dialog>
    );
}
