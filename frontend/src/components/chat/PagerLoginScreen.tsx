"use client";

import React, { useState } from "react";
import { Alert, Box, Button, TextField, Typography } from "@mui/material";
import { chatFetch } from "@/features/chat/api";

export interface PagerAuthUser {
  id: string;
  type: "registered" | "guest";
  phone?: string;
  name: string;
  avatar?: string;
  about: string;
  guestCode?: string;
  guestRecoveryCode?: string;
}

interface PagerLoginScreenProps {
  onAuthenticated: (token: string, user: PagerAuthUser) => void;
  subtitle?: string;
}

export function PagerLoadingScreen({ label = "Loading Pager..." }: { label?: string }) {
  return (
    <Box
      sx={{
        width: "100%",
        minHeight: "100vh",
        position: "relative",
        overflow: "hidden",
        bgcolor: "#0b141a",
        color: "#e9edef",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 2.5,
        "@keyframes pagerPulse": {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(0, 168, 132, 0.4)", transform: "scale(1)" },
          "50%": { boxShadow: "0 0 0 18px rgba(0, 168, 132, 0)", transform: "scale(1.05)" },
        },
        "@keyframes pagerBar": {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(260%)" },
        },
      }}
    >
      <Box
        sx={{
          position: "absolute",
          width: 340,
          height: 340,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(0,168,132,0.14) 0%, rgba(0,168,132,0) 70%)",
          pointerEvents: "none",
        }}
      />
      <Box
        sx={{
          width: 68,
          height: 68,
          borderRadius: "20px 20px 20px 6px",
          background: "linear-gradient(135deg, #00a884 0%, #06cf9c 100%)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          animation: "pagerPulse 2s ease-in-out infinite",
        }}
      >
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="4" stroke="#0b141a" strokeWidth="2.3" />
          <path d="M7 10h6M7 14h4" stroke="#0b141a" strokeWidth="2.3" strokeLinecap="round" />
          <circle cx="17" cy="12" r="2" fill="#0b141a" />
        </svg>
      </Box>
      <Typography variant="h5" fontWeight={800} sx={{ letterSpacing: -0.5 }}>
        Pager<span style={{ color: "#00a884" }}>.</span>
      </Typography>
      <Box sx={{ width: 220, height: 3, bgcolor: "#202c33", borderRadius: 2, overflow: "hidden" }}>
        <Box
          sx={{
            width: "40%",
            height: "100%",
            background: "linear-gradient(90deg, #00a884, #06cf9c)",
            borderRadius: 2,
            animation: "pagerBar 1.15s ease-in-out infinite",
          }}
        />
      </Box>
      <Typography variant="caption" color="#8696a0" sx={{ letterSpacing: 0.3 }}>
        {label}
      </Typography>
      <Typography variant="caption" sx={{ position: "absolute", bottom: 28, color: "#667781", fontSize: "0.72rem" }}>
        Encrypted chat on HTTPS
      </Typography>
    </Box>
  );
}

export function PagerLoginScreen({ onAuthenticated, subtitle }: PagerLoginScreenProps) {
  const phoneAuthEnabled = process.env.NEXT_PUBLIC_PHONE_AUTH_ENABLED === "true" ||
    (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_PHONE_AUTH_ENABLED !== "false");
  const [authTab, setAuthTab] = useState<"guest" | "phone" | "recover">("guest");
  const [guestName, setGuestName] = useState("");
  const [recoverCode, setRecoverCode] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleGuestLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const data = await chatFetch<{ token: string; user: PagerAuthUser }>("/auth/guest", {
        method: "POST",
        body: JSON.stringify({ name: guestName.trim() || "Guest" }),
      });
      localStorage.setItem("easytools_chat_token", data.token);
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Guest login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleRecoverGuest = async () => {
    if (!recoverCode.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const data = await chatFetch<{ token: string; user: PagerAuthUser }>("/auth/guest", {
        method: "POST",
        body: JSON.stringify({ recoveryCode: recoverCode.trim() }),
      });
      localStorage.setItem("easytools_chat_token", data.token);
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid or expired guest code");
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async () => {
    if (!phoneInput.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const res = await chatFetch<{ devOtp?: string }>("/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ phone: phoneInput.trim() }),
      });
      setOtpSent(true);
      if (res.devOtp) setDevOtpHint(`Dev OTP: ${res.devOtp}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpInput.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const data = await chatFetch<{ token: string; user: PagerAuthUser }>("/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({ phone: phoneInput.trim(), code: otpInput.trim(), name: guestName.trim() || undefined }),
      });
      localStorage.setItem("easytools_chat_token", data.token);
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP verification failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      sx={{
        width: "100%",
        minHeight: "100vh",
        position: "relative",
        overflow: "hidden",
        bgcolor: "#0b141a",
        color: "#e9edef",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        p: 2,
        "@keyframes pagerFloat": {
          "0%, 100%": { transform: "translateY(0px) scale(1)" },
          "50%": { transform: "translateY(-14px) scale(1.04)" },
        },
        "@keyframes pagerFadeUp": {
          from: { opacity: 0, transform: "translateY(16px)" },
          to: { opacity: 1, transform: "translateY(0)" },
        },
        "@keyframes pagerPulse": {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(0, 168, 132, 0.4)" },
          "50%": { boxShadow: "0 0 0 12px rgba(0, 168, 132, 0)" },
        },
      }}
    >
      {/* Animated background orbs */}
      <Box
        sx={{
          position: "absolute",
          top: "-12%",
          left: "-8%",
          width: 380,
          height: 380,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(0,168,132,0.18) 0%, rgba(0,168,132,0) 70%)",
          animation: "pagerFloat 8s ease-in-out infinite",
          pointerEvents: "none",
        }}
      />
      <Box
        sx={{
          position: "absolute",
          bottom: "-15%",
          right: "-8%",
          width: 420,
          height: 420,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(83,189,235,0.14) 0%, rgba(83,189,235,0) 70%)",
          animation: "pagerFloat 10s ease-in-out infinite reverse",
          pointerEvents: "none",
        }}
      />

      {/* Main Card */}
      <Box
        sx={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          maxWidth: 440,
          bgcolor: "rgba(17, 27, 33, 0.92)",
          backdropFilter: "blur(16px)",
          border: "1px solid #222e35",
          borderRadius: 4,
          p: { xs: 3, sm: 4 },
          boxShadow: "0 24px 60px rgba(0,0,0,0.55)",
          animation: "pagerFadeUp 0.45s cubic-bezier(0.16, 1, 0.3, 1)",
        }}
      >
        {/* Header / Brand */}
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.75, mb: 3 }}>
          <Box
            sx={{
              width: 48,
              height: 48,
              borderRadius: "14px 14px 14px 4px",
              background: "linear-gradient(135deg, #00a884 0%, #06cf9c 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              animation: "pagerPulse 2.8s infinite",
            }}
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="4" stroke="#0b141a" strokeWidth="2.3" />
              <path d="M7 10h6M7 14h4" stroke="#0b141a" strokeWidth="2.3" strokeLinecap="round" />
              <circle cx="17" cy="12" r="2" fill="#0b141a" />
            </svg>
          </Box>
          <Box>
            <Typography variant="h5" fontWeight={800} sx={{ letterSpacing: -0.5, lineHeight: 1.1 }}>
              Pager<span style={{ color: "#00a884" }}>.</span>
            </Typography>
            <Typography variant="caption" color="#8696a0">
              {subtitle || "Encrypted chat & Code Space"}
            </Typography>
          </Box>
        </Box>

        {/* Mode Tabs */}
        <Box sx={{ display: "flex", bgcolor: "#202c33", p: 0.5, borderRadius: 2.5, gap: 0.5, mb: 2.5 }}>
          {(
            [
              { id: "guest", label: "Quick Guest" },
              { id: "phone", label: "Phone + OTP" },
              { id: "recover", label: "Recover Code" },
            ] as const
          ).filter((t) => phoneAuthEnabled || t.id !== "phone").map((t) => (
            <Button
              key={t.id}
              fullWidth
              size="small"
              onClick={() => {
                setAuthTab(t.id);
                setError(null);
              }}
              sx={{
                borderRadius: 2,
                textTransform: "none",
                fontSize: "0.8rem",
                fontWeight: authTab === t.id ? 700 : 500,
                bgcolor: authTab === t.id ? "#00a884" : "transparent",
                color: authTab === t.id ? "#111b21" : "#8696a0",
                transition: "all 0.2s",
                "&:hover": { bgcolor: authTab === t.id ? "#06cf9c" : "rgba(255,255,255,0.04)" },
              }}
            >
              {t.label}
            </Button>
          ))}
        </Box>

        {error && (
          <Alert severity="error" sx={{ mb: 2, bgcolor: "#2a161b", color: "#f15c6d", border: "1px solid #f15c6d44" }}>
            {error}
          </Alert>
        )}
        {devOtpHint && (
          <Alert severity="info" sx={{ mb: 2, bgcolor: "#132924", color: "#00a884", border: "1px solid #00a88444" }}>
            {devOtpHint}
          </Alert>
        )}

        {authTab === "guest" && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <TextField
              label="Your Display Name"
              size="small"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleGuestLogin()}
              placeholder="e.g. Ayush"
              fullWidth
              sx={{
                "& .MuiOutlinedInput-root": { bgcolor: "#202c33", color: "#e9edef", "& fieldset": { borderColor: "#2a3942" } },
                "& .MuiInputLabel-root": { color: "#8696a0" },
              }}
            />
            <Button
              variant="contained"
              fullWidth
              disabled={loading}
              onClick={handleGuestLogin}
              sx={{
                bgcolor: "#00a884",
                color: "#111b21",
                fontWeight: 700,
                py: 1.1,
                borderRadius: 2.5,
                textTransform: "none",
                "&:hover": { bgcolor: "#06cf9c" },
              }}
            >
              {loading ? "Starting..." : "Continue as Guest"}
            </Button>
          </Box>
        )}

        {authTab === "phone" && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <TextField
              label="Phone Number"
              size="small"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !otpSent && handleSendOtp()}
              placeholder="+919876543210"
              fullWidth
              sx={{
                "& .MuiOutlinedInput-root": { bgcolor: "#202c33", color: "#e9edef", "& fieldset": { borderColor: "#2a3942" } },
                "& .MuiInputLabel-root": { color: "#8696a0" },
              }}
            />
            {otpSent && (
              <>
                <TextField
                  label="Display Name (optional)"
                  size="small"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  fullWidth
                  sx={{
                    "& .MuiOutlinedInput-root": { bgcolor: "#202c33", color: "#e9edef", "& fieldset": { borderColor: "#2a3942" } },
                    "& .MuiInputLabel-root": { color: "#8696a0" },
                  }}
                />
                <TextField
                  label="Enter OTP"
                  size="small"
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleVerifyOtp()}
                  fullWidth
                  sx={{
                    "& .MuiOutlinedInput-root": { bgcolor: "#202c33", color: "#e9edef", "& fieldset": { borderColor: "#2a3942" } },
                    "& .MuiInputLabel-root": { color: "#8696a0" },
                  }}
                />
              </>
            )}
            <Button
              variant="contained"
              fullWidth
              disabled={loading}
              onClick={otpSent ? handleVerifyOtp : handleSendOtp}
              sx={{
                bgcolor: "#00a884",
                color: "#111b21",
                fontWeight: 700,
                py: 1.1,
                borderRadius: 2.5,
                textTransform: "none",
                "&:hover": { bgcolor: "#06cf9c" },
              }}
            >
              {otpSent ? "Verify & Sign In" : "Send OTP"}
            </Button>
          </Box>
        )}

        {authTab === "recover" && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <TextField
              label="Guest Recovery Code"
              size="small"
              value={recoverCode}
              onChange={(e) => setRecoverCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleRecoverGuest()}
              placeholder="Enter your private recovery code"
              fullWidth
              sx={{
                "& .MuiOutlinedInput-root": { bgcolor: "#202c33", color: "#e9edef", "& fieldset": { borderColor: "#2a3942" } },
                "& .MuiInputLabel-root": { color: "#8696a0" },
              }}
            />
            <Button
              variant="contained"
              fullWidth
              disabled={loading}
              onClick={handleRecoverGuest}
              sx={{
                bgcolor: "#00a884",
                color: "#111b21",
                fontWeight: 700,
                py: 1.1,
                borderRadius: 2.5,
                textTransform: "none",
                "&:hover": { bgcolor: "#06cf9c" },
              }}
            >
              Recover Session
            </Button>
          </Box>
        )}
      </Box>
    </Box>
  );
}
