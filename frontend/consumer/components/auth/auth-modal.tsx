"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { X, Eye, EyeOff } from "lucide-react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { getAuthEmailError, requestPasswordReset, resetPasswordWithCode } from "@/api/auth";
import { useAuth } from "@/components/auth/auth-facade";
import { consumeLoginAfterLogout } from "@/components/auth/auth-redirect";
import styles from "./auth.module.css";

type AuthModalMode = "login" | "signup" | "forgot" | "reset" | "verify_signup";

const modalCopy: Record<AuthModalMode, { title: string; subtitle: string }> = {
  login: { title: "Welcome Back", subtitle: "Sign in to continue" },
  signup: { title: "Create Account", subtitle: "Join us and start shopping" },
  forgot: { title: "Forgot Password", subtitle: "Enter your registered email address and we'll help you reset your password." },
  reset: { title: "Verify OTP", subtitle: "We've sent a OTP to your email." },
  verify_signup: { title: "Verify Account", subtitle: "We've sent an OTP to your email." },
};

export function AuthModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<AuthModalMode>("login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [signupName, setSignupName] = useState("");
  const [signupPhone, setSignupPhone] = useState("");
  const [verificationId, setVerificationId] = useState("");
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");

  const { isSignedIn, refresh, signIn, signUp, verifySignup } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const modalRef = useRef<HTMLDivElement>(null);
  const modalContentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (pathname !== "/" || isSignedIn || !consumeLoginAfterLogout()) return;

    const frame = window.requestAnimationFrame(() => {
      window.dispatchEvent(new CustomEvent("dsg:open-auth"));
    });

    return () => window.cancelAnimationFrame(frame);
  }, [isSignedIn, pathname]);

  useEffect(() => {
    const handleOpen = (event: Event) => {
      if (!isSignedIn) {
        const detail = (event as CustomEvent<{ pendingPath?: string; reason?: string }>).detail;
        setIsOpen(true);
        setMode("login");
        setPendingPath(detail?.pendingPath ?? null);
        const prompts: Record<string, string> = {
          "custom-murti": "Please login or create an account to use Custom Moorti.",
          wishlist: "Sign in or create an account to use your wishlist.",
        };
        setPrompt(prompts[detail?.reason ?? ""] ?? "");
        setError("");
        setSuccess("");
        setShowPassword(false);
      }
    };

    window.addEventListener("dsg:open-auth", handleOpen);
    return () => window.removeEventListener("dsg:open-auth", handleOpen);
  }, [isSignedIn]);

  function closeModal() {
    setIsOpen(false);
    setPendingPath(null);
    setPrompt("");
    setResetEmail("");
    setSignupName("");
    setSignupPhone("");
    setVerificationId("");
    setShowPassword(false);
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        closeModal();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [isOpen]);

  useEffect(() => {
    modalContentRef.current?.scrollTo({ top: 0 });
  }, [mode]);

  if (!isOpen) return null;

  function switchMode(nextMode: AuthModalMode) {
    setMode(nextMode);
    setError("");
    setSuccess("");
    setShowPassword(false);
  }

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");
    const form = new FormData(e.currentTarget);

    try {
      const result: any = await signIn({ email: form.get("email"), password: form.get("password") });
      if (result?.requires_verification) {
        setResetEmail(String(form.get("email") || ""));
        setVerificationId(result.verification_id || result.verificationId || "");
        setMode("verify_signup");
        setSuccess(result.message || "An OTP has been sent to your email.");
        return;
      }
      const nextPath = pendingPath;
      closeModal();
      if (nextPath) router.push(nextPath);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Email or password is incorrect.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");
    const form = new FormData(e.currentTarget);

    const password = form.get("password") as string;
    const confirmPassword = form.get("confirmPassword") as string;

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      setLoading(false);
      return;
    }

    try {
      const result: any = await signUp({
        name: form.get("name"),
        email: form.get("email"),
        password: password,
      });
      if (result?.requires_verification) {
        setResetEmail(String(form.get("email")));
        setSignupName(String(form.get("name") || ""));
        setSignupPhone(String(form.get("phone") || ""));
        setVerificationId(result.verification_id || result.verificationId || "");
        setMode("verify_signup");
        setSuccess(result.message || "An OTP has been sent to your email.");
        return;
      }
      await refresh();
      const nextPath = pendingPath;
      closeModal();
      if (nextPath) router.push(nextPath);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Account creation failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") || "").trim();
    const emailError = getAuthEmailError(email);

    if (emailError) {
      setError(emailError);
      setLoading(false);
      return;
    }

    try {
      const result = await requestPasswordReset(email);
      setResetEmail(email);
      setVerificationId(result.verificationId || "");
      setMode("reset");
      setSuccess(result.message || "If an account exists for this email, an OTP has been sent.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Password reset request failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");
    const form = new FormData(e.currentTarget);
    const code = String(form.get("code") || "").trim();
    const newPassword = String(form.get("newPassword") || "");
    const confirmPassword = String(form.get("confirmPassword") || "");

    if (!/^\d{6}$/.test(code)) {
      setError("Please enter the 6-digit OTP from your email.");
      setLoading(false);
      return;
    }

    if (!newPassword) {
      setError("Please enter a new password.");
      setLoading(false);
      return;
    }

    if (newPassword.length < 8) {
      setError("Your new password must be at least 8 characters.");
      setLoading(false);
      return;
    }

    if (!confirmPassword) {
      setError("Please confirm your new password.");
      setLoading(false);
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      setLoading(false);
      return;
    }

    try {
      const result = await resetPasswordWithCode({ email: resetEmail, code, verificationId, newPassword });
      setMode("login");
      setSuccess(result.message);
      setResetEmail("");
      setVerificationId("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to reset your password. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifySignup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");
    const form = new FormData(e.currentTarget);
    const code = String(form.get("code") || "").trim();

    if (!/^\d{6}$/.test(code)) {
      setError("Please enter the 6-digit OTP from your email.");
      setLoading(false);
      return;
    }

    try {
      await verifySignup({ email: resetEmail, code, name: signupName, phone: signupPhone, verificationId });
      await refresh();
      const nextPath = pendingPath;
      closeModal();
      if (nextPath) router.push(nextPath);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to verify your account. Please check the OTP and try again.");
    } finally {
      setLoading(false);
    }
  }

  const copy = modalCopy[mode];

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true">
      <button
        className={styles.modalBackdrop}
        type="button"
        onClick={closeModal}
        aria-label="Close modal overlay"
        tabIndex={-1}
      />
      <div className={`${styles.modalContainer} ${mode === "signup" ? styles.signupModal : ""}`} ref={modalRef}>
        <div className={styles.modalLayout}>
          <div className={styles.modalImageSection}>
            <Image
              src="/brand/login_modal.png"
              alt="The Legacy of Faith - Divine Stone Gallery"
              fill
              sizes="(max-width: 768px) 100vw, 400px"
              className={styles.modalImage}
              priority
            />
          </div>
          <div className={styles.modalContentSection} ref={modalContentRef}>
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>{copy.title}</h2>
                <p className={styles.modalSubtitle}>{prompt || copy.subtitle}</p>
              </div>
              <button
                type="button"
                className={styles.modalCloseButton}
                onClick={closeModal}
                aria-label="Close authentication modal"
              >
                <X size={18} strokeWidth={2} />
              </button>
            </div>

            <div className={styles.modalBody}>
              {mode === "login" ? (
                <form className={styles.modalForm} onSubmit={handleLogin}>
                  <label>
                    <span>Email Address</span>
                    <input name="email" type="email" required autoComplete="email" disabled={loading} />
                  </label>
                  <label>
                    <span>Password</span>
                    <div className={styles.passwordInputWrapper}>
                      <input
                        name="password"
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete="current-password"
                        disabled={loading}
                      />
                      <button
                        type="button"
                        className={styles.passwordToggle}
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </label>
                  <button type="button" className={styles.forgotPasswordButton} disabled={loading} onClick={() => switchMode("forgot")}>
                    Forgot Password?
                  </button>

                  {error && <div className={styles.modalError}>{error}</div>}
                  {success && <div className={styles.modalSuccess}>{success}</div>}

                  <button type="submit" className={styles.modalSubmit} disabled={loading}>
                    {loading ? "Signing in..." : "LOGIN"}
                  </button>

                  <div className={styles.modalFooter}>
                    <p>Don&apos;t have an account? <button type="button" onClick={() => switchMode("signup")}>Sign Up</button></p>
                  </div>
                </form>
              ) : mode === "signup" ? (
                <form className={styles.modalForm} onSubmit={handleSignup}>
                  <label>
                    <span>Name</span>
                    <input name="name" type="text" placeholder="Your full name" required autoComplete="name" disabled={loading} />
                  </label>
                  <label>
                    <span>Email Address</span>
                    <input name="email" type="email" placeholder="you@example.com" required autoComplete="email" disabled={loading} />
                  </label>
                  <label>
                    <span>Password</span>
                    <div className={styles.passwordInputWrapper}>
                      <input
                        name="password"
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={8}
                        placeholder="At least 8 characters"
                        autoComplete="new-password"
                        disabled={loading}
                      />
                      <button
                        type="button"
                        className={styles.passwordToggle}
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </label>
                  <p className={styles.signupPasswordHint}>Use at least 8 characters for your password.</p>
                  <label>
                    <span>Confirm Password</span>
                    <input
                      name="confirmPassword"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={8}
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
                      disabled={loading}
                    />
                  </label>

                  {error && <div className={styles.modalError}>{error}</div>}
                  {success && <div className={styles.modalSuccess}>{success}</div>}

                  <button type="submit" className={styles.modalSubmit} disabled={loading}>
                    {loading ? "Creating account..." : "CREATE ACCOUNT"}
                  </button>

                  <div className={styles.modalFooter}>
                    <p>Already have an account? <button type="button" onClick={() => switchMode("login")}>Login</button></p>
                  </div>
                </form>
              ) : mode === "forgot" ? (
                <form className={styles.modalForm} onSubmit={handleForgotPassword}>
                  <label>
                    <span>Email Address</span>
                    <input name="email" type="email" required autoComplete="email" disabled={loading} />
                  </label>

                  {error && <div className={styles.modalError}>{error}</div>}
                  {success && <div className={styles.modalSuccess}>{success}</div>}

                  <button type="submit" className={styles.modalSubmit} disabled={loading}>
                    {loading ? "Sending OTP..." : "SEND OTP"}
                  </button>

                  <div className={styles.modalFooter}>
                    <p>Remembered your password? <button type="button" disabled={loading} onClick={() => switchMode("login")}>Back to Login</button></p>
                  </div>
                </form>
              ) : mode === "verify_signup" ? (
                <form className={styles.modalForm} onSubmit={handleVerifySignup}>
                  <p className={styles.authHelpText}>Enter the 6-digit code sent to {resetEmail} to verify your account.</p>
                  <label>
                    <span>OTP</span>
                    <input
                      name="code"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      autoComplete="one-time-code"
                      required
                      disabled={loading}
                    />
                  </label>

                  {error && <div className={styles.modalError}>{error}</div>}
                  {success && <div className={styles.modalSuccess}>{success}</div>}

                  <button type="submit" className={styles.modalSubmit} disabled={loading}>
                    {loading ? "Verifying..." : "VERIFY ACCOUNT"}
                  </button>

                  <div className={styles.modalFooter}>
                    <p><button type="button" disabled={loading} onClick={() => switchMode("signup")}>Back to Sign Up</button></p>
                  </div>
                </form>
              ) : (
                <form className={styles.modalForm} onSubmit={handleResetPassword}>
                  <p className={styles.authHelpText}>Enter the 6-digit code sent to {resetEmail} and choose a new password.</p>
                  <label>
                    <span>OTP</span>
                    <input
                      name="code"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      autoComplete="one-time-code"
                      required
                      disabled={loading}
                    />
                  </label>
                  <label>
                    <span>New Password</span>
                    <div className={styles.passwordInputWrapper}>
                      <input
                        name="newPassword"
                        type={showPassword ? "text" : "password"}
                        minLength={8}
                        autoComplete="new-password"
                        required
                        disabled={loading}
                      />
                      <button
                        type="button"
                        className={styles.passwordToggle}
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </label>
                  <label>
                    <span>Confirm Password</span>
                    <input
                      name="confirmPassword"
                      type={showPassword ? "text" : "password"}
                      minLength={8}
                      autoComplete="new-password"
                      required
                      disabled={loading}
                    />
                  </label>

                  {error && <div className={styles.modalError}>{error}</div>}
                  {success && <div className={styles.modalSuccess}>{success}</div>}

                  <button type="submit" className={styles.modalSubmit} disabled={loading}>
                    {loading ? "Resetting Password..." : "RESET PASSWORD"}
                  </button>

                  <div className={styles.modalFooter}>
                    <p><button type="button" disabled={loading} onClick={() => switchMode("forgot")}>Back</button></p>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
