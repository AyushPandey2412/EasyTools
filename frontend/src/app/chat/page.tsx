"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  Alert,
  Avatar,
  Badge,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  List,
  ListItemButton,
  Menu,
  MenuItem,
  Paper,
  Popover,
  Select,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import SendIcon from "@mui/icons-material/Send";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import MicIcon from "@mui/icons-material/Mic";
import StopIcon from "@mui/icons-material/Stop";
import EmojiEmotionsIcon from "@mui/icons-material/EmojiEmotions";
import SearchIcon from "@mui/icons-material/Search";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import PushPinIcon from "@mui/icons-material/PushPin";
import AddIcon from "@mui/icons-material/Add";
import GroupAddIcon from "@mui/icons-material/GroupAdd";
import DoneIcon from "@mui/icons-material/Done";
import DoneAllIcon from "@mui/icons-material/DoneAll";
import LockIcon from "@mui/icons-material/Lock";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import DownloadIcon from "@mui/icons-material/Download";
import CloseIcon from "@mui/icons-material/Close";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import LogoutIcon from "@mui/icons-material/Logout";
import CodeIcon from "@mui/icons-material/Code";
import Link from "next/link";
import { chatFetch, getMediaFullUrl } from "@/features/chat/api";
import { decryptText, deriveKeyFromCode, encryptText, generateRoomKeyString } from "@/features/chat/crypto";
import { CodeMessageCard } from "@/components/chat/CodeMessageCard";
import { detectLanguage, SUPPORTED_LANGUAGES } from "@/features/chat/codeUtils";

interface ChatUser {
  id: string;
  type: "registered" | "guest";
  phone?: string;
  name: string;
  avatar?: string;
  about: string;
  guestCode?: string;
  online: boolean;
  lastSeen: string;
  blockedUserIds: string[];
}

interface MediaAttachment {
  id: string;
  originalName: string;
  sanitizedName: string;
  mimeType: string;
  size: number;
  url: string;
  kind: "image" | "video" | "audio" | "voice" | "document";
}

interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  ciphertext?: string;
  iv?: string;
  decryptedText?: string;
  media?: MediaAttachment;
  code?: { filename: string; language: string; content: string };
  replyToId?: string;
  forwardedFrom?: string;
  edited?: boolean;
  editedAt?: string;
  deletedForEveryone?: boolean;
  deletedForUserIds: string[];
  reactions: { emoji: string; userId: string }[];
  deliveredTo: string[];
  readBy: string[];
  createdAt: string;
}

interface ChatRoom {
  id: string;
  type: "direct" | "group" | "guest_room";
  name: string;
  code?: string;
  codeExpiresAt?: string;
  adminIds: string[];
  memberIds: string[];
  pinnedBy: string[];
  disappearingTimer: "off" | "24h" | "7d";
  unreadCount?: number;
  lastMessage?: ChatMessage | null;
  members?: ChatUser[];
  updatedAt: string;
}

const EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏", "🔥", "🎉", "👏", "💯"];
const SOCKET_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");

function playNotificationSound() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    // Ignore autoplay restrictions before user interaction
  }
}

export default function WhatsAppChatPage() {
  // Auth & Session
  const [token, setToken] = useState<string | null>(null);
  const [me, setMe] = useState<ChatUser | null>(null);
  const [authTab, setAuthTab] = useState<"phone" | "guest">("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpBanner, setDevOtpBanner] = useState<string | null>(null);
  const [guestNameInput, setGuestNameInput] = useState("");
  const [guestRecoveryInput, setGuestRecoveryInput] = useState("");
  const [authError, setAuthError] = useState("");

  // Rooms & Messages
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [roomKeys, setRoomKeys] = useState<Record<string, string>>({});
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});

  // Composer & Actions
  const [textInput, setTextInput] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [forwardingMsg, setForwardingMsg] = useState<ChatMessage | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [emojiAnchor, setEmojiAnchor] = useState<HTMLElement | null>(null);
  const [reactTargetMsg, setReactTargetMsg] = useState<ChatMessage | null>(null);
  const [msgMenuAnchor, setMsgMenuAnchor] = useState<{ el: HTMLElement; msg: ChatMessage } | null>(null);

  // Search & Dialogs
  const [chatSearch, setChatSearch] = useState("");
  const [msgSearchOpen, setMsgSearchOpen] = useState(false);
  const [msgSearch, setMsgSearch] = useState("");
  const [phoneSearchResults, setPhoneSearchResults] = useState<ChatUser[]>([]);
  const [createRoomOpen, setCreateRoomOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomType, setNewRoomType] = useState<"group" | "guest_room">("guest_room");
  const [newRoomPassword, setNewRoomPassword] = useState("");
  const [joinRoomOpen, setJoinRoomOpen] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [joinPassword, setJoinPassword] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [viewerMedia, setViewerMedia] = useState<MediaAttachment | null>(null);
  const [roomInfoOpen, setRoomInfoOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<string>("granted");

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Code Message Modal (Part A)
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [codeFilename, setCodeFilename] = useState("snippet.ts");
  const [codeLanguage, setCodeLanguage] = useState("typescript");
  const [codeLangOverride, setCodeLangOverride] = useState(false);
  const [codeContent, setCodeContent] = useState("");
  const [pastePromptText, setPastePromptText] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeRoom = useMemo(() => rooms.find((r) => r.id === activeRoomId) || null, [rooms, activeRoomId]);

  // Load persisted session & room keys
  useEffect(() => {
    const savedToken = localStorage.getItem("easytools_chat_token");
    const savedKeys = localStorage.getItem("easytools_chat_keys");
    if (savedKeys) {
      try {
        setRoomKeys(JSON.parse(savedKeys));
      } catch {
        // ignore
      }
    }
    if (savedToken) {
      setToken(savedToken);
      chatFetch<ChatUser>("/me", {}, savedToken)
        .then((u) => setMe(u))
        .catch(() => {
          localStorage.removeItem("easytools_chat_token");
          setToken(null);
        });
    }

    // Check URL for ?code=...#key=...
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const hashKey = window.location.hash.startsWith("#key=") ? window.location.hash.slice(5) : null;
    if (code) {
      setJoinCode(code);
      setJoinRoomOpen(true);
      if (hashKey) {
        sessionStorage.setItem(`pending_key_${code.toUpperCase()}`, hashKey);
      }
    }
  }, []);

  const saveRoomKey = (roomId: string, key: string) => {
    setRoomKeys((prev) => {
      const next = { ...prev, [roomId]: key };
      localStorage.setItem("easytools_chat_keys", JSON.stringify(next));
      return next;
    });
  };

  const refreshRooms = async (authToken = token) => {
    if (!authToken) return;
    const data = await chatFetch<ChatRoom[]>("/rooms", {}, authToken);
    const keys = JSON.parse(localStorage.getItem("easytools_chat_keys") || "{}");
    const enriched = await Promise.all(
      data.map(async (r) => {
        if (r.lastMessage?.ciphertext && r.lastMessage.iv && keys[r.id]) {
          const decryptedText = await decryptText(r.lastMessage.ciphertext, r.lastMessage.iv, keys[r.id]);
          return { ...r, lastMessage: { ...r.lastMessage, decryptedText } };
        }
        return r;
      })
    );
    setRooms(enriched);
  };

  // Connect Socket.IO when authenticated
  useEffect(() => {
    if (!token || !me) return;
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotifPermission(Notification.permission);
      if (Notification.permission === "default") {
        Notification.requestPermission().then((p) => setNotifPermission(p)).catch(() => {});
      }
    }
    refreshRooms(token);

    const socket = io(SOCKET_URL, { auth: { token } });
    socketRef.current = socket;

    socket.on("message:new", async (msg: ChatMessage) => {
      if (msg.senderId !== me.id) {
        playNotificationSound();
        socket.emit("message:delivered", { roomId: msg.roomId, messageId: msg.id });
        if (msg.roomId === activeRoomId) {
          socket.emit("message:read", { roomId: msg.roomId, messageIds: [msg.id] });
        }
      }
      const key = JSON.parse(localStorage.getItem("easytools_chat_keys") || "{}")[msg.roomId];
      const decryptedText =
        msg.ciphertext && msg.iv && key ? await decryptText(msg.ciphertext, msg.iv, key) : msg.ciphertext ? "[Encrypted]" : "";

      if (
        msg.senderId !== me.id &&
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted" &&
        (document.hidden || msg.roomId !== activeRoomId)
      ) {
        const notif = new Notification(msg.senderName, {
          body: msg.code ? `Code: ${msg.code.filename}` : msg.media ? `[${msg.media.kind}]` : decryptedText || "New message",
          tag: msg.roomId,
        });
        notif.onclick = () => {
          window.focus();
          setActiveRoomId(msg.roomId);
          notif.close();
        };
      }

      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        if (msg.roomId !== activeRoomId) return prev;
        return [...prev, { ...msg, decryptedText }];
      });
      refreshRooms(token);
    });

    socket.on("message:updated", async (msg: ChatMessage) => {
      const key = JSON.parse(localStorage.getItem("easytools_chat_keys") || "{}")[msg.roomId];
      const decryptedText =
        msg.ciphertext && msg.iv && key ? await decryptText(msg.ciphertext, msg.iv, key) : msg.ciphertext ? "[Encrypted]" : "";

      if (
        msg.senderId !== me.id &&
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted" &&
        (document.hidden || msg.roomId !== activeRoomId)
      ) {
        const notif = new Notification(msg.senderName, {
          body: msg.code ? `Code: ${msg.code.filename}` : msg.media ? `[${msg.media.kind}]` : decryptedText || "New message",
          tag: msg.roomId,
        });
        notif.onclick = () => {
          window.focus();
          setActiveRoomId(msg.roomId);
          notif.close();
        };
      }
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...msg, decryptedText } : m)));
    });

    socket.on("message:status", ({ messageId, deliveredTo, readBy }) => {
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, deliveredTo, readBy } : m)));
    });

    socket.on("typing:update", ({ roomId, userId, name, typing }) => {
      if (userId === me.id) return;
      setTypingUsers((prev) => {
        const next = { ...prev };
        if (typing) next[roomId] = `${name} is typing...`;
        else delete next[roomId];
        return next;
      });
    });

    socket.on("presence:update", ({ userId, online, lastSeen }) => {
      setRooms((prev) =>
        prev.map((r) => ({
          ...r,
          members: r.members?.map((m) => (m.id === userId ? { ...m, online, lastSeen } : m)),
        }))
      );
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, me?.id, activeRoomId]);

  // Load messages when active room changes
  useEffect(() => {
    if (!activeRoomId || !token) return;
    setMessages([]);
    setTextInput("");
    setReplyTo(null);
    setEditingMsg(null);
    setPendingFile(null);
    setPendingPreviewUrl(null);
    socketRef.current?.emit("room:join", activeRoomId);
    chatFetch<ChatMessage[]>(`/rooms/${activeRoomId}/messages`, {}, token).then(async (rawMsgs) => {
      const key = roomKeys[activeRoomId];
      const decrypted = await Promise.all(
        rawMsgs.map(async (m) => ({
          ...m,
          decryptedText:
            m.ciphertext && m.iv && key ? await decryptText(m.ciphertext, m.iv, key) : m.ciphertext ? "[Encrypted]" : "",
        }))
      );
      setMessages(decrypted);

      const unreadIds = rawMsgs.filter((m) => m.senderId !== me?.id && !m.readBy.includes(me?.id || "")).map((m) => m.id);
      if (unreadIds.length > 0) {
        socketRef.current?.emit("message:read", { roomId: activeRoomId, messageIds: unreadIds });
        refreshRooms(token);
      }
    });
  }, [activeRoomId, token]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  // Auth Handlers
  const handleRequestOtp = async () => {
    setAuthError("");
    try {
      const res = await chatFetch<{ phone: string; provider: string; devOtp?: string }>("/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ phone: phoneInput }),
      });
      setOtpSent(true);
      if (res.devOtp) setDevOtpBanner(`DEV OTP for ${res.phone}: ${res.devOtp}`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Failed to send OTP");
    }
  };

  const handleVerifyOtp = async () => {
    setAuthError("");
    try {
      const res = await chatFetch<{ user: ChatUser; token: string }>("/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({ phone: phoneInput, code: otpInput, name: nameInput.trim() || undefined }),
      });
      localStorage.setItem("easytools_chat_token", res.token);
      setToken(res.token);
      setMe(res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Invalid OTP");
    }
  };

  const handleGuestStart = async () => {
    setAuthError("");
    try {
      const res = await chatFetch<{ user: ChatUser; token: string }>("/auth/guest", {
        method: "POST",
        body: JSON.stringify({
          name: guestNameInput,
          recoveryCode: guestRecoveryInput.trim() || undefined,
        }),
      });
      localStorage.setItem("easytools_chat_token", res.token);
      setToken(res.token);
      setMe(res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Failed to start guest session");
    }
  };

  // Room Handlers
  const handleCreateRoom = async () => {
    if (!newRoomName.trim()) return;
    const room = await chatFetch<ChatRoom>(
      "/rooms",
      {
        method: "POST",
        body: JSON.stringify({ name: newRoomName, type: newRoomType, password: newRoomPassword || undefined }),
      },
      token
    );
    const key = room.code ? await deriveKeyFromCode(room.code) : await generateRoomKeyString();
    saveRoomKey(room.id, key);
    setCreateRoomOpen(false);
    setNewRoomName("");
    setNewRoomPassword("");
    await refreshRooms();
    setActiveRoomId(room.id);
  };

  const handleJoinRoom = async () => {
    try {
      const room = await chatFetch<ChatRoom>(
        "/rooms/join",
        {
          method: "POST",
          body: JSON.stringify({ code: joinCode, password: joinPassword || undefined }),
        },
        token
      );
      const pendingKey = sessionStorage.getItem(`pending_key_${joinCode.trim().toUpperCase()}`);
      if (pendingKey) {
        saveRoomKey(room.id, pendingKey);
      } else if (room.code) {
        const key = await deriveKeyFromCode(room.code);
        saveRoomKey(room.id, key);
      } else if (!roomKeys[room.id]) {
        const key = await generateRoomKeyString();
        saveRoomKey(room.id, key);
      }
      setJoinRoomOpen(false);
      setJoinCode("");
      setJoinPassword("");
      await refreshRooms();
      setActiveRoomId(room.id);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Failed to join room");
    }
  };

  const handleSendMessage = async () => {
    if (!activeRoomId || (!textInput.trim() && !pendingFile)) return;

    let key = roomKeys[activeRoomId];
    if (!key) {
      key = await generateRoomKeyString();
      saveRoomKey(activeRoomId, key);
    }

    if (editingMsg) {
      const encrypted = await encryptText(textInput.trim(), key);
      socketRef.current?.emit("message:edit", {
        roomId: activeRoomId,
        messageId: editingMsg.id,
        ...encrypted,
      });
      setEditingMsg(null);
      setTextInput("");
      return;
    }

    let media: MediaAttachment | undefined;
    if (pendingFile) {
      const form = new FormData();
      form.append("file", pendingFile);
      media = await chatFetch<MediaAttachment>("/media/upload", { method: "POST", body: form }, token);
      setPendingFile(null);
      setPendingPreviewUrl(null);
    }

    let encrypted: { ciphertext?: string; iv?: string } = {};
    if (textInput.trim()) {
      encrypted = await encryptText(textInput.trim(), key);
    }

    socketRef.current?.emit("message:send", {
      roomId: activeRoomId,
      ...encrypted,
      media,
      replyToId: replyTo?.id,
    });
    setTextInput("");
    setReplyTo(null);
    socketRef.current?.emit("typing:stop", activeRoomId);
  };

  const toggleVoiceRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => audioChunksRef.current.push(e.data);
      recorder.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        const file = new File([blob], `voice_${Date.now()}.webm`, { type: "audio/webm" });
        const form = new FormData();
        form.append("file", file);
        const media = await chatFetch<MediaAttachment>("/media/upload?voice=true", { method: "POST", body: form }, token);
        if (activeRoomId) {
          socketRef.current?.emit("message:send", { roomId: activeRoomId, media });
        }
        stream.getTracks().forEach((t) => t.stop());
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);
    } catch {
      setToast("Microphone permission denied");
    }
  };

  const handleTyping = (val: string) => {
    setTextInput(val);
    if (!activeRoomId) return;
    socketRef.current?.emit("typing:start", activeRoomId);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socketRef.current?.emit("typing:stop", activeRoomId);
    }, 1500);
  };

  const copyShareLink = async () => {
    if (!activeRoom?.code) return;
    const code = activeRoom.code;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const ta = document.createElement("textarea");
        ta.value = code;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setToast(`Room code copied: ${code}`);
    } catch {
      setToast(`Room code: ${code}`);
    }
  };

  const filteredRooms = rooms.filter((r) => r.name.toLowerCase().includes(chatSearch.toLowerCase()));
  const visibleMessages = msgSearch.trim()
    ? messages.filter((m) => m.decryptedText?.toLowerCase().includes(msgSearch.toLowerCase()))
    : messages;

  // ==========================================================================
  // Render Auth Screen
  // ==========================================================================
  if (!token || !me) {
    return (
      <Box
        sx={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: "#0b141a",
          p: 2,
        }}
      >
        <Paper
          sx={{
            maxWidth: 420,
            width: "100%",
            p: 4,
            borderRadius: 4,
            bgcolor: "rgba(17, 27, 33, 0.92)",
            backdropFilter: "blur(12px)",
            color: "#e9edef",
            border: "1px solid rgba(255,255,255,0.08)",
            boxShadow: "0 20px 50px rgba(0,0,0,0.6)",
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 1 }}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: 2.5,
                bgcolor: "rgba(0, 168, 132, 0.15)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#00a884",
              }}
            >
              <LockIcon />
            </Box>
            <Box>
              <Typography variant="h5" fontWeight="bold" sx={{ lineHeight: 1.2 }}>
                EasyTools Chat
              </Typography>
              <Typography variant="caption" color="#8696a0">
                End-to-end encrypted messaging
              </Typography>
            </Box>
          </Box>
          <Box sx={{ mb: 3 }} />

          <Box sx={{ display: "flex", bgcolor: "#202c33", p: 0.5, borderRadius: 2, gap: 0.5, mb: 3 }}>
            <Button
              fullWidth
              onClick={() => setAuthTab("phone")}
              sx={{
                borderRadius: 1.5,
                textTransform: "none",
                bgcolor: authTab === "phone" ? "#00a884" : "transparent",
                color: authTab === "phone" ? "#111b21" : "#8696a0",
                fontWeight: authTab === "phone" ? 700 : 500,
                "&:hover": { bgcolor: authTab === "phone" ? "#00a884" : "#2a3942" },
              }}
            >
              Phone + OTP
            </Button>
            <Button
              fullWidth
              onClick={() => setAuthTab("guest")}
              sx={{
                borderRadius: 1.5,
                textTransform: "none",
                bgcolor: authTab === "guest" ? "#00a884" : "transparent",
                color: authTab === "guest" ? "#111b21" : "#8696a0",
                fontWeight: authTab === "guest" ? 700 : 500,
                "&:hover": { bgcolor: authTab === "guest" ? "#00a884" : "#2a3942" },
              }}
            >
              Guest Mode
            </Button>
          </Box>

          {devOtpBanner && (
            <Alert severity="info" sx={{ mb: 2 }}>
              {devOtpBanner}
            </Alert>
          )}
          {authError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {authError}
            </Alert>
          )}

          {authTab === "phone" ? (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <TextField
                label="Phone Number"
                placeholder="+15551234567"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                disabled={otpSent}
                fullWidth
                sx={{
                  bgcolor: "#202c33",
                  borderRadius: 2,
                  "& fieldset": { borderColor: "#2a3942" },
                  input: { color: "#e9edef" },
                  label: { color: "#8696a0" },
                }}
              />
              {otpSent && (
                <>
                  <TextField
                    label="Display Name (for new accounts)"
                    placeholder="Your name"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    fullWidth
                    sx={{
                      bgcolor: "#202c33",
                      borderRadius: 2,
                      "& fieldset": { borderColor: "#2a3942" },
                      input: { color: "#e9edef" },
                      label: { color: "#8696a0" },
                    }}
                  />
                  <TextField
                    label="6-Digit OTP"
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value)}
                    fullWidth
                    sx={{
                      bgcolor: "#202c33",
                      borderRadius: 2,
                      "& fieldset": { borderColor: "#2a3942" },
                      input: { color: "#e9edef" },
                      label: { color: "#8696a0" },
                    }}
                  />
                </>
              )}
              <Button
                variant="contained"
                onClick={otpSent ? handleVerifyOtp : handleRequestOtp}
                fullWidth
                sx={{ bgcolor: "#00a884", color: "#111b21", fontWeight: 700, borderRadius: 2, py: 1.2, "&:hover": { bgcolor: "#06cf9c" } }}
              >
                {otpSent ? "Verify & Sign In" : "Send OTP"}
              </Button>
            </Box>
          ) : (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <TextField
                label="Display Name (for new guest)"
                placeholder="Enter your name"
                value={guestNameInput}
                onChange={(e) => setGuestNameInput(e.target.value)}
                fullWidth
                sx={{
                  bgcolor: "#202c33",
                  borderRadius: 2,
                  "& fieldset": { borderColor: "#2a3942" },
                  input: { color: "#e9edef" },
                  label: { color: "#8696a0" },
                }}
              />
              <TextField
                label="4-Digit Recovery Code (optional, to restore)"
                placeholder="e.g. 4829"
                value={guestRecoveryInput}
                onChange={(e) => setGuestRecoveryInput(e.target.value)}
                fullWidth
                sx={{
                  bgcolor: "#202c33",
                  borderRadius: 2,
                  "& fieldset": { borderColor: "#2a3942" },
                  input: { color: "#e9edef" },
                  label: { color: "#8696a0" },
                }}
              />
              <Button
                variant="contained"
                onClick={handleGuestStart}
                fullWidth
                sx={{ bgcolor: "#00a884", color: "#111b21", fontWeight: 700, borderRadius: 2, py: 1.2, "&:hover": { bgcolor: "#06cf9c" } }}
              >
                {guestRecoveryInput.trim() ? "Restore Guest Session" : "Continue as Guest"}
              </Button>
            </Box>
          )}
        </Paper>
      </Box>
    );
  }

  // ==========================================================================
  // Render WhatsApp Web 2-Pane Layout
  // ==========================================================================
  return (
    <Box sx={{ height: "100vh", display: "flex", bgcolor: "#111b21", color: "#e9edef", overflow: "hidden" }}>
      {/* LEFT PANE: Chat List */}
      <Box
        sx={{
          width: { xs: activeRoomId ? 0 : "100%", md: 360 },
          display: { xs: activeRoomId ? "none" : "flex", md: "flex" },
          flexDirection: "column",
          borderRight: "1px solid #222e35",
          bgcolor: "#111b21",
          overflow: "hidden",
        }}
      >
        {/* User Header */}
        <Box sx={{ p: 1.5, display: "flex", alignItems: "center", justifyContent: "space-between", bgcolor: "#202c33" }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, cursor: "pointer" }} onClick={() => setProfileOpen(true)}>
            <Avatar src={me.avatar}>{me.name[0]?.toUpperCase()}</Avatar>
            <Box>
              <Typography variant="subtitle2" fontWeight="bold">
                {me.name}
              </Typography>
              <Typography variant="caption" color="#8696a0">
                {me.type === "guest" ? `Guest • Code: ${me.guestCode || "----"}` : me.phone}
              </Typography>
            </Box>
          </Box>
          <Box>
            <Tooltip title="Code Space">
              <IconButton component={Link} href="/chat/code" color="inherit">
                <CodeIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="New Group / Room">
              <IconButton color="inherit" onClick={() => setCreateRoomOpen(true)}>
                <AddIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="Join Room by Code">
              <IconButton color="inherit" onClick={() => setJoinRoomOpen(true)}>
                <GroupAddIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="Logout / Switch Account">
              <IconButton
                color="inherit"
                onClick={() => {
                  localStorage.removeItem("easytools_chat_token");
                  setToken(null);
                  setMe(null);
                  setActiveRoomId(null);
                  setRooms([]);
                  setMessages([]);
                }}
              >
                <LogoutIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>

        {/* Enable Notifications Banner */}
        {notifPermission === "default" && (
          <Box sx={{ px: 1.5, py: 0.75, bgcolor: "#182229", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <Typography variant="caption" color="#53bdeb">
              Turn on desktop notifications?
            </Typography>
            <Button
              size="small"
              onClick={() => {
                if ("Notification" in window) {
                  Notification.requestPermission().then((p) => setNotifPermission(p)).catch(() => {});
                }
              }}
              sx={{ color: "#00a884", textTransform: "none", fontWeight: 700, minWidth: 0 }}
            >
              Allow
            </Button>
          </Box>
        )}

        {/* Search Chats or Phone */}
        <Box sx={{ p: 1 }}>
          <TextField
            size="small"
            fullWidth
            placeholder="Search chats or phone number..."
            value={chatSearch}
            onChange={async (e) => {
              const v = e.target.value;
              setChatSearch(v);
              if (v.trim().length >= 3 && /^\+?\d+$/.test(v.trim())) {
                const users = await chatFetch<ChatUser[]>(`/users/search?phone=${encodeURIComponent(v.trim())}`, {}, token);
                setPhoneSearchResults(users);
              } else {
                setPhoneSearchResults([]);
              }
            }}
            sx={{ bgcolor: "#202c33", borderRadius: 2, input: { color: "#e9edef" } }}
          />
        </Box>

        {/* Phone Search Results */}
        {phoneSearchResults.length > 0 && (
          <List dense sx={{ bgcolor: "#182229" }}>
            {phoneSearchResults.map((u) => (
              <ListItemButton
                key={u.id}
                onClick={async () => {
                  const room = await chatFetch<ChatRoom>(
                    "/rooms/direct",
                    { method: "POST", body: JSON.stringify({ targetUserId: u.id }) },
                    token
                  );
                  setPhoneSearchResults([]);
                  setChatSearch("");
                  await refreshRooms();
                  setActiveRoomId(room.id);
                }}
              >
                <Avatar sx={{ mr: 1.5, width: 32, height: 32 }}>{u.name[0]}</Avatar>
                <Box>
                  <Typography variant="body2">{u.name}</Typography>
                  <Typography variant="caption" color="#8696a0">
                    Start chat with {u.phone}
                  </Typography>
                </Box>
              </ListItemButton>
            ))}
          </List>
        )}

        {/* Chat List */}
        <List sx={{ flex: 1, overflowY: "auto" }}>
          {filteredRooms.map((room) => {
            const isPinned = room.pinnedBy.includes(me.id);
            return (
              <ListItemButton
                key={room.id}
                selected={room.id === activeRoomId}
                onClick={() => setActiveRoomId(room.id)}
                sx={{ "&.Mui-selected": { bgcolor: "#2a3942" }, borderBottom: "1px solid #222e35" }}
              >
                <Avatar sx={{ mr: 1.5, bgcolor: "#00a884" }}>{room.name[0]?.toUpperCase()}</Avatar>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <Typography variant="subtitle2" noWrap>
                      {room.name}
                    </Typography>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                      {isPinned && <PushPinIcon sx={{ fontSize: 14, color: "#8696a0" }} />}
                      {!!room.unreadCount && room.id !== activeRoomId && (
                        <Badge badgeContent={room.unreadCount} color="success" sx={{ mr: 1 }} />
                      )}
                    </Box>
                  </Box>
                  <Typography variant="caption" color="#8696a0" noWrap sx={{ display: "block" }}>
                    {typingUsers[room.id] ||
                      (room.lastMessage
                        ? `${room.lastMessage.senderName}: ${
                            room.lastMessage.deletedForEveryone
                              ? "Message deleted"
                              : room.lastMessage.media
                              ? `[${room.lastMessage.media.kind}]`
                              : room.lastMessage.decryptedText || "Encrypted message"
                          }`
                        : "No messages yet")}
                  </Typography>
                </Box>
              </ListItemButton>
            );
          })}
        </List>
      </Box>

      {/* RIGHT PANE: Chat Window */}
      <Box
        sx={{
          flex: 1,
          display: { xs: activeRoomId ? "flex" : "none", md: "flex" },
          flexDirection: "column",
          bgcolor: "#0b141a",
        }}
      >
        {!activeRoom ? (
          <Box sx={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", p: 4 }}>
            <LockIcon sx={{ fontSize: 48, color: "#00a884", mb: 2 }} />
            <Typography variant="h5" fontWeight="bold" gutterBottom>
              EasyTools Chat
            </Typography>
            <Typography variant="body2" color="#8696a0" textAlign="center" maxWidth={420}>
              Select a chat, search a registered phone number, or create/join an E2E encrypted room.
            </Typography>
          </Box>
        ) : (
          <>
            {/* Chat Header */}
            <Box sx={{ p: 1.5, display: "flex", alignItems: "center", justifyContent: "space-between", bgcolor: "#202c33" }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                <IconButton sx={{ display: { md: "none" }, color: "inherit" }} onClick={() => setActiveRoomId(null)}>
                  <ArrowBackIcon />
                </IconButton>
                <Avatar sx={{ bgcolor: "#00a884" }}>{activeRoom.name[0]?.toUpperCase()}</Avatar>
                <Box sx={{ cursor: "pointer" }} onClick={() => setRoomInfoOpen(true)}>
                  <Typography variant="subtitle1" fontWeight="bold">
                    {activeRoom.name}
                  </Typography>
                  <Typography variant="caption" color="#8696a0">
                    {typingUsers[activeRoom.id] ||
                      `${activeRoom.members?.length || activeRoom.memberIds.length} participants • Timer: ${activeRoom.disappearingTimer}`}
                  </Typography>
                </Box>
              </Box>
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                {activeRoom.code && (
                  <Tooltip title="Copy E2E Share Link">
                    <IconButton color="inherit" onClick={copyShareLink}>
                      <ContentCopyIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
                <IconButton color="inherit" onClick={() => setMsgSearchOpen((p) => !p)}>
                  <SearchIcon />
                </IconButton>
                <IconButton
                  color="inherit"
                  onClick={async () => {
                    await chatFetch(`/rooms/${activeRoom.id}`, { method: "PUT", body: JSON.stringify({ togglePin: true }) }, token);
                    refreshRooms();
                  }}
                >
                  <PushPinIcon color={activeRoom.pinnedBy.includes(me.id) ? "success" : "inherit"} />
                </IconButton>
              </Box>
            </Box>

            {msgSearchOpen && (
              <Box sx={{ p: 1, bgcolor: "#182229" }}>
                <TextField
                  size="small"
                  fullWidth
                  placeholder="Search messages in this chat..."
                  value={msgSearch}
                  onChange={(e) => setMsgSearch(e.target.value)}
                  sx={{ bgcolor: "#202c33", input: { color: "#e9edef" } }}
                />
              </Box>
            )}

            {/* Messages Area */}
            <Box sx={{ flex: 1, overflowY: "auto", p: 2, display: "flex", flexDirection: "column", gap: 1 }}>
              {visibleMessages.map((msg) => {
                const isMine = msg.senderId === me.id;
                const replyMsg = msg.replyToId ? messages.find((m) => m.id === msg.replyToId) : null;
                return (
                  <Box
                    key={msg.id}
                    sx={{
                      alignSelf: isMine ? "flex-end" : "flex-start",
                      maxWidth: "75%",
                      bgcolor: isMine ? "#005c4b" : "#202c33",
                      p: 1.2,
                      borderRadius: 2,
                      position: "relative",
                      "&:hover .hover-react-bar": { display: "flex" },
                    }}
                  >
                    {/* Quick Hover Reaction Bar */}
                    {!msg.deletedForEveryone && (
                      <Box
                        className="hover-react-bar"
                        sx={{
                          display: "none",
                          position: "absolute",
                          top: -28,
                          [isMine ? "right" : "left"]: 0,
                          bgcolor: "#202c33",
                          border: "1px solid #2a3942",
                          borderRadius: 5,
                          px: 0.75,
                          py: 0.25,
                          gap: 0.25,
                          boxShadow: "0 4px 12px rgba(0,0,0,0.4)",
                          zIndex: 10,
                        }}
                      >
                        {["👍", "❤️", "😂", "😮", "😢", "🙏"].map((em) => (
                          <Box
                            key={em}
                            component="span"
                            onClick={() =>
                              socketRef.current?.emit("message:react", {
                                roomId: activeRoom.id,
                                messageId: msg.id,
                                emoji: em,
                              })
                            }
                            sx={{
                              cursor: "pointer",
                              fontSize: "0.95rem",
                              px: 0.35,
                              borderRadius: 1,
                              "&:hover": { bgcolor: "#2a3942", transform: "scale(1.2)" },
                            }}
                          >
                            {em}
                          </Box>
                        ))}
                      </Box>
                    )}
                    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1 }}>
                      <Typography variant="caption" color="#53bdeb" fontWeight="bold">
                        {msg.senderName}
                      </Typography>
                      <IconButton
                        size="small"
                        sx={{ color: "#8696a0", p: 0 }}
                        onClick={(e) => setMsgMenuAnchor({ el: e.currentTarget, msg })}
                      >
                        <MoreVertIcon fontSize="small" />
                      </IconButton>
                    </Box>

                    {replyMsg && (
                      <Box sx={{ bgcolor: "rgba(0,0,0,0.2)", p: 0.7, borderLeft: "3px solid #00a884", borderRadius: 1, mb: 0.5 }}>
                        <Typography variant="caption" color="#8696a0">
                          {replyMsg.senderName}: {replyMsg.decryptedText || "[Media]"}
                        </Typography>
                      </Box>
                    )}

                    {msg.deletedForEveryone ? (
                      <Typography variant="body2" fontStyle="italic" color="#8696a0">
                        This message was deleted
                      </Typography>
                    ) : (
                      <>
                        {msg.media && (
                          <Box sx={{ mb: 0.5 }}>
                            {msg.media.kind === "image" && (
                              <img
                                src={getMediaFullUrl(msg.media.url)}
                                alt={msg.media.originalName}
                                style={{ maxWidth: 260, borderRadius: 8, cursor: "pointer" }}
                                onClick={() => setViewerMedia(msg.media!)}
                              />
                            )}
                            {msg.media.kind === "video" && (
                              <video src={getMediaFullUrl(msg.media.url)} controls style={{ maxWidth: 260, borderRadius: 8 }} />
                            )}
                            {(msg.media.kind === "audio" || msg.media.kind === "voice") && (
                              <audio src={getMediaFullUrl(msg.media.url)} controls />
                            )}
                            {msg.media.kind === "document" && (
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<DownloadIcon />}
                                href={getMediaFullUrl(msg.media.url)}
                                target="_blank"
                                sx={{
                                  color: "#e9edef",
                                  borderColor: "rgba(255,255,255,0.25)",
                                  bgcolor: "rgba(0,0,0,0.2)",
                                  textTransform: "none",
                                  "&:hover": { borderColor: "#00a884", bgcolor: "rgba(0,0,0,0.35)" },
                                }}
                              >
                                {msg.media.originalName}
                              </Button>
                            )}
                          </Box>
                        )}
                        {msg.code && (
                          <CodeMessageCard
                            filename={msg.code.filename}
                            language={msg.code.language}
                            content={msg.code.content}
                          />
                        )}
                        {msg.decryptedText && <Typography variant="body2">{msg.decryptedText}</Typography>}
                      </>
                    )}

                    {/* Reactions */}
                    {msg.reactions.length > 0 && (
                      <Box sx={{ display: "flex", gap: 0.5, mt: 0.5, flexWrap: "wrap" }}>
                        {msg.reactions.map((r, i) => (
                          <Chip
                            key={i}
                            size="small"
                            label={r.emoji}
                            onClick={() => socketRef.current?.emit("message:react", { roomId: activeRoom.id, messageId: msg.id, emoji: r.emoji })}
                            sx={{ height: 20, bgcolor: "#111b21", color: "#fff" }}
                          />
                        ))}
                      </Box>
                    )}

                    {/* Timestamp & Ticks */}
                    <Box sx={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 0.5, mt: 0.3 }}>
                      {msg.edited && (
                        <Typography variant="caption" color="#8696a0">
                          edited
                        </Typography>
                      )}
                      <Typography variant="caption" color="#8696a0" sx={{ fontSize: "0.68rem" }}>
                        {new Date(msg.editedAt || msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </Typography>
                      {isMine &&
                        (msg.readBy.length > 1 ? (
                          <DoneAllIcon sx={{ fontSize: 15, color: "#53bdeb" }} />
                        ) : msg.deliveredTo.length > 1 ? (
                          <DoneAllIcon sx={{ fontSize: 15, color: "#8696a0" }} />
                        ) : (
                          <DoneIcon sx={{ fontSize: 15, color: "#8696a0" }} />
                        ))}
                    </Box>
                  </Box>
                );
              })}
              <div ref={messagesEndRef} />
            </Box>

            {/* Reply / Edit / File Preview Banner */}
            {(replyTo || editingMsg || pendingFile) && (
              <Box sx={{ px: 2, py: 1, bgcolor: "#182229", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1.5 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                  {pendingFile && pendingPreviewUrl && pendingFile.type.startsWith("image/") && (
                    <img
                      src={pendingPreviewUrl}
                      alt={pendingFile.name}
                      style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 6 }}
                    />
                  )}
                  <Typography variant="caption" color="#00a884">
                    {editingMsg
                      ? `Editing: ${editingMsg.decryptedText}`
                      : replyTo
                      ? `Replying to ${replyTo.senderName}: ${replyTo.decryptedText || "[Media]"}`
                      : `Ready to send: ${pendingFile?.name}`}
                  </Typography>
                </Box>
                <IconButton
                  size="small"
                  color="inherit"
                  onClick={() => {
                    setReplyTo(null);
                    setEditingMsg(null);
                    setPendingFile(null);
                    setPendingPreviewUrl(null);
                  }}
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Box>
            )}

            {/* Paste > 10 lines -> "Send as code?" banner */}
            {pastePromptText && (
              <Box sx={{ px: 2, py: 0.75, bgcolor: "#182229", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <Typography variant="caption" color="#53bdeb">
                  You pasted {pastePromptText.split(/\r?\n/).length} lines. Send as a formatted code message?
                </Typography>
                <Box sx={{ display: "flex", gap: 1 }}>
                  <Button
                    size="small"
                    variant="contained"
                    onClick={() => {
                      const detected = detectLanguage("snippet.txt", pastePromptText, "code");
                      setCodeFilename("snippet.txt");
                      setCodeLanguage(detected);
                      setCodeLangOverride(false);
                      setCodeContent(pastePromptText);
                      setTextInput("");
                      setPastePromptText(null);
                      setCodeModalOpen(true);
                    }}
                  >
                    Send as code?
                  </Button>
                  <Button size="small" color="inherit" onClick={() => setPastePromptText(null)}>
                    Dismiss
                  </Button>
                </Box>
              </Box>
            )}

            {/* Composer */}
            <Box sx={{ p: 1.5, display: "flex", alignItems: "center", gap: 1, bgcolor: "#202c33" }}>
              <IconButton color="inherit" onClick={(e) => { setReactTargetMsg(null); setEmojiAnchor(e.currentTarget); }}>
                <EmojiEmotionsIcon />
              </IconButton>
              <IconButton component="label" color="inherit">
                <AttachFileIcon />
                <input
                  type="file"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 25 * 1024 * 1024) {
                      setToast("File exceeds 25 MB limit");
                      return;
                    }
                    setPendingFile(file);
                    setPendingPreviewUrl(URL.createObjectURL(file));
                  }}
                />
              </IconButton>
              <Tooltip title="Send Code Message">
                <IconButton
                  color="inherit"
                  onClick={() => {
                    setCodeFilename("snippet.ts");
                    setCodeLanguage("typescript");
                    setCodeLangOverride(false);
                    setCodeContent("");
                    setCodeModalOpen(true);
                  }}
                >
                  <CodeIcon />
                </IconButton>
              </Tooltip>
              <TextField
                size="small"
                fullWidth
                placeholder="Type an E2E encrypted message..."
                value={textInput}
                onChange={(e) => handleTyping(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData("text/plain");
                  if (pasted && pasted.split(/\r?\n/).length > 10) {
                    setPastePromptText(pasted);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                sx={{ bgcolor: "#2a3942", borderRadius: 2, input: { color: "#e9edef" } }}
              />
              <IconButton color={recording ? "error" : "inherit"} onClick={toggleVoiceRecording}>
                {recording ? <StopIcon /> : <MicIcon />}
              </IconButton>
              <IconButton color="primary" onClick={handleSendMessage}>
                <SendIcon />
              </IconButton>
            </Box>
          </>
        )}
      </Box>

      {/* Emoji Picker Popover */}
      <Popover open={Boolean(emojiAnchor)} anchorEl={emojiAnchor} onClose={() => setEmojiAnchor(null)}>
        <Box sx={{ p: 1, display: "flex", gap: 0.5 }}>
          {EMOJIS.map((em) => (
            <Button
              key={em}
              sx={{ minWidth: 36, fontSize: "1.2rem" }}
              onClick={() => {
                if (reactTargetMsg && activeRoomId) {
                  socketRef.current?.emit("message:react", { roomId: activeRoomId, messageId: reactTargetMsg.id, emoji: em });
                } else {
                  setTextInput((p) => p + em);
                }
                setEmojiAnchor(null);
              }}
            >
              {em}
            </Button>
          ))}
        </Box>
      </Popover>

      {/* Message Context Menu */}
      <Menu open={Boolean(msgMenuAnchor)} anchorEl={msgMenuAnchor?.el} onClose={() => setMsgMenuAnchor(null)}>
        <MenuItem
          onClick={() => {
            if (msgMenuAnchor) {
              setReactTargetMsg(msgMenuAnchor.msg);
              setEmojiAnchor(msgMenuAnchor.el);
            }
            setMsgMenuAnchor(null);
          }}
        >
          React
        </MenuItem>
        <MenuItem
          onClick={() => {
            if (msgMenuAnchor) setReplyTo(msgMenuAnchor.msg);
            setMsgMenuAnchor(null);
          }}
        >
          Reply
        </MenuItem>
        {msgMenuAnchor?.msg.senderId === me.id && (
          <MenuItem
            onClick={() => {
              setEditingMsg(msgMenuAnchor.msg);
              setTextInput(msgMenuAnchor.msg.decryptedText || "");
              setMsgMenuAnchor(null);
            }}
          >
            Edit
          </MenuItem>
        )}
        <MenuItem
          onClick={() => {
            if (msgMenuAnchor && activeRoomId) {
              socketRef.current?.emit("message:delete", { roomId: activeRoomId, messageId: msgMenuAnchor.msg.id, scope: "me" });
            }
            setMsgMenuAnchor(null);
          }}
        >
          Delete for me
        </MenuItem>
        {msgMenuAnchor?.msg.senderId === me.id && (
          <MenuItem
            onClick={() => {
              if (msgMenuAnchor && activeRoomId) {
                socketRef.current?.emit("message:delete", { roomId: activeRoomId, messageId: msgMenuAnchor.msg.id, scope: "everyone" });
              }
              setMsgMenuAnchor(null);
            }}
          >
            Delete for everyone
          </MenuItem>
        )}
      </Menu>

      {/* Create Room Dialog */}
      <Dialog open={createRoomOpen} onClose={() => setCreateRoomOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Create Group or Guest Room</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
          <TextField label="Room Name" value={newRoomName} onChange={(e) => setNewRoomName(e.target.value)} fullWidth />
          <Select value={newRoomType} onChange={(e) => setNewRoomType(e.target.value as "group" | "guest_room")}>
            <MenuItem value="guest_room">Shareable Guest Room (6-char code)</MenuItem>
            <MenuItem value="group">Group Chat</MenuItem>
          </Select>
          <TextField
            label="Optional Password"
            type="password"
            value={newRoomPassword}
            onChange={(e) => setNewRoomPassword(e.target.value)}
            fullWidth
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateRoomOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleCreateRoom}>
            Create
          </Button>
        </DialogActions>
      </Dialog>

      {/* Join Room Dialog */}
      <Dialog open={joinRoomOpen} onClose={() => setJoinRoomOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Join Room by Code</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
          <TextField label="6-Character Room Code" value={joinCode} onChange={(e) => setJoinCode(e.target.value)} fullWidth />
          <TextField
            label="Password (if required)"
            type="password"
            value={joinPassword}
            onChange={(e) => setJoinPassword(e.target.value)}
            fullWidth
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setJoinRoomOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleJoinRoom}>
            Join
          </Button>
        </DialogActions>
      </Dialog>

      {/* Room Info & Settings Dialog */}
      <Dialog open={roomInfoOpen} onClose={() => setRoomInfoOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Room Settings</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {activeRoom?.code && (
            <Typography variant="body2">
              Join Code: <strong>{activeRoom.code}</strong> (expires in 24h)
            </Typography>
          )}
          <Typography variant="subtitle2">Disappearing Messages</Typography>
          <Select
            size="small"
            value={activeRoom?.disappearingTimer || "off"}
            onChange={async (e) => {
              if (!activeRoom) return;
              await chatFetch(
                `/rooms/${activeRoom.id}`,
                { method: "PUT", body: JSON.stringify({ disappearingTimer: e.target.value }) },
                token
              );
              refreshRooms();
            }}
          >
            <MenuItem value="off">Off</MenuItem>
            <MenuItem value="24h">24 Hours</MenuItem>
            <MenuItem value="7d">7 Days</MenuItem>
          </Select>
          <Divider />
          <Typography variant="subtitle2">Members ({activeRoom?.members?.length || 0})</Typography>
          {activeRoom?.members?.map((m) => (
            <Box key={m.id} sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <Typography variant="body2">
                {m.name} {m.online ? "🟢" : ""}
              </Typography>
              {m.id !== me.id && (
                <Button
                  size="small"
                  color="error"
                  onClick={async () => {
                    await chatFetch("/users/block", { method: "POST", body: JSON.stringify({ targetUserId: m.id }) }, token);
                    setToast(`Updated block status for ${m.name}`);
                  }}
                >
                  Block
                </Button>
              )}
            </Box>
          ))}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRoomInfoOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* Full-size Media Viewer */}
      <Dialog open={Boolean(viewerMedia)} onClose={() => setViewerMedia(null)} maxWidth="md">
        <DialogContent>
          {viewerMedia?.kind === "image" && (
            <img src={getMediaFullUrl(viewerMedia.url)} alt={viewerMedia.originalName} style={{ maxWidth: "100%" }} />
          )}
        </DialogContent>
      </Dialog>

      {/* Code Message Modal (Part A) */}
      <Dialog open={codeModalOpen} onClose={() => setCodeModalOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>Send Code Message</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
          <Box sx={{ display: "flex", gap: 2 }}>
            <TextField
              label="Filename"
              size="small"
              value={codeFilename}
              onChange={(e) => {
                const name = e.target.value;
                setCodeFilename(name);
                if (!codeLangOverride) {
                  setCodeLanguage(detectLanguage(name, codeContent, "code"));
                }
              }}
              fullWidth
            />
            <Select
              size="small"
              value={codeLanguage}
              onChange={(e) => {
                setCodeLanguage(e.target.value);
                setCodeLangOverride(true);
              }}
              sx={{ minWidth: 160 }}
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <MenuItem key={lang} value={lang}>
                  {lang}
                </MenuItem>
              ))}
            </Select>
          </Box>
          <textarea
            value={codeContent}
            onChange={(e) => {
              const val = e.target.value;
              setCodeContent(val);
              if (!codeLangOverride) {
                setCodeLanguage(detectLanguage(codeFilename, val, "code"));
              }
            }}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            autoComplete="off"
            placeholder="Paste or type your code here (exact whitespace preserved)..."
            style={{
              width: "100%",
              minHeight: 260,
              fontFamily: "monospace",
              fontSize: 13,
              whiteSpace: "pre",
              overflowX: "auto",
              padding: 12,
              backgroundColor: "#0d1117",
              color: "#e6edf3",
              border: "1px solid #30363d",
              borderRadius: 6,
              tabSize: 2,
            }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCodeModalOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={() => {
              if (!activeRoomId || !codeContent.length) return;
              if (new TextEncoder().encode(codeContent).length > 200 * 1024) {
                setToast("Code message exceeds 200 KB limit");
                return;
              }
              socketRef.current?.emit("message:send", {
                roomId: activeRoomId,
                code: {
                  filename: codeFilename.trim() || "snippet.txt",
                  language: codeLanguage,
                  content: codeContent,
                },
              });
              setCodeModalOpen(false);
            }}
          >
            Send Code
          </Button>
        </DialogActions>
      </Dialog>

      {/* Toast */}
      {toast && (
        <Alert
          severity="info"
          onClose={() => setToast(null)}
          sx={{ position: "fixed", bottom: 20, right: 20, zIndex: 9999 }}
        >
          {toast}
        </Alert>
      )}
    </Box>
  );
}
