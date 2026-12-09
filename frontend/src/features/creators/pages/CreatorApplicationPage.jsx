import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  AlertCircle,
  Clock,
  KeyRound,
} from 'lucide-react';
import { setCredentials } from '../../auth/authSlice';
import api from '../../../lib/axios';

const PENDING_APP_KEY = 'ay_pending_creator_application';

const isPlaceholderEmail = (email) => {
  if (!email || typeof email !== 'string') return true;
  const normalized = email.trim().toLowerCase();
  return (
    !normalized.includes('@') ||
    !normalized.includes('.') ||
    normalized.includes('@guest.') ||
    normalized.includes('@mobile.')
  );
};

const inputClass =
  'w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2.5 sm:py-2 text-sm sm:text-xs font-medium text-white placeholder-neutral-600 transition focus:border-neutral-400 focus:outline-none';

const labelClass = 'block text-[11px] font-semibold text-neutral-400 mb-1';

const STEPS = [
  { id: 1, shortLabel: 'Info', label: 'Basic Info' },
  { id: 2, shortLabel: 'Social', label: 'Channels' },
  { id: 3, shortLabel: 'Submit', label: 'Bio & Submit' },
];

export default function CreatorApplicationPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useSelector((state) => state.auth || {});

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [existingCustomerInfo, setExistingCustomerInfo] = useState('');
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtp, setEmailOtp] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [checkingProfile, setCheckingProfile] = useState(false);
  const [existingCreator, setExistingCreator] = useState(null);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const getInitialFormData = () => {
    try {
      const saved = sessionStorage.getItem(PENDING_APP_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.formData) return parsed.formData;
      }
    } catch (_) {}
    return {
      name: user?.name || '',
      email: isPlaceholderEmail(user?.email) ? '' : user.email,
      phone: user?.phone || '',
      ageConfirmed: true,
      primaryPlatform: 'Instagram',
      instagram: '',
      youtube: '',
      otherSocial: '',
      followerCount: '',
      contentNiche: 'Streetwear & Fashion',
      audienceLocation: 'India',
      portfolioUrl: '',
      bio: '',
      agreeTerms: true,
    };
  };

  const [formData, setFormData] = useState(getInitialFormData);

  // When authenticated (including right after returning from /creator/login),
  // check if the user already has a creator application or a pending saved submission.
  useEffect(() => {
    if (!isAuthenticated) return;

    let cancelled = false;
    const syncStatusAndPendingSubmit = async () => {
      try {
        setCheckingProfile(true);
        const profileRes = await api.get('/creators/profile');
        const profile = profileRes.data?.data;
        if (!cancelled && profile) {
          sessionStorage.removeItem(PENDING_APP_KEY);
          if (profile.status === 'approved') {
            navigate('/creator/dashboard', { replace: true });
            return;
          }
          setExistingCreator(profile);
          setSuccess(true);
          return;
        }
      } catch (_) {
        // No existing creator profile yet
      } finally {
        if (!cancelled) setCheckingProfile(false);
      }

      // If user filled the form before logging in, auto-submit it now
      try {
        const saved = sessionStorage.getItem(PENDING_APP_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed?.autoSubmit && parsed?.formData) {
            if (!cancelled) setLoading(true);
            const res = await api.post('/creators/apply', parsed.formData);
            sessionStorage.removeItem(PENDING_APP_KEY);
            if (!cancelled) {
              setExistingCreator(res.data?.data || null);
              setSuccess(true);
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err.response?.data?.message || err.message || 'Application failed to submit.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    syncStatusAndPendingSubmit();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, navigate]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setTimeout(() => setOtpCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [otpCooldown]);

  const handleNext = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');

    if (step === 1) {
      if (!formData.name.trim() || !formData.email.trim() || !formData.phone.trim()) {
        setErrorMsg('Please enter your full name, email, and phone number.');
        return;
      }
      if (isPlaceholderEmail(formData.email)) {
        setErrorMsg('Please enter a valid personal email address (e.g. name@gmail.com).');
        return;
      }

      if (!isAuthenticated) {
        if (!emailOtpSent) {
          try {
            setCheckingAvailability(true);
            const res = await api.post('/creators/check', {
              email: formData.email.trim(),
              phone: formData.phone.trim(),
            });
            const check = res.data?.data;
            if (check?.exists || check?.conflict) {
              setErrorMsg(check.message);
              return;
            }
            if (check?.existingCustomer) {
              setExistingCustomerInfo(
                'Customer account found. Verify your email code below to link your creator application.'
              );
            } else {
              setExistingCustomerInfo('');
            }

            await api.post('/auth/send-otp', {
              email: formData.email.trim().toLowerCase(),
            });
            setEmailOtpSent(true);
            setEmailOtp('');
            setOtpCooldown(30);
          } catch (err) {
            setErrorMsg(
              err.response?.data?.message || err.message || 'Failed to send verification code.'
            );
          } finally {
            setCheckingAvailability(false);
          }
          return;
        }

        // Verify Email OTP
        if (!emailOtp.trim() || emailOtp.trim().length < 4) {
          setErrorMsg('Please enter the 6-digit verification code sent to your email.');
          return;
        }

        try {
          setCheckingAvailability(true);
          const { data } = await api.post('/auth/verify-otp', {
            email: formData.email.trim().toLowerCase(),
            otp: emailOtp.trim(),
            name: formData.name.trim(),
          });
          const payload = data?.data;
          if (!payload?.user || !payload?.accessToken) {
            throw new Error('Email verification failed. Please try again.');
          }
          dispatch(
            setCredentials({
              user: payload.user,
              accessToken: payload.accessToken,
            })
          );
          if (payload.refreshToken) {
            localStorage.setItem('ay_refresh_token', payload.refreshToken);
          }
          setEmailOtpSent(false);
          setStep(2);
        } catch (err) {
          setErrorMsg(
            err.response?.data?.message || err.message || 'Invalid or expired verification code.'
          );
        } finally {
          setCheckingAvailability(false);
        }
        return;
      }

      setStep(2);
      return;
    }

    if (step === 2) {
      if (!formData.instagram.trim() && !formData.youtube.trim() && !formData.otherSocial.trim()) {
        setErrorMsg('Please provide at least one social media handle or link.');
        return;
      }
      setStep(3);
    }
  };

  const handleBack = () => {
    setErrorMsg('');
    setStep((prev) => Math.max(1, prev - 1));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (step < 3) {
      handleNext();
      return;
    }
    setErrorMsg('');

    if (!formData.name || !formData.email || !formData.phone) {
      setStep(1);
      setErrorMsg('Please enter your full name, email, and phone number.');
      return;
    }

    if (!formData.instagram && !formData.youtube && !formData.otherSocial) {
      setStep(2);
      setErrorMsg('Please provide at least one social media handle or link.');
      return;
    }

    if (!formData.agreeTerms) {
      setErrorMsg('Please agree to the Amayaar Creator Terms to continue.');
      return;
    }

    try {
      setLoading(true);
      const res = await api.post('/creators/apply', formData);
      sessionStorage.removeItem(PENDING_APP_KEY);
      setExistingCreator(res.data?.data || null);
      setSuccess(true);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message || 'Application failed to submit.');
    } finally {
      setLoading(false);
    }
  };

  if (checkingProfile || (loading && success === false && isAuthenticated && sessionStorage.getItem(PENDING_APP_KEY))) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-[#0a0a0a] text-white">
        <div className="text-center space-y-2">
          <div className="h-7 w-7 mx-auto rounded-full border-2 border-neutral-700 border-t-white animate-spin" />
          <p className="text-xs text-neutral-400">Checking your creator application...</p>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-[#0a0a0a] text-white">
        <div className="max-w-sm w-full rounded-xl bg-neutral-900/70 p-6 text-center">
          <div className="h-11 w-11 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center mx-auto mb-4 border border-amber-500/30">
            <Clock className="h-5 w-5" />
          </div>
          <span className="inline-block rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-400 mb-2">
            Status: Pending Review
          </span>
          <h2 className="text-base font-bold tracking-tight text-white">
            {existingCreator?.name ? `Thanks, ${existingCreator.name}` : 'Application Received'}
          </h2>
          <p className="text-xs text-neutral-400 mt-1.5 leading-relaxed">
            Your creator application is pending review. Our team will approve your profile within 24–48 hours.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Link
              to="/creator/dashboard"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-white text-black px-4 py-2.5 text-xs font-bold hover:bg-neutral-200 transition"
            >
              Go to Creator Studio
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/"
              className="w-full inline-flex items-center justify-center rounded-lg border border-neutral-800 bg-neutral-950 px-4 py-2.5 text-xs font-medium text-neutral-400 hover:text-white transition"
            >
              Back to Store
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white flex items-start lg:items-center justify-center p-0 sm:py-8 sm:px-6">
      <div className="w-full max-w-5xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 sm:rounded-2xl bg-neutral-900/40 overflow-hidden sm:shadow-2xl">
          {/* Left Side Editorial Image Panel */}
          <div className="relative lg:col-span-5 h-36 sm:h-48 lg:h-auto lg:min-h-[420px] bg-neutral-950 overflow-hidden">
            <img
              src="/fashion-model.jpg"
              alt="AMA YAAR Creator Collective"
              className="absolute inset-0 h-full w-full object-cover object-top lg:object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/25" />

            <div className="relative z-10 flex h-full flex-col justify-between p-4 sm:p-6">
              <div className="flex items-center justify-between">
                <Link to="/" className="inline-flex items-center gap-2">
                  <img
                    src="/logo-white.png"
                    alt="AMA YAAR"
                    className="h-6 sm:h-7 w-auto object-contain"
                  />
                </Link>
              </div>

              <div className="lg:hidden">
                <p className="text-xs font-semibold text-white leading-tight">
                  Style the drop. Earn 10%+ on every order.
                </p>
              </div>

              <div className="hidden lg:block space-y-2.5">
                <h2 className="text-lg font-bold leading-snug tracking-tight text-white">
                  Style the drop.
                  <br />
                  Earn on every order.
                </h2>
                <p className="text-xs text-neutral-300 leading-relaxed max-w-xs">
                  Get your personal referral link, custom audience discount code, and real-time payout tracking.
                </p>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/15 text-[11px]">
                  <div>
                    <p className="font-bold text-white">10%+</p>
                    <p className="text-neutral-400">Commission</p>
                  </div>
                  <div>
                    <p className="font-bold text-white">Custom</p>
                    <p className="text-neutral-400">Promo Code</p>
                  </div>
                  <div>
                    <p className="font-bold text-white">24–48h</p>
                    <p className="text-neutral-400">Approval</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Side Multi-Step Form */}
          <div className="lg:col-span-7 p-4 sm:p-6 flex flex-col justify-center">
            <div>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-neutral-800/80">
                <Link
                  to="/pages/creators"
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-400 hover:text-white transition whitespace-nowrap"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Program</span>
                </Link>
                <Link to="/" className="hidden sm:inline-flex items-center">
                  <img
                    src="/logo-white.png"
                    alt="AMA YAAR"
                    className="h-5 w-auto object-contain opacity-90 hover:opacity-100 transition"
                  />
                </Link>
                <Link
                  to="/creator/login"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:text-amber-300 transition whitespace-nowrap"
                >
                  <span>Creator Sign In</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>

              <div className="mt-3.5">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                  Creator Application
                </h1>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Complete 3 quick steps to get your tracking links and promo code.
                </p>
              </div>

              {/* Compact Responsive Step Indicator */}
              <div className="mt-3.5 mb-4 grid grid-cols-3 gap-1.5 sm:gap-2">
                {STEPS.map((item) => {
                  const isActive = step === item.id;
                  const isCompleted = step > item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (isCompleted) {
                          setErrorMsg('');
                          setStep(item.id);
                        }
                      }}
                      className={`rounded-lg px-2 py-2 sm:px-3 border transition text-center sm:text-left ${
                        isActive
                          ? 'border-white/40 bg-neutral-950 text-white'
                          : isCompleted
                          ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-400 cursor-pointer hover:bg-emerald-500/10'
                          : 'border-neutral-800/80 bg-neutral-950/40 text-neutral-500 cursor-default'
                      }`}
                    >
                      <div className="flex items-center justify-center sm:justify-between gap-1 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">
                        <span>0{item.id}</span>
                        {isCompleted && <Check className="h-3 w-3 shrink-0" />}
                      </div>
                      <p className="text-[11px] sm:text-xs font-semibold mt-0.5 whitespace-nowrap">
                        <span className="sm:hidden">{item.shortLabel}</span>
                        <span className="hidden sm:inline">{item.label}</span>
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs font-medium text-rose-400 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {existingCustomerInfo && !errorMsg && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-300">
                  {existingCustomerInfo}
                </div>
              )}

              {/* Step 1: Basic Information */}
              {step === 1 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Full Name *</label>
                    <input
                      type="text"
                      name="name"
                      required
                      value={formData.name}
                      onChange={handleChange}
                      placeholder="Aman Verma"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Email Address *</label>
                    <input
                      type="email"
                      name="email"
                      required
                      value={formData.email}
                      onChange={handleChange}
                      placeholder="creator@example.com"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Phone / WhatsApp *</label>
                    <input
                      type="tel"
                      name="phone"
                      required
                      value={formData.phone}
                      onChange={handleChange}
                      placeholder="+91 9876543210"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Audience Location</label>
                    <input
                      type="text"
                      name="audienceLocation"
                      value={formData.audienceLocation}
                      onChange={handleChange}
                      placeholder="India, Delhi, Mumbai"
                      className={inputClass}
                    />
                  </div>

                  {!isAuthenticated && emailOtpSent && (
                    <div className="sm:col-span-2 rounded-lg border border-neutral-800 bg-neutral-950 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-neutral-300">
                          Enter the 6-digit code sent to <strong className="text-white">{formData.email}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEmailOtpSent(false);
                            setEmailOtp('');
                            setErrorMsg('');
                          }}
                          className="text-amber-400 hover:underline font-semibold cursor-pointer"
                        >
                          Change Email
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-500" />
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={emailOtp}
                            onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, ''))}
                            placeholder="6-digit email code"
                            className={`${inputClass} pl-8 font-mono tracking-widest`}
                          />
                        </div>
                        <button
                          type="button"
                          disabled={otpCooldown > 0 || checkingAvailability}
                          onClick={async () => {
                            if (otpCooldown > 0) return;
                            setErrorMsg('');
                            try {
                              setCheckingAvailability(true);
                              await api.post('/auth/send-otp', {
                                email: formData.email.trim().toLowerCase(),
                              });
                              setOtpCooldown(30);
                            } catch (err) {
                              setErrorMsg(err.response?.data?.message || 'Failed to resend code.');
                            } finally {
                              setCheckingAvailability(false);
                            }
                          }}
                          className="rounded-lg border border-neutral-800 px-3 py-2 text-[11px] font-semibold text-neutral-300 hover:text-white disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          {otpCooldown > 0 ? `Resend (${otpCooldown}s)` : 'Resend'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Step 2: Social Channels */}
              {step === 2 && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Primary Platform</label>
                      <select
                        name="primaryPlatform"
                        value={formData.primaryPlatform}
                        onChange={handleChange}
                        className={inputClass}
                      >
                        <option value="Instagram">Instagram</option>
                        <option value="YouTube">YouTube</option>
                        <option value="TikTok">TikTok / Reels</option>
                        <option value="Other">Other Community</option>
                      </select>
                    </div>

                    <div>
                      <label className={labelClass}>Followers / Subscribers</label>
                      <input
                        type="number"
                        name="followerCount"
                        value={formData.followerCount}
                        onChange={handleChange}
                        placeholder="15000"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Instagram Handle / URL</label>
                      <input
                        type="text"
                        name="instagram"
                        value={formData.instagram}
                        onChange={handleChange}
                        placeholder="@yourhandle"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>YouTube Channel URL</label>
                      <input
                        type="text"
                        name="youtube"
                        value={formData.youtube}
                        onChange={handleChange}
                        placeholder="https://youtube.com/@..."
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>Portfolio or Sample Reels (Optional)</label>
                    <input
                      type="text"
                      name="portfolioUrl"
                      value={formData.portfolioUrl}
                      onChange={handleChange}
                      placeholder="Linktree, Drive, or portfolio URL"
                      className={inputClass}
                    />
                  </div>
                </div>
              )}

              {/* Step 3: Bio & Submit */}
              {step === 3 && (
                <div className="space-y-3.5">
                  <div>
                    <label className={labelClass}>Short Bio / Styling Niche</label>
                    <textarea
                      name="bio"
                      rows={3}
                      value={formData.bio}
                      onChange={handleChange}
                      placeholder="Briefly describe your aesthetic, styling niche, and audience..."
                      className={`${inputClass} resize-none`}
                    />
                  </div>

                  <div className="space-y-2 pt-1">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        name="ageConfirmed"
                        checked={formData.ageConfirmed}
                        onChange={handleChange}
                        className="mt-0.5 rounded border-neutral-700 bg-black text-white accent-white"
                      />
                      <span className="text-[11px] text-neutral-400 leading-snug">
                        I confirm I am at least 18 years old and eligible for affiliate partnerships.
                      </span>
                    </label>

                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        name="agreeTerms"
                        required
                        checked={formData.agreeTerms}
                        onChange={handleChange}
                        className="mt-0.5 rounded border-neutral-700 bg-black text-white accent-white"
                      />
                      <span className="text-[11px] text-neutral-400 leading-snug">
                        I agree to the Amayaar Creator Terms, Affiliate Rules, and Privacy Policy.
                      </span>
                    </label>
                  </div>
                </div>
              )}

              {/* Step Navigation */}
              <div className="pt-2 flex items-center gap-2.5">
                {step > 1 && (
                  <button
                    type="button"
                    onClick={handleBack}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-800 bg-neutral-950 px-4 py-2.5 text-xs font-semibold text-neutral-300 hover:text-white hover:border-neutral-700 transition cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </button>
                )}

                {step < 3 ? (
                  <button
                    key="next-step-btn"
                    type="button"
                    disabled={checkingAvailability}
                    onClick={handleNext}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-white text-black py-2.5 px-4 text-xs font-bold tracking-wide hover:bg-neutral-200 transition active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                  >
                    <span>
                      {checkingAvailability
                        ? emailOtpSent
                          ? 'Verifying Code...'
                          : 'Sending Code...'
                        : step === 1 && !isAuthenticated
                        ? emailOtpSent
                          ? 'Verify Code & Continue'
                          : 'Verify Email & Continue'
                        : `Continue to ${STEPS[step].label}`}
                    </span>
                    {!checkingAvailability && <ArrowRight className="h-3.5 w-3.5" />}
                  </button>
                ) : (
                  <button
                    key="submit-app-btn"
                    type="submit"
                    disabled={loading}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-white text-black py-2.5 px-4 text-xs font-bold tracking-wide hover:bg-neutral-200 transition active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                  >
                    <span>{loading ? 'Submitting Application...' : 'Submit Application'}</span>
                    {!loading && <ArrowRight className="h-3.5 w-3.5" />}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
