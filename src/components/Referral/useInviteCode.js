import { useCallback, useEffect, useRef, useState } from 'react';

import {
    checkReferralCode,
    clearReferralCode,
    getStoredReferralCode,
    normalizeReferralCode,
    storeReferralCode,
} from '../../service/referrals';

/**
 * The sign-in overlay's optional "Invite code" field: for a friend who was sent the code rather
 * than the link. The sign-in sends whatever code this browser holds (service/Auth.jsx), so the
 * field only has to put a good code where the link would have.
 *
 * A typed code is CHECKED, not just stored: the check is what plants the guest cookie the backend
 * requires (service/referrals.js), so a code stored without it would always come back
 * `not_eligible`. It is checked when the field is left, and `settle()` waits for that before an
 * email sign-in goes on.
 *
 *   status  'idle'      nothing typed, or typed and not checked yet
 *           'checking'
 *           'valid'     stored; `credits` is the sign-up bonus
 *           'invalid'   not stored
 *           'unknown'   the check could not be made: stored, and the sign-in will judge it
 *           'stored'    held from an invite link (already checked on arrival)
 */
const useInviteCode = (isOpen) => {
    const [open, setOpen] = useState(false);
    const [code, setCode] = useState('');
    const [status, setStatus] = useState('idle');
    const [credits, setCredits] = useState(null);
    const pending = useRef(null); // { code, promise }

    // Each time the overlay opens, show the code this browser already holds, if any.
    useEffect(() => {
        if (!isOpen) return;
        const stored = getStoredReferralCode();
        setCode(stored);
        setOpen(Boolean(stored));
        setStatus(stored ? 'stored' : 'idle');
        setCredits(null);
        pending.current = stored ? { code: stored, promise: Promise.resolve() } : null;
    }, [isOpen]);

    const check = useCallback((raw) => {
        const next = normalizeReferralCode(raw);
        if (!next) {
            clearReferralCode();
            pending.current = null;
            setStatus('idle');
            return Promise.resolve();
        }
        if (pending.current?.code === next) return pending.current.promise;
        setStatus('checking');
        const promise = checkReferralCode(next).then((result) => {
            if (pending.current?.code !== next) return; // edited meanwhile
            if (!result) {
                storeReferralCode(next);
                setStatus('unknown');
            } else if (result.valid) {
                storeReferralCode(next);
                setCredits(result.inviteeCredits);
                setStatus('valid');
            } else {
                clearReferralCode();
                setStatus('invalid');
            }
        });
        pending.current = { code: next, promise };
        return promise;
    }, []);

    const onChange = useCallback((value) => {
        const next = normalizeReferralCode(value);
        setCode(next);
        setCredits(null);
        setStatus('idle');
        // A code that was being held no longer matches what the field says.
        pending.current = null;
        clearReferralCode();
    }, []);

    const onBlur = useCallback(() => { check(code); }, [check, code]);

    /** Resolves once the code in the field has been checked (and stored, when good). */
    const settle = useCallback(() => check(code), [check, code]);

    return { open, setOpen, code, status, credits, onChange, onBlur, settle };
};

export default useInviteCode;
