import React from 'react';
import { Dialog } from '@mui/material';

import { agoText } from './recentReviews';

/**
 * Asked before a review of the same topic is started again within a few minutes (recentReviews.js):
 * the earlier one is still being written or already done, and starting again is charged again.
 * Open the earlier review, start another anyway, or cancel.
 */
export default function DuplicateDialog({ recent, onOpen, onStartAgain, onClose }) {
    const open = Boolean(recent);
    return (
        <Dialog open={open} onClose={onClose} aria-labelledby="lr-duplicate-title"
                aria-describedby="lr-duplicate-body"
                PaperProps={{ className: 'lr-export lr-duplicate' }} BackdropProps={{ className: 'lr-export-backdrop' }}>
            {open && (<>
                <div className="lr-export-head">
                    <div className="lr-export-title" id="lr-duplicate-title">You just asked for this review</div>
                    <button type="button" className="lr-export-x" aria-label="Close" onClick={onClose}>×</button>
                </div>
                <p className="lr-duplicate-body" id="lr-duplicate-body">
                    You started a review of the same topic {agoText(recent.at)}. It is still being written or
                    already finished. Starting again writes a new review and charges it again.
                </p>
                <div className="lr-export-foot">
                    <button type="button" className="lr-btn-secondary" onClick={onStartAgain}>Start another</button>
                    {recent.publicId
                        ? <button type="button" className="lr-btn-primary" onClick={() => onOpen(recent.publicId)}>
                            Open the earlier review
                        </button>
                        : <button type="button" className="lr-btn-primary" onClick={onClose}>Cancel</button>}
                </div>
            </>)}
        </Dialog>
    );
}
