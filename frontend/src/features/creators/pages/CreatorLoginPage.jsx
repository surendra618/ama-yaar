import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Mail, ArrowRight, ShieldCheck, KeyRound } from 'lucide-react';
import { setCredentials } from '../../auth/authSlice';
import api from '../../../lib/axios';

export default function CreatorLoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { isAuthenticated } = useSelector((state) => state.auth || {});

  const [step, setStep] = useState('email'); // 'email' | 'otp'
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const routeAfterLogin = async () => {
    try {
      const res = await api.get('/creators/profile');
      if (res.data?.data) {
        navigate('/creator/dashboard', { replace: true });
      } else {
        navigate('/pages/creator-application', { replace: true });
      }
    } catch (err) {
      if (err.response?.status === 404) {
        navigate('/pages/creator-application', { replace: true });
      } else {
        navigate('/creator/dashboard', { replace: true });
      }
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      routeAfterLogin();
    }
  }, [isAuthenticated]);

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    try {
      setSubmitting(true);
      await api.post('/auth/send-otp', { email: cleanEmail });
      setStep('otp');
      setOtp('');
      setResendCooldown(30);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message || 'Failed to send verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || submitting) return;
    setErrorMsg('');
    try {
      setSubmitting(true);
      await api.post('/auth/send-otp', { email: email.trim().toLowerCase() });
      setOtp('');
      setResendCooldown(30);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message || 'Failed to resend code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanOtp = otp.trim();
    if (!cleanOtp || cleanOtp.length < 4) {
      setErrorMsg('Please enter the 6-digit verification code sent to your email.');
      return;
    }

    try {
      setSubmitting(true);
      const { data } = await api.post('/auth/verify-otp', {
        email: email.trim().toLowerCase(),
        otp: cleanOtp,
      });

      const payload = data?.data;
      if (!payload?.user || !payload?.accessToken) {
        throw new Error('Verification failed. Please try again.');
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

      await routeAfterLogin();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message || 'Invalid or expired verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col justify-between py-12 px-4 sm:px-6 lg:px-8 selection:bg-white selection:text-black">
      <div className="max-w-md w-full mx-auto space-y-6 my-auto">
        <div className="text-center space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Creator Sign In
          </h1>
          <p className="text-xs text-neutral-400 max-w-sm mx-auto leading-relaxed">
            Sign in with your creator email using a one-time verification code.
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-800/90 bg-[#111] p-6 sm:p-7 space-y-5">
          {errorMsg && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          {step === 'email' ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                  Creator Email Address *
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 h-4 w-4 text-neutral-500" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="creator@amayaar.in"
                    className="w-full rounded-lg border border-neutral-800 bg-neutral-950 pl-10 pr-4 py-2.5 text-sm sm:text-xs font-medium text-white focus:outline-none focus:border-neutral-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-white text-black py-2.5 px-4 text-xs font-bold hover:bg-neutral-200 transition disabled:opacity-50 cursor-pointer"
              >
                <span>{submitting ? 'Sending Code...' : 'Send Verification Code'}</span>
                {!submitting && <ArrowRight className="h-3.5 w-3.5" />}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-neutral-400 truncate mr-2">
                  Code sent to <strong className="text-white">{email}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setErrorMsg('');
                  }}
                  className="text-[11px] font-semibold text-amber-400 hover:underline shrink-0 cursor-pointer"
                >
                  Change
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                  6-Digit Email Code *
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3.5 top-3 h-4 w-4 text-neutral-500" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter 6-digit code"
                    className="w-full rounded-lg border border-neutral-800 bg-neutral-950 pl-10 pr-4 py-2.5 text-sm sm:text-xs font-mono tracking-widest text-white focus:outline-none focus:border-neutral-400"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendCooldown > 0 || submitting}
                  className="text-neutral-400 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-white text-black py-2.5 px-4 text-xs font-bold hover:bg-neutral-200 transition disabled:opacity-50 cursor-pointer"
              >
                <span>{submitting ? 'Verifying...' : 'Verify & Sign In'}</span>
                {!submitting && <ArrowRight className="h-3.5 w-3.5" />}
              </button>
            </form>
          )}

          <div className="pt-4 border-t border-neutral-800/80 space-y-2.5 text-center">
            <p className="text-xs text-neutral-400">
              Not yet a creator partner?{' '}
              <Link
                to="/pages/creator-application"
                className="text-white font-semibold hover:underline inline-flex items-center gap-1"
              >
                Apply to Creator Program <ArrowRight className="h-3 w-3" />
              </Link>
            </p>

            <div className="flex items-center justify-center gap-4 text-[11px] text-neutral-500 pt-1">
              <Link to="/login" className="hover:text-neutral-300">
                Customer Store Sign In &rarr;
              </Link>
              <span>&bull;</span>
              <Link to="/pages/creators" className="hover:text-neutral-300">
                Program Details
              </Link>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2 text-[11px] text-neutral-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          <span>Passwordless Email OTP · AMA-YAAR Creator Studio</span>
        </div>
      </div>
    </div>
  );
}
