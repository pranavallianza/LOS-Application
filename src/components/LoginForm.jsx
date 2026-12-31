"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Headset,
  House,
  Landmark,
  LockKeyhole,
  LogIn,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import loginBackground from "../public/asset/nexlos-login-background.png";
import { login, verifyOtp, LOGOUT_PENDING_KEY } from "../services/login";
import ForgotPasswordRequest from "./ForgotPasswordRequest";

const AUTH_REDIRECT_GUARD_KEY = "los-auth-redirect-ts";

function hasActiveStoredSession() {
  try {
    if (window.sessionStorage.getItem(LOGOUT_PENDING_KEY) === "true") return false;
    const raw = window.localStorage.getItem("authData");
    if (!raw) return false;
    const auth = JSON.parse(raw);
    const token = auth?.accessToken;
    if (typeof token !== "string" || !token.trim()) return false;
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(window.atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")));
    return Number.isFinite(claims?.exp) && claims.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

export default function LoginForm() {
  const [redirectingToDashboard, setRedirectingToDashboard] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [otpStep, setOtpStep] = useState(false);
  const [tempToken, setTempToken] = useState("");
  const [devOtp, setDevOtp] = useState("");
  const [otp, setOtp] = useState("");
  const otpInputRefs = useRef([]);

  useEffect(() => {
    const redirectIfAuthenticated = (event) => {
      if (!hasActiveStoredSession()) return;

      // Avoid redirect loops if localStorage holds a token whose httpOnly cookie is missing/expired.
      if (!event?.persisted) {
        const lastAttempt = Number(window.sessionStorage.getItem(AUTH_REDIRECT_GUARD_KEY) || 0);
        if (lastAttempt && Date.now() - lastAttempt < 2000) {
          window.sessionStorage.removeItem(AUTH_REDIRECT_GUARD_KEY);
          window.localStorage.removeItem("authData");
          return;
        }
        window.sessionStorage.setItem(AUTH_REDIRECT_GUARD_KEY, String(Date.now()));
      }

      setRedirectingToDashboard(true);
      window.location.replace("/dashboard");
    };

    redirectIfAuthenticated();
    window.addEventListener("pageshow", redirectIfAuthenticated);
    return () => window.removeEventListener("pageshow", redirectIfAuthenticated);
  }, []);

  function updateOtpFromPaste(pastedValue, startIndex = 0) {
    const pastedDigits = pastedValue.replace(/\D/g, "");
    const targetIndex = pastedDigits.length >= 6 ? 0 : startIndex;
    const digits = pastedDigits.slice(0, 6 - targetIndex);
    const nextOtp = otp.padEnd(6, " ").split("");

    digits.split("").forEach((digit, offset) => {
      nextOtp[targetIndex + offset] = digit;
    });

    setOtp(nextOtp.join(""));
    otpInputRefs.current[Math.min(targetIndex + digits.length, 5)]?.focus();
  }

  function handleOtpChange(event, index) {
    const digits = event.target.value.replace(/\D/g, "");

    if (digits.length > 1) {
      updateOtpFromPaste(digits, index);
      return;
    }

    const nextOtp = otp.padEnd(6, " ").split("");
    nextOtp[index] = digits || " ";
    setOtp(nextOtp.join(""));

    if (digits && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  }

  function handleOtpKeyDown(event, index) {
    if (event.key === "Backspace" && otp[index]?.trim()) {
      event.preventDefault();
      const nextOtp = otp.padEnd(6, " ").split("");
      nextOtp[index] = " ";
      setOtp(nextOtp.join(""));
    } else if (event.key === "Backspace" && index > 0) {
      event.preventDefault();
      const nextOtp = otp.padEnd(6, " ").split("");
      nextOtp[index - 1] = " ";
      setOtp(nextOtp.join(""));
      otpInputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      otpInputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < 5) {
      event.preventDefault();
      otpInputRefs.current[index + 1]?.focus();
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      if (otpStep) {
        const response = await verifyOtp({
          email,
          tempToken,
          otp: otp.replace(/\D/g, ""),
        });
        window.localStorage.setItem("authData", JSON.stringify(response.data));
      } else {
        const response = await login({ email, password });
        const returnedTempToken = response.data?.tempToken;
        const twoFactorRequired =
          response.data?.twoFactorRequired || response.data?.otpRequired;
        if (twoFactorRequired || returnedTempToken) {
          if (!returnedTempToken && !response.data?.twoFactorRequired) {
            throw new Error("The login response did not include a temporary token");
          }

          setTempToken(returnedTempToken || "");
          const returnedOtp = response.data?.otp ?? response.data?.devOtp;
          const visibleOtp =
            typeof returnedOtp === "string" ||
            typeof returnedOtp === "number"
              ? String(returnedOtp)
              : "";
          setDevOtp(/^\d{6}$/.test(visibleOtp) ? visibleOtp : "");
          setOtp("");
          setOtpStep(true);
          return;
        }

        window.localStorage.setItem("authData", JSON.stringify(response.data));
      }

      window.sessionStorage.removeItem(LOGOUT_PENDING_KEY);
      window.sessionStorage.removeItem(AUTH_REDIRECT_GUARD_KEY);
      window.location.replace("/dashboard");
    } catch (requestError) {
      setError(requestError.message || "Unable to sign in");
    } finally {
      setIsSubmitting(false);
    }
  }

  const heading = showForgotPassword
    ? "Forgot Password?"
    : otpStep
      ? "Verify your identity"
      : "Welcome Back";
  const description = showForgotPassword
    ? "Enter your email address and we will send you a password reset link."
    : otpStep
      ? <>Enter the 6-digit OTP sent to <strong className="nexlos-login-email">{email}</strong></>
      : "Login to your account to continue with Loan Origination.";

  if (redirectingToDashboard) {
    return null;
  }

  return (
    <main className="nexlos-login-page">
      <div className="nexlos-login-background" aria-hidden="true">
        <img src={loginBackground.src} alt="" />
        <div className="nexlos-login-wash" />
      </div>

      <header className="nexlos-login-header">
        <div className="nexlos-login-brand" aria-label="Allianza Bank, Progress Together">
          <span className="nexlos-login-brandmark" aria-hidden="true"><Landmark size={32} strokeWidth={2.4} /></span>
          <span className="nexlos-login-brandcopy">
            <strong>Allianza Bank</strong>
            <small>Progress Together</small>
          </span>
        </div>
        <div className="nexlos-login-trust">
          <ShieldCheck size={19} strokeWidth={2.1} />
          <span>Secure <i /> Trusted <i /> Reliable</span>
        </div>
      </header>

      <div className="nexlos-login-layout">
        <section className="nexlos-login-story" aria-label="Loan origination">
          <h1>Bank Loan<br /><span>Origination System</span></h1>
          <p className="nexlos-login-tagline">Faster · Smarter · Customer Focused</p>
          <span className="nexlos-login-story-accent" aria-hidden="true" />
        </section>

        <section className="nexlos-login-card" aria-label="Sign in to Allianza Bank">
          <div className="nexlos-login-card-brand" aria-label="NexLOS">
            <span className="nexlos-login-card-mark" aria-hidden="true">
              <House size={39} strokeWidth={2.5} />
              <span className="nexlos-login-card-windows">
                <i /><i /><i /><i />
              </span>
            </span>
            <strong>Nex<span>LOS</span></strong>
          </div>
          <h2>{heading}</h2>
          <p className="nexlos-login-description">{description}</p>
          <span className="nexlos-login-card-accent" aria-hidden="true" />

          <form onSubmit={handleSubmit} className="nexlos-login-form">
            {showForgotPassword ? (
              <div className="nexlos-forgot-content">
                <ForgotPasswordRequest onBack={() => setShowForgotPassword(false)} />
              </div>
            ) : otpStep ? (
              <>
                <div className="nexlos-otp-field">
                  <span id="otp-label">One-time password</span>
                  <div className="otp-inputs" role="group" aria-labelledby="otp-label">
                    {Array.from({ length: 6 }, (_, index) => (
                      <input
                        key={index}
                        ref={(element) => {
                          otpInputRefs.current[index] = element;
                        }}
                        className="otp-input"
                        type="text"
                        value={otp[index]?.trim() || ""}
                        onChange={(event) => handleOtpChange(event, index)}
                        onKeyDown={(event) => handleOtpKeyDown(event, index)}
                        onPaste={(event) => {
                          event.preventDefault();
                          updateOtpFromPaste(event.clipboardData.getData("text"), index);
                        }}
                        aria-label={`OTP digit ${index + 1}`}
                        autoFocus={index === 0}
                        inputMode="numeric"
                        pattern="[0-9]"
                        maxLength={6}
                        autoComplete={index === 0 ? "one-time-code" : "off"}
                        required
                      />
                    ))}
                  </div>
                </div>

                {devOtp && (
                  <p className="nexlos-login-dev-otp">
                    Development OTP: <strong>{devOtp}</strong>
                  </p>
                )}
                {error && <p className="nexlos-login-error" role="alert">{error}</p>}

                <button className="nexlos-login-submit" type="submit" disabled={isSubmitting}>
                  <LogIn size={17} />
                  {isSubmitting ? "Verifying..." : "Verify OTP"}
                  {!isSubmitting && <ArrowRight size={17} />}
                </button>
                <button
                  className="nexlos-login-back"
                  type="button"
                  onClick={() => {
                    setOtpStep(false);
                    setTempToken("");
                    setDevOtp("");
                    setOtp("");
                    setError("");
                  }}
                >
                  Back to login
                </button>
              </>
            ) : (
              <>
                <label className="nexlos-login-field">
                  <span>Username / Email</span>
                  <span className="nexlos-login-input">
                    <UserRound size={18} aria-hidden="true" />
                    <input
                      type="text"
                      autoComplete="username"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="Enter your username or email"
                      required
                    />
                  </span>
                </label>

                <label className="nexlos-login-field nexlos-login-password-label">
                  <span>Password</span>
                  <span className="nexlos-login-input">
                    <LockKeyhole size={18} aria-hidden="true" />
                    <input
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Enter your password"
                      required
                    />
                    <button
                      className="nexlos-login-password-toggle"
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </span>
                </label>

                <div className="nexlos-login-options">
                  <label>
                    <input type="checkbox" />
                    <span>Remember me</span>
                  </label>
                  <button type="button" onClick={() => setShowForgotPassword(true)}>
                    Forgot Password?
                  </button>
                </div>

                {error && <p className="nexlos-login-error" role="alert">{error}</p>}

                <button className="nexlos-login-submit" type="submit" disabled={isSubmitting}>
                  <LogIn size={17} />
                  {isSubmitting ? "Logging in..." : "Login"}
                  {!isSubmitting && <ArrowRight size={17} />}
                </button>
              </>
            )}
          </form>

          <div className="nexlos-login-divider"><span>OR</span></div>
          <button className="nexlos-login-contact" type="button">
            <Headset size={16} /> Contact Us
          </button>
        </section>
      </div>

      <footer className="nexlos-login-footer">
        <div className="nexlos-login-footer-content">
          <nav className="nexlos-login-footer-links" aria-label="Footer">
            <strong>NexLOS</strong>
            <span aria-hidden="true" />
            <span>Privacy Policy</span>
            <span aria-hidden="true" />
            <span>Terms &amp; Conditions</span>
            <span aria-hidden="true" />
            <span>Help</span>
          </nav>
          <span className="nexlos-login-copyright">© 2026 NexLOS. All rights reserved.</span>
          <div className="nexlos-login-socials" aria-label="Social media">
            <span className="nexlos-login-linkedin" role="img" aria-label="LinkedIn">in</span>
            <span className="nexlos-login-youtube" role="img" aria-label="YouTube"><i /></span>
            <span className="nexlos-login-x" role="img" aria-label="X">X</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
