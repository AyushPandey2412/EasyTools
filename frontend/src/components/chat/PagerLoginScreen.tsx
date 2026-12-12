"use client";

import React, { useState } from "react";
import { PagerLogo } from "./PagerLogo";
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
        bgcolor: "var(--pager-bg)",
        color: "var(--pager-text)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 2.5,
        "@keyframes pagerBar": {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(260%)" },
        },
      }}
    >
      <PagerLogo variant="mark" height={56} priority />
      <Box sx={{ width: 220, height: 3, bgcolor: "var(--pager-surface)", borderRadius: 2, overflow: "hidden" }}>
        <Box
          sx={{
            width: "40%",
            height: "100%",
            bgcolor: "var(--pager-accent)",
            borderRadius: 2,
            animation: "pagerBar 1.15s ease-in-out infinite",
          }}
        />
      </Box>
      <Typography variant="caption" color="var(--pager-muted)" sx={{ letterSpacing: 0.3 }}>
        {label}
      </Typography>
      <Typography variant="caption" sx={{ position: "absolute", bottom: 28, color: "var(--pager-muted)", fontSize: "0.75rem" }}>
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
        bgcolor: "var(--pager-bg)",
        color: "var(--pager-text)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        p: 2,
        "@keyframes pagerFadeUp": {
          from: { opacity: 0, transform: "translateY(16px)" },
          to: { opacity: 1, transform: "translateY(0)" },
        },
      }}
    >
      {/* Main Card */}
      <Box
        sx={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          maxWidth: 440,
          bgcolor: "var(--pager-surface)",
          border: "1px solid var(--pager-border)",
          borderRadius: 4,
          p: { xs: 3, sm: 4 },
          boxShadow: "0 16px 40px rgba(0,0,0,0.25)",
          animation: "pagerFadeUp 0.45s ease-out",
        }}
      >
        {/* Header / Brand */}
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 0.5, mb: 3 }}>
          <PagerLogo variant="horizontal" height={64} priority />
          <Typography variant="caption" color="var(--pager-muted)">
            {subtitle || "Guest chat & Code Space"}
          </Typography>
        </Box>

        {/* Mode Tabs */}
        <Box sx={{ display: "flex", bgcolor: "var(--pager-surface)", p: 0.5, borderRadius: 2.5, gap: 0.5, mb: 2.5 }}>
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
                bgcolor: authTab === t.id ? "var(--pager-accent)" : "transparent",
                color: authTab === t.id ? "var(--pager-surface-raised)" : "var(--pager-muted)",
                transition: "all 0.2s",
                "&:hover": { bgcolor: authTab === t.id ? "#78e3c5" : "rgba(255,255,255,0.04)" },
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
          <Alert severity="info" sx={{ mb: 2, bgcolor: "#132924", color: "var(--pager-accent)", border: "1px solid #55d3b044" }}>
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
                "& .MuiOutlinedInput-root": { bgcolor: "var(--pager-surface)", color: "var(--pager-text)", "& fieldset": { borderColor: "var(--pager-border)" } },
                "& .MuiInputLabel-root": { color: "var(--pager-muted)" },
              }}
            />
            <Button
              variant="contained"
              fullWidth
              disabled={loading}
              onClick={handleGuestLogin}
              sx={{
                bgcolor: "var(--pager-accent)",
                color: "var(--pager-surface-raised)",
                fontWeight: 700,
                py: 1.1,
                borderRadius: 2.5,
                textTransform: "none",
                "&:hover": { bgcolor: "#78e3c5" },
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
                "& .MuiOutlinedInput-root": { bgcolor: "var(--pager-surface)", color: "var(--pager-text)", "& fieldset": { borderColor: "var(--pager-border)" } },
                "& .MuiInputLabel-root": { color: "var(--pager-muted)" },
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
                    "& .MuiOutlinedInput-root": { bgcolor: "var(--pager-surface)", color: "var(--pager-text)", "& fieldset": { borderColor: "var(--pager-border)" } },
                    "& .MuiInputLabel-root": { color: "var(--pager-muted)" },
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
                    "& .MuiOutlinedInput-root": { bgcolor: "var(--pager-surface)", color: "var(--pager-text)", "& fieldset": { borderColor: "var(--pager-border)" } },
                    "& .MuiInputLabel-root": { color: "var(--pager-muted)" },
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
                bgcolor: "var(--pager-accent)",
                color: "var(--pager-surface-raised)",
                fontWeight: 700,
                py: 1.1,
                borderRadius: 2.5,
                textTransform: "none",
                "&:hover": { bgcolor: "#78e3c5" },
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
                "& .MuiOutlinedInput-root": { bgcolor: "var(--pager-surface)", color: "var(--pager-text)", "& fieldset": { borderColor: "var(--pager-border)" } },
                "& .MuiInputLabel-root": { color: "var(--pager-muted)" },
              }}
            />
            <Button
              variant="contained"
              fullWidth
              disabled={loading}
              onClick={handleRecoverGuest}
              sx={{
                bgcolor: "var(--pager-accent)",
                color: "var(--pager-surface-raised)",
                fontWeight: 700,
                py: 1.1,
                borderRadius: 2.5,
                textTransform: "none",
                "&:hover": { bgcolor: "#78e3c5" },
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
