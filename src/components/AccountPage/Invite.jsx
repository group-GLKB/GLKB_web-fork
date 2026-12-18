import React from 'react';

import { inviteLink } from '../../service/referrals';
import { trackGtagEvent } from '../../utils/gtag';

const count = (n) => (Number.isFinite(n) ? n.toLocaleString('en-US') : '—');

const copyText = async (text) => {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch (error) {
        // No clipboard API (an http page, an old browser): the old way.
        try {
            const field = document.createElement('textarea');
            field.value = text;
            field.setAttribute('readonly', '');
            field.style.position = 'fixed';
            field.style.opacity = '0';
            document.body.appendChild(field);
            field.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(field);
            return ok;
        } catch (fallbackError) {
            return false;
        }
    }
};

/** The rule in one sentence, every figure from the server (`GET /referrals/me`). */
export const inviteRulesText = (referral) => {
    if (!referral) return '';
    const parts = [
        // Both bonuses are paid together, at the friend's first answered question (2026-12-17).
        `Friends who sign up with your link get ${count(referral.inviteeCredits)} credits, and you get ${count(referral.inviterCredits)}, when each one asks their first question.`,
    ];
    if (Number.isFinite(referral.maxInvites)) {
        parts.push(`Up to ${count(referral.maxInvites)} friend${referral.maxInvites === 1 ? '' : 's'}.`);
    }
    return parts.join(' ');
};

/**
 * Settings → Invite friends. `referral` is `parseMyReferral`'s shape, null while loading and
 * `false` when it could not be read; `onToast(message)` reports a copy.
 */
const InvitePanel = ({ referral, onToast }) => {
    if (referral === null) {
        return <p className="invite-lead">Loading…</p>;
    }
    if (referral === false) {
        return <p className="invite-lead">Your invite link could not be loaded. Try again in a moment.</p>;
    }
    if (!referral.enabled) {
        return <p className="invite-lead">Invites are paused for now.</p>;
    }

    const link = inviteLink(referral.code);
    const max = referral.maxInvites;
    const usedUp = referral.remainingInvites === 0;
    const percent = Number.isFinite(max) && max > 0 ? Math.min(100, (referral.invited / max) * 100) : 0;

    const copy = async (text, what) => {
        const ok = await copyText(text);
        trackGtagEvent('invite_copy_click', { what, ok });
        onToast(ok ? `${what} copied` : 'Could not copy — select it and copy instead');
    };

    return (
        <>
            <p className="invite-lead">{inviteRulesText(referral)}</p>

            <div className="settings-row settings-row-figure">
                <span className="settings-row-labels invite-link-labels">
                    <span className="settings-row-label">Your invite link</span>
                    <span className="settings-row-sub invite-link">{link}</span>
                </span>
                {usedUp ? (
                    <span className="settings-row-chip">All invites used</span>
                ) : (
                    <button type="button" className="settings-row-action" onClick={() => copy(link, 'Invite link')}>
                        Copy link
                    </button>
                )}
            </div>

            <div className="settings-row">
                <span className="settings-row-labels">
                    <span className="settings-row-label">Invite code</span>
                    <span className="settings-row-sub invite-code">{referral.code}</span>
                </span>
                {usedUp ? null : (
                    <button type="button" className="settings-row-action" onClick={() => copy(referral.code, 'Invite code')}>
                        Copy code
                    </button>
                )}
            </div>

            <div className="settings-row settings-row-stacked">
                <div className="settings-row-head">
                    <span className="settings-row-label">Friends invited</span>
                    <span className="settings-row-chip">
                        {count(referral.invited)}{Number.isFinite(max) ? ` / ${count(max)}` : ''}
                    </span>
                </div>
                {Number.isFinite(max) && max > 0 ? (
                    <div
                        className="subscription-progress"
                        role="progressbar"
                        aria-label="Friends invited"
                        aria-valuemin={0}
                        aria-valuemax={max}
                        aria-valuenow={referral.invited}
                    >
                        <div className="subscription-progress-fill" style={{ width: `${percent}%` }} />
                    </div>
                ) : null}
                <div className="subscription-progress-footer">
                    <span className="subscription-progress-used">
                        {referral.pending > 0
                            ? `${count(referral.pending)} yet to ask their first question`
                            : `${count(referral.rewarded)} rewarded`}
                    </span>
                    <span>
                        {Number.isFinite(referral.remainingInvites) ? `${count(referral.remainingInvites)} left` : ''}
                    </span>
                </div>
            </div>

            <div className="settings-row settings-row-last settings-row-figure">
                <span className="settings-row-labels">
                    <span className="settings-row-label">Credits earned</span>
                    <span className="settings-figure">{count(referral.creditsEarned)}</span>
                </span>
            </div>
            {usedUp ? (
                <p className="invite-note">
                    All your invites are used. Friends who sign up with your link now won&apos;t get the bonus.
                </p>
            ) : null}
        </>
    );
};

export default InvitePanel;
