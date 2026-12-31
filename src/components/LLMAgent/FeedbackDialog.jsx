/**
 * "Share your feedback" on one answer (2026-12-09, owner's design; words and calls 2026-12-10).
 *
 * Stars, an optional comment, and — when the backend offers rewards (`GET /feedback/reward`):
 *   - a comment of at least `minCommentWords` words earns `instantCredits` at once, once per
 *     answer, on a conversation that was charged (`eligible`), up to `monthlyLimit` a month if
 *     the backend sets one; stars alone are kept and earn nothing;
 *   - a comment goes to the team, who adopt useful ones for `reviewCredits` more and reach the
 *     reader the way they choose here: the account's email, another email, a text, or not at all.
 *     What the dialog says about it is what is sent, with a comment or without;
 *   - the reader may offer a short call with the team, worth `interviewCredits` once it happens;
 *     that needs a way to reach them, so "Don't contact me" is off while it is ticked.
 *
 * A backend from before rewards (the terms cannot be read) gets the old dialog: stars and a
 * comment, no promise of credits, no contact question.
 *
 * Nothing appears because of a keystroke (2026-12-26: the contact form used to open on the first
 * character and push the box and the buttons away). Everything is there from the start; how the
 * team may reach the reader is one line, and the choices open under it when they ask.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    Box,
    Checkbox,
    Collapse,
    Dialog,
    FormControlLabel,
    IconButton,
    Button as MuiButton,
    Radio,
    RadioGroup,
    TextField,
    Typography,
    useMediaQuery,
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

/* What the terms almost always are. The parts that depend on them are laid out with these,
   unseen, until the real ones arrive, so nothing is pushed around when they do. */
const EXPECTED_TERMS = {
    enabled: true,
    instantCredits: 20,
    minCommentWords: 10,
    monthlyLimit: 0,
    rewardsLeft: 1,
    reviewCredits: 50,
    interviewCredits: 100,
    reviewHours: 48,
    eligible: true,
    accountEmail: 'reader@example.com',
    existing: null,
};

/* Held at its top edge, not centred: whatever opens or grows below, the text box stays put.
   The buttons sit under the scrolling part, so they never leave the screen. */
const TOP = { xs: '32px', sm: 'clamp(32px, 8vh, 140px)' };
const EXPAND_MS = 220;
/* How long the intro waits for the terms before it says the plain sentence instead. */
const TERMS_WAIT_MS = 1500;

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
        return `You got ${info.existing.creditsGranted} credits for your feedback on this answer. You can still change it.`;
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

/** The one line that says how the team may reach the reader. */
export const contactSummary = ({ method, accountEmail, otherEmail, phone, interview }) => {
    const verb = interview ? 'We’ll' : 'We may';
    if (method === CONTACT_ACCOUNT_EMAIL) return `${verb} email you at ${accountEmail}.`;
    if (method === CONTACT_OTHER_EMAIL) {
        return isValidEmail(otherEmail) ? `${verb} email you at ${otherEmail.trim()}.` : 'Which address should we email?';
    }
    if (method === CONTACT_PHONE) {
        return isValidPhone(phone) ? `${verb} text you at ${phone.trim()}.` : 'Which number should we text?';
    }
    return 'We won’t contact you about this.';
};

export default function FeedbackDialog({ open, historyId, messageId, onClose, onSubmitted }) {
    const [rating, setRating] = useState(0);
    const [text, setText] = useState('');
    const [contactMethod, setContactMethod] = useState(CONTACT_NONE);
    const [otherEmail, setOtherEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [interview, setInterview] = useState(false);
    // undefined: not answered yet; null: this backend offers no rewards
    const [info, setInfo] = useState(undefined);
    const [termsLate, setTermsLate] = useState(false);
    const [choosingContact, setChoosingContact] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
    const expandMs = reducedMotion ? 0 : EXPAND_MS;
    const optionsRef = useRef(null);

    // The page clears the target as it closes; the dialog keeps the answer it was opened on
    // while it fades out, or its content would change on the way.
    const answerRef = useRef(null);
    if (open) answerRef.current = isAnswerId(messageId) ? Number(messageId) : null;
    const answerId = answerRef.current;

    useEffect(() => {
        if (!open) return undefined;
        let live = true;
        setRating(0);
        setText('');
        setContactMethod(CONTACT_NONE);
        setOtherEmail('');
        setPhone('');
        setInterview(false);
        setInfo(undefined);
        setTermsLate(false);
        setChoosingContact(false);
        setError('');
        setSubmitting(false);
        fetchFeedbackReward({ historyId, messageId: answerId }).then((terms) => {
            if (!live) return;
            setInfo(terms);
            const existing = terms?.existing;
            if (existing) {
                // What they have typed or rated meanwhile stays; the other half is still filled in
                // (a stored comment they never saw would be erased by sending an empty box).
                setRating((now) => now || existing.rating);
                setText((now) => now || existing.feedback);
                setContactMethod(existing.contactMethod || CONTACT_NONE);
                if (existing.contactMethod === CONTACT_OTHER_EMAIL) setOtherEmail(existing.contactValue);
                if (existing.contactMethod === CONTACT_PHONE) setPhone(existing.contactValue);
                setInterview(existing.interviewStatus === 'requested');
            } else if (terms?.accountEmail) {
                // The address they sign in with, shown in full beside the choice; one click away
                // from "Don't contact me".
                setContactMethod(CONTACT_ACCOUNT_EMAIL);
            }
        });
        const late = setTimeout(() => setTermsLate(true), TERMS_WAIT_MS);
        return () => { live = false; clearTimeout(late); };
    }, [open, historyId, answerId]);

    const pending = info === undefined;
    const terms = pending ? EXPECTED_TERMS : info;
    // Blocks on their way out (terms that turned out not to apply) keep their size, unseen.
    const sized = info || EXPECTED_TERMS;
    const seenSx = (on) => ({
        visibility: !pending && on ? 'visible' : 'hidden',
        opacity: !pending && on ? 1 : 0,
        transition: reducedMotion ? 'none' : 'opacity 180ms ease-out',
    });
    const alreadyRewarded = (info?.existing?.creditsGranted || 0) > 0;
    const canEarn = Boolean(answerId) && canEarnReward(terms);
    const words = countWords(text);
    const meetsMin = canEarn && words >= terms.minCommentWords;
    const interviewStatus = info?.existing?.interviewStatus || null;
    // A call the team decided against is not offered again: the backend would not take it.
    const offerCall = Boolean(terms?.enabled) && Boolean(answerId) && interviewStatus !== 'skipped';
    const callText = interviewText(terms, interviewStatus);
    const contactError = useMemo(() => {
        if (!info) return '';
        if (interview && contactMethod === CONTACT_NONE) return 'Choose how we can reach you to set up the call.';
        if (contactMethod === CONTACT_OTHER_EMAIL && !isValidEmail(otherEmail)) return 'Enter a valid email address.';
        if (contactMethod === CONTACT_PHONE && !isValidPhone(phone)) return 'Enter a valid phone number.';
        return '';
    }, [info, interview, contactMethod, otherEmail, phone]);

    const toggleInterview = (checked) => {
        setInterview(checked);
        setError('');
        // A call needs a way to reach them: start from their sign-in address.
        if (checked && contactMethod === CONTACT_NONE) {
            setContactMethod(info?.accountEmail ? CONTACT_ACCOUNT_EMAIL : CONTACT_OTHER_EMAIL);
            if (!info?.accountEmail) setChoosingContact(true);
        }
    };
    // Why the button is off, once there is something to send.
    let hint = '';
    if (rating < 1 && (text.trim() !== '' || interview)) hint = 'Choose a star rating to send.';
    else if (rating >= 1) hint = contactError;
    const canSubmit = rating >= 1 && !submitting && !contactError && Boolean(historyId);

    const submit = async () => {
        if (!canSubmit) return;
        setSubmitting(true);
        setError('');
        // Left out when the terms could not be read: the backend then keeps what it has stored.
        const method = info ? contactMethod : undefined;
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

    const contactLabel = (label) => <Typography sx={{ ...textSx('15px'), overflowWrap: 'anywhere' }}>{label}</Typography>;

    const buttonSx = {
        lineHeight: 1.3,
        borderRadius: '8px',
        textTransform: 'none',
        whiteSpace: 'nowrap',
        px: { xs: '12px', sm: '16px' },
        py: '8px',
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            fullWidth
            maxWidth={false}
            aria-labelledby="feedback-dialog-title"
            sx={{ '& .MuiDialog-container': { alignItems: 'flex-start' } }}
            PaperProps={{
                sx: {
                    width: '100%',
                    maxWidth: '512px',
                    mt: TOP,
                    mb: '32px',
                    maxHeight: { xs: 'calc(100% - 64px)', sm: 'calc(100% - 32px - clamp(32px, 8vh, 140px))' },
                    borderRadius: '16px',
                    boxShadow: '0 0 10px rgba(0, 0, 0, 0.1)',
                },
            }}
        >
            <Box sx={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', px: { xs: '24px', sm: '40px' }, pt: { xs: '24px', sm: '40px' }, pb: '4px' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Typography id="feedback-dialog-title" sx={{ ...textSx('24px', 700), lineHeight: 1.3 }}>
                        Share your feedback
                    </Typography>
                    <IconButton onClick={onClose} aria-label="Close feedback dialog">
                        <ClearIcon sx={{ color: 'var(--color-text-tertiary)' }} />
                    </IconButton>
                </Box>

                <Box sx={{ mt: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <Typography
                        sx={{
                            ...textSx('16px'),
                            ...seenSx(true),
                            ...(pending && termsLate ? { visibility: 'visible', opacity: 1, minHeight: { xs: '72px', sm: '48px' } } : {}),
                        }}
                        data-testid="feedback-intro"
                    >
                        {pending && termsLate ? introText(null, {}) : introText(terms, { canEarn, alreadyRewarded })}
                    </Typography>

                    <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        {[1, 2, 3, 4, 5].map((star) => (
                            <IconButton
                                key={star}
                                onClick={() => setRating(star)}
                                sx={{ p: 0, flex: '0 1 40px', minWidth: 0, height: '40px' }}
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
                        maxRows={10}
                        value={text}
                        onChange={(event) => { setText(event.target.value); setError(''); }}
                        placeholder={canEarn
                            ? 'What was useful, missing or wrong in this answer?'
                            : 'What did you think of this response?  (optional)'}
                        inputProps={{ 'aria-label': 'Your comment', maxLength: 5000 }}
                        fullWidth
                        sx={fieldSx}
                    />
                </Box>

                <Collapse in={canEarn} timeout={expandMs} unmountOnExit>
                    <Typography
                        sx={{
                            ...textSx('14px', meetsMin ? 600 : 400, meetsMin ? 'var(--color-brand-primary)' : 'var(--color-text-tertiary)'),
                            ...seenSx(canEarn),
                            pt: '12px',
                        }}
                        data-testid={!pending && canEarn ? 'feedback-progress' : undefined}
                    >
                        {meetsMin
                            ? `You’ll get ${sized.instantCredits} credits for this comment.`
                            : `${Math.min(words, sized.minCommentWords)}/${sized.minCommentWords} words to get ${sized.instantCredits} credits`}
                    </Typography>
                </Collapse>

                <Collapse in={offerCall} timeout={expandMs} unmountOnExit>
                    <Box sx={{ pt: '20px', ...seenSx(offerCall) }} data-testid={!pending && offerCall ? 'feedback-call' : undefined}>
                        <Box
                            sx={{
                                borderRadius: '12px',
                                backgroundColor: 'var(--color-background-subtle, #F5F7FA)',
                                px: '12px',
                                py: '8px',
                            }}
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
                                <Typography sx={{ ...textSx('14px', 400, 'var(--color-text-tertiary)'), pl: '34px' }}>
                                    {callText.note}
                                </Typography>
                            ) : null}
                        </Box>
                    </Box>
                </Collapse>

                <Collapse in={Boolean(terms)} timeout={expandMs} unmountOnExit>
                    <Box
                        component="fieldset"
                        sx={{ border: 0, p: 0, m: 0, pt: '20px', minWidth: 0, ...seenSx(Boolean(info)) }}
                        aria-label="How we may contact you"
                    >
                        <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
                            <Typography
                                sx={{ ...textSx('14px', 500), minHeight: { xs: '42px', sm: '21px' }, overflowWrap: 'anywhere' }}
                                data-testid="feedback-contact"
                            >
                                {contactSummary({
                                    method: pending ? CONTACT_ACCOUNT_EMAIL : contactMethod,
                                    accountEmail: sized.accountEmail,
                                    otherEmail,
                                    phone,
                                    interview,
                                })}
                            </Typography>
                            <MuiButton
                                onClick={() => setChoosingContact((shown) => !shown)}
                                aria-expanded={choosingContact}
                                aria-controls="feedback-contact-options"
                                aria-label={choosingContact ? 'Hide contact options' : 'Change how we contact you'}
                                sx={{
                                    ...textSx('14px', 600, 'var(--color-brand-primary)'),
                                    textTransform: 'none',
                                    flex: 'none',
                                    minWidth: 0,
                                    p: '0 4px',
                                }}
                            >
                                {choosingContact ? 'Hide' : 'Change'}
                            </MuiButton>
                        </Box>

                        <Collapse
                            in={choosingContact}
                            timeout={expandMs}
                            unmountOnExit
                            id="feedback-contact-options"
                            onEntered={() => optionsRef.current?.scrollIntoView?.({
                                block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth',
                            })}
                        >
                            <Box ref={optionsRef} sx={{ pt: '4px' }}>
                                <RadioGroup
                                    value={contactMethod}
                                    onChange={(event) => setContactMethod(event.target.value)}
                                    aria-label="How to contact you"
                                    sx={{ '& .MuiFormControlLabel-label': { minWidth: 0 } }}
                                >
                                    {sized.accountEmail ? (
                                        <FormControlLabel
                                            value={CONTACT_ACCOUNT_EMAIL}
                                            control={<Radio size="small" sx={{ p: '7px 9px' }} />}
                                            label={contactLabel(`Email me at ${sized.accountEmail}`)}
                                        />
                                    ) : null}
                                    <FormControlLabel
                                        value={CONTACT_OTHER_EMAIL}
                                        control={<Radio size="small" sx={{ p: '7px 9px' }} />}
                                        label={contactLabel('Email me at another address')}
                                    />
                                    <Collapse in={contactMethod === CONTACT_OTHER_EMAIL} timeout={expandMs} unmountOnExit>
                                        <TextField
                                            size="small"
                                            type="email"
                                            value={otherEmail}
                                            onChange={(event) => setOtherEmail(event.target.value)}
                                            placeholder="you@example.com"
                                            inputProps={{ 'aria-label': 'Email address', maxLength: 255 }}
                                            error={Boolean(otherEmail) && Boolean(contactError)}
                                            sx={{ ...fieldSx, ml: '30px', mb: '4px', width: 'calc(100% - 30px)' }}
                                            autoFocus
                                        />
                                    </Collapse>
                                    <FormControlLabel
                                        value={CONTACT_PHONE}
                                        control={<Radio size="small" sx={{ p: '7px 9px' }} />}
                                        label={contactLabel('Text me')}
                                    />
                                    <Collapse in={contactMethod === CONTACT_PHONE} timeout={expandMs} unmountOnExit>
                                        <TextField
                                            size="small"
                                            type="tel"
                                            value={phone}
                                            onChange={(event) => setPhone(event.target.value)}
                                            placeholder="Phone number"
                                            inputProps={{ 'aria-label': 'Phone number', maxLength: 40 }}
                                            error={Boolean(phone) && Boolean(contactError)}
                                            sx={{ ...fieldSx, ml: '30px', mb: '4px', width: 'calc(100% - 30px)' }}
                                            autoFocus
                                        />
                                    </Collapse>
                                    <FormControlLabel
                                        value={CONTACT_NONE}
                                        control={<Radio size="small" sx={{ p: '7px 9px' }} />}
                                        label={contactLabel('Don’t contact me')}
                                        disabled={interview}
                                    />
                                </RadioGroup>
                                <Typography sx={{ ...textSx('13px', 400, 'var(--color-text-tertiary)'), pb: '4px' }}>
                                    We’ll only use this to reach you about this feedback.
                                </Typography>
                            </Box>
                        </Collapse>

                        <Typography sx={{ ...textSx('13px', 400, 'var(--color-text-tertiary)'), pt: '4px' }}>
                            {sized.enabled && sized.instantCredits > 0 && sized.reviewCredits > 0
                                ? `If our team uses your suggestion, we’ll add ${sized.reviewCredits} more credits. `
                                : ''}
                            {sized.reviewHours > 0
                                ? `We aim to reply within ${sized.reviewHours} hours; weekends may take longer.`
                                : ''}
                        </Typography>
                    </Box>
                </Collapse>
            </Box>

            <Box sx={{ position: 'relative', flex: 'none', px: { xs: '24px', sm: '40px' }, pt: '28px', pb: { xs: '24px', sm: '40px' } }}>
                {/* In the space above the buttons, so it moves nothing. */}
                <Typography
                    role="status"
                    data-testid="feedback-hint"
                    sx={{
                        ...textSx('13px', 400, 'var(--color-text-tertiary)'),
                        position: 'absolute',
                        top: '4px',
                        right: { xs: '24px', sm: '40px' },
                    }}
                >
                    {hint}
                </Typography>
                <Collapse in={Boolean(error)} timeout={expandMs} unmountOnExit>
                    <Typography role="alert" sx={{ ...textSx('14px', 400, 'var(--color-status-error-text)'), pb: '12px' }}>
                        {error}
                    </Typography>
                </Collapse>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: { xs: '12px', sm: '16px' } }}>
                    <MuiButton
                        onClick={onClose}
                        sx={{
                            ...textSx('16px'),
                            ...buttonSx,
                            border: '1px solid var(--color-border-strong)',
                            backgroundColor: 'var(--color-background-surface)',
                            minWidth: { xs: 0, sm: '96px' },
                        }}
                    >
                        Cancel
                    </MuiButton>
                    <MuiButton
                        onClick={submit}
                        disabled={!canSubmit}
                        sx={{
                            ...textSx('16px', 400, 'var(--color-neutral-white)'),
                            ...buttonSx,
                            backgroundColor: 'var(--color-brand-primary)',
                            minWidth: { xs: 0, sm: '170px' },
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
