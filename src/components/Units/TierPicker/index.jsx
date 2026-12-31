/**
 * Which service tier answers the next question — `standard` (shown as GPT-6 Luna), `advanced`
 * (GPT-6.1 Terra, the default) or `premium` (GPT-6.1 Sol).
 *
 * A chip showing the current tier, opening a panel of the tiers this pipeline offers with what
 * each costs in credits (service/serviceTiers.js). It replaced the model picker when the backend
 * stopped taking a `model` from the web app: the request names a tier and the agent maps it to a
 * model, but the reader still sees the model's name. The chip rides in the composer's own row,
 * as the model chip did.
 *
 * Two ways the value changes, and they are not the same event:
 *
 *   onChange         — the reader picked a row. Worth remembering across sessions.
 *   onResolveDefault — the prices arrived and nothing usable was held, so this is what the server
 *                      would use anyway. NOT remembered: storing it would pin today's default.
 *
 * A guest may use `GUEST_TIERS` — Terra (`GUEST_TIER`, their default) and Luna; the backend
 * refuses Premium with a 403. The panel still lists Premium — a guest should see what signing in
 * unlocks — but choosing it asks them to sign in (`onRequireSignIn`) instead of selecting it.
 *
 * `variant="list"` draws the rows in place, without the chip: the phone home composer has no room
 * in its row for the chip, so the tiers sit in its Options sheet instead.
 */
import './scoped.css';

import React, { useEffect, useRef, useState } from 'react';

import CheckIcon from '@mui/icons-material/Check';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { ClickAwayListener, Popper, useMediaQuery } from '@mui/material';

import { isGuestTier, tierCreditsForEffort } from '../../../service/serviceTiers';
import { trackGtagEvent } from '../../../utils/gtag';
import useTierChoice, { creditsText } from './useTierChoice';

const TierPicker = ({
    value,
    onChange,
    onResolveDefault,
    // 'chat' | 'deep_research' — the two price differently (Investigate costs more per query).
    pipeline = 'chat',
    /* Told when the menu opens and closes, so a composer can move its own popup (the home
       page's example list) out of the way. Optional. */
    onOpenChange,
    disabled = false,
    isGuest = false,
    // Called when a guest picks a tier only signed-in readers may use.
    onRequireSignIn,
    variant = 'chip',
    /* The composer's effort level (service/effortLevels.js), when the price shown should be that
       level's — High costs more than Medium on the same model. Omitted: the pipeline's price. */
    effort = '',
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const anchorRef = useRef(null);
    /* The chip shortens on a phone ("6.1 Sol"), where the composer's row has no room for the
       full name. The PANEL always shows full names. */
    const isNarrow = useMediaQuery('(max-width:767px)');

    // Through a ref so a parent passing an inline arrow cannot make this fire every render.
    const onOpenChangeRef = useRef(onOpenChange);
    onOpenChangeRef.current = onOpenChange;
    useEffect(() => {
        onOpenChangeRef.current?.(isOpen);
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) return undefined;
        const onKeyDown = (event) => {
            if (event.key !== 'Escape' || event.isComposing) return;
            event.preventDefault();
            event.stopPropagation();
            setIsOpen(false);
            anchorRef.current?.focus({ preventScroll: true });
        };
        document.addEventListener('keydown', onKeyDown, true);
        return () => document.removeEventListener('keydown', onKeyDown, true);
    }, [isOpen]);

    const { tiers, defaultTier, selected, selectedRow, clearResolved } = useTierChoice({
        value, pipeline, isGuest, onResolveDefault,
    });
    // Nothing honest to show before the prices land.
    if (!selected) return null;

    const close = () => setIsOpen(false);

    const options = (
        tiers.map((entry) => {
            const isSelected = entry.id === selected;
            const needsSignIn = isGuest && !isGuestTier(entry.id);
            return (
                <button
                    key={entry.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`model-picker-option${isSelected ? ' selected' : ''}`}
                    onClick={() => {
                        close();
                        if (isSelected) return;
                        if (needsSignIn) {
                            trackGtagEvent('chat_tier_sign_in_prompt', {
                                source: 'tier_picker',
                                tier: entry.id,
                            });
                            onRequireSignIn?.(entry);
                            return;
                        }
                        trackGtagEvent('chat_tier_select', {
                            source: 'tier_picker',
                            tier: entry.id,
                            pipeline,
                        });
                        clearResolved();
                        onChange?.(entry.id);
                    }}
                >
                    <span className="model-picker-option-text">
                        <span className="model-picker-option-label">
                            {entry.label}
                            {needsSignIn ? (
                                <span className="model-picker-option-badge">Sign in</span>
                            ) : entry.id === defaultTier && (
                                <span className="model-picker-option-badge">Default</span>
                            )}
                        </span>
                        <span className="model-picker-option-description">
                            {[creditsText(
                                effort && pipeline !== 'literature_review'
                                    ? tierCreditsForEffort(entry, effort)
                                    : entry.credits[pipeline],
                                pipeline,
                            ), entry.description]
                                .filter(Boolean).join(' · ')}
                        </span>
                    </span>
                    {isSelected && <CheckIcon className="model-picker-check" />}
                </button>
            );
        })
    );

    if (variant === 'list') {
        return (
            <div className="model-picker-list" role="listbox" aria-label="Model">
                {options}
            </div>
        );
    }

    return (
        <>
            <button
                type="button"
                ref={anchorRef}
                className="model-picker-trigger"
                disabled={disabled}
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                aria-label={`Model: ${selectedRow?.label || selected}`}
                onClick={() => setIsOpen((prev) => !prev)}
            >
                <span className="model-picker-trigger-label">
                    {(isNarrow ? selectedRow?.shortLabel : selectedRow?.label) || selected}
                </span>
                <ChevronRightIcon className={`model-picker-chevron${isOpen ? ' expanded' : ''}`} />
            </button>

            {isOpen && (
                <Popper
                    open
                    anchorEl={anchorRef.current}
                    placement="top-start"
                    modifiers={[{ name: 'offset', options: { offset: [0, 8] } }]}
                    className="model-picker-layer"
                >
                    <ClickAwayListener onClickAway={close}>
                        <div className="model-picker-panel" role="listbox" aria-label="Model">
                            {options}
                        </div>
                    </ClickAwayListener>
                </Popper>
            )}
        </>
    );
};

export default TierPicker;
