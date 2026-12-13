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
}

export function PagerLoadingScreen({ label = "Loading Pager..." }: { label?: string }) {
  return (
    <Box
      sx={{
        width: "100%",
        height: { xs: "var(--pager-visible-height, 100dvh)", sm: "100vh" },
        position: { xs: "fixed", sm: "relative" },
        inset: { xs: 0, sm: "auto" },
        top: { xs: "var(--pager-visible-top, 0px)", sm: "auto" },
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

export function PagerLoginScreen({ onAuthenticated }: PagerLoginScreenProps) {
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
        height: { xs: "var(--pager-visible-height, 100dvh)", sm: "100vh" },
        position: { xs: "fixed", sm: "relative" },
        inset: { xs: 0, sm: "auto" },
        top: { xs: "var(--pager-visible-top, 0px)", sm: "auto" },
        overflowX: "hidden",
        overflowY: "auto",
        bgcolor: "#0d1719",
        color: "var(--pager-text)",
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-start",
        p: { xs: 3, sm: 5 },
      }}
    >
      <Box
        sx={{
          width: "100%",
          maxWidth: 1040,
          minWidth: 0,
          my: "auto",
          flexShrink: 0,
          mx: "auto",
          display: "grid",
          gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 420px) minmax(0, 1fr)" },
          gap: { md: 10 },
          alignItems: "center",
        }}
      >
        <Box sx={{ width: "100%", maxWidth: 420, minWidth: 0 }}>
          <PagerLogo variant="horizontal" height={58} priority />
          <Typography sx={{ color: "var(--pager-accent)", fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", mt: 5, mb: 1.5 }}>
            {authTab === "guest" ? "WELCOME TO PAGER" : authTab === "recover" ? "WELCOME BACK" : "SIGN IN"}
          </Typography>
          <Typography component="h1" sx={{ fontFamily: "var(--font-archivo), sans-serif", fontSize: { xs: "clamp(2.4rem, 10vw, 3.5rem)", md: "3.5rem" }, fontWeight: 700, letterSpacing: "-0.055em", lineHeight: 1.04, mb: 2 }}>
            {authTab === "guest" ? "Start a conversation." : authTab === "recover" ? "Pick up where you left off." : "Sign in to Pager."}
          </Typography>
          <Typography sx={{ color: "var(--pager-muted)", fontSize: { xs: 16, md: 17 }, lineHeight: 1.55, mb: 4 }}>
            {authTab === "guest" ? "Choose a name. You can invite others after you enter." : authTab === "recover" ? "Enter your recovery code to return to your guest account." : "Use your phone number to return to your chats."}
          </Typography>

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
              label="Your name"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleGuestLogin()}
              placeholder="What should people call you?"
              fullWidth
              sx={{
                "& .MuiOutlinedInput-root": { bgcolor: "var(--pager-surface)", color: "var(--pager-text)", borderRadius: 2, "& fieldset": { borderColor: "var(--pager-border)" } },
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
                py: 1.5,
                borderRadius: 2,
                textTransform: "none",
                fontSize: 16,
                "&:hover": { bgcolor: "#78e3c5" },
              }}
            >
              {loading ? "Starting..." : "Start chatting"}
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
          <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 2, mt: 3 }}>
            {authTab !== "guest" && (
              <Button onClick={() => { setAuthTab("guest"); setError(null); }} sx={{ color: "var(--pager-accent)", textTransform: "none", px: 0, fontWeight: 700 }}>Continue as guest</Button>
            )}
            {authTab !== "recover" && (
              <Button onClick={() => { setAuthTab("recover"); setError(null); }} sx={{ color: "var(--pager-accent)", textTransform: "none", px: 0, fontWeight: 700 }}>Recover account</Button>
            )}
            {phoneAuthEnabled && authTab !== "phone" && (
              <Button onClick={() => { setAuthTab("phone"); setError(null); }} sx={{ color: "var(--pager-accent)", textTransform: "none", px: 0, fontWeight: 700 }}>Phone sign-in</Button>
            )}
          </Box>
          {!phoneAuthEnabled && <Typography sx={{ color: "var(--pager-muted)", fontSize: 12, mt: 1 }}>Phone sign-in is coming soon.</Typography>}
        </Box>

        <Box aria-label="How Pager works" sx={{ display: { xs: "none", md: "block" }, borderLeft: "1px solid var(--pager-border)", pl: 6, py: 1, maxWidth: 480 }}>
          <Typography sx={{ color: "var(--pager-accent)", fontSize: 12, fontWeight: 700, letterSpacing: "0.13em", mb: 1.5 }}>HOW PAGER WORKS</Typography>
          <Typography component="h2" sx={{ fontFamily: "var(--font-archivo), sans-serif", fontSize: 32, fontWeight: 700, letterSpacing: "-0.04em", lineHeight: 1.15, mb: 4 }}>
            A conversation can become shared work.
          </Typography>
          {[
            { number: "01", title: "Enter as a guest", detail: "Choose a name and start without setting up an account." },
            { number: "02", title: "Bring people into a room", detail: "Share a room code to chat and exchange files." },
            { number: "03", title: "Work on shared files", detail: "After chatting, use Code Space for drafts and code when you need more room." },
          ].map((step) => (
            <Box key={step.number} sx={{ display: "grid", gridTemplateColumns: "36px minmax(0, 1fr)", gap: 2, py: 2.25, borderTop: "1px solid var(--pager-border)" }}>
              <Typography sx={{ color: "var(--pager-accent)", fontFamily: "var(--font-code), monospace", fontSize: 13, fontWeight: 700 }}>{step.number}</Typography>
              <Box>
                <Typography sx={{ fontWeight: 700, mb: 0.5 }}>{step.title}</Typography>
                <Typography sx={{ color: "var(--pager-muted)", fontSize: 14, lineHeight: 1.5 }}>{step.detail}</Typography>
              </Box>
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  );
}
