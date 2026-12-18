import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

import * as AuthService from '../../service/Auth';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  // Signing in happens in an overlay on top of whatever page the user is on,
  // rather than by navigating away to a dedicated route.
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  // Why the overlay opened, when something asked for it (a guest picking Premium, a guest's
  // monthly allowance used up). Shown above the sign-in options; empty for a plain "Log in".
  const [loginReason, setLoginReason] = useState('');
  // An invite that paid out on this sign-in: `{ credits }`, shown once as a welcome (Layout).
  const [referralWelcome, setReferralWelcome] = useState(null);
  const dismissReferralWelcome = useCallback(() => setReferralWelcome(null), []);

  // Check for existing authentication on mount
  useEffect(() => {
    const initAuth = () => {
      const token = AuthService.getToken();
      const currentUser = AuthService.getCurrentUser();

      if (token && currentUser) {
        setUser(currentUser);
        setIsAuthenticated(true);
      }

      setLoading(false);
    };

    initAuth();
  }, []);

  // Login function
  // - Email-only mode: login(email) => send verification code
  // - Legacy mode: login(username, password) => password login
  const login = async (identifier, password) => {
    // Email login/signup in one flow
    if (!password) {
      const result = await AuthService.sendVerificationCode(identifier);
      return result;
    }

    // Legacy username/password login
    const result = await AuthService.login(identifier, password);

    if (result.success) {
      setUser(result.user);
      setIsAuthenticated(true);
    }

    return result;
  };

  // Signup function (legacy)
  const signup = async (username, email, password) => {
    const result = await AuthService.signup(username, email, password);
    return result;
  };

  // Send verification code (new email auth)
  const sendCode = async (email) => {
    const result = await AuthService.sendVerificationCode(email);
    return result;
  };

  // Only a payout is announced; every other outcome of a sent code is silent by design
  // (service/referrals.js, parseReferralResult).
  const noteReferral = (referral) => {
    if (referral?.applied) setReferralWelcome({ credits: referral.credits, pending: referral.pending === true });
  };

  // Verify code and login (new email auth)
  const verifyCode = async (email, code) => {
    const result = await AuthService.verifyCode(email, code);

    if (result.success) {
      setUser(result.user);
      setIsAuthenticated(true);
      noteReferral(result.referral);
    }

    return result;
  };

  // Google login (ID token)
  const loginWithGoogle = async (credential) => {
    const result = await AuthService.loginWithGoogle(credential);

    if (result.success) {
      setUser(result.user);
      setIsAuthenticated(true);
      noteReferral(result.referral);
    }

    return result;
  };

  // Logout function
  const logout = async () => {
    const result = await AuthService.logout();

    setUser(null);
    setIsAuthenticated(false);

    return result;
  };

  // Update username (email auth)
  const updateUsername = async (newUsername) => {
    const result = await AuthService.updateUsername(newUsername);

    if (result.success && result.user) {
      setUser(result.user);
    }

    return result;
  };

  // Update the profile picture (email auth)
  const updateAvatar = async (avatarId) => {
    const result = await AuthService.updateAvatar(avatarId);

    if (result.success) {
      setUser((currentUser) => (
        result.user || (currentUser ? { ...currentUser, avatar_id: avatarId } : currentUser)
      ));
    }

    return result;
  };

  // Re-read the user from the server, so a choice made elsewhere shows up here.
  const refreshUser = async () => {
    const result = await AuthService.fetchCurrentUser();

    if (result.success && result.user) {
      setUser(result.user);
    }

    return result;
  };

  // Only a string counts as a reason: this is also wired straight to onClick handlers, which
  // hand it the click event.
  const openLoginModal = (reason) => {
    setLoginReason(typeof reason === 'string' ? reason : '');
    setIsLoginModalOpen(true);
  };
  const closeLoginModal = () => {
    setIsLoginModalOpen(false);
    setLoginReason('');
  };

  // Close the overlay as soon as the user is signed in.
  useEffect(() => {
    if (isAuthenticated) {
      setIsLoginModalOpen(false);
    }
  }, [isAuthenticated]);

  const value = {
    user,
    isAuthenticated,
    loading,
    login,
    signup,
    sendCode,
    verifyCode,
    loginWithGoogle,
    updateUsername,
    updateAvatar,
    refreshUser,
    logout,
    isLoginModalOpen,
    loginReason,
    openLoginModal,
    closeLoginModal,
    referralWelcome,
    dismissReferralWelcome
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

// Custom hook to use auth context
export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
};
