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
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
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
import NotificationsIcon from "@mui/icons-material/Notifications";
import NotificationsOffIcon from "@mui/icons-material/NotificationsOff";
import ChatIcon from "@mui/icons-material/Chat";
import DeleteIcon from "@mui/icons-material/Delete";
import PersonIcon from "@mui/icons-material/Person";
import Link from "next/link";
import { chatFetch, getMediaFullUrl } from "@/features/chat/api";
import { disableWebPush, enableWebPush, supportsWebPush } from "@/features/chat/push";
import { decryptText, deriveKeyFromCode, encryptText, generateRoomKeyString } from "@/features/chat/crypto";
import { CodeMessageCard } from "@/components/chat/CodeMessageCard";
import { PagerLoadingScreen, PagerLoginScreen } from "@/components/chat/PagerLoginScreen";
import { PagerLogo } from "@/components/chat/PagerLogo";
import { useVisibleViewport } from "@/features/chat/useVisibleViewport";
import { detectLanguage, SUPPORTED_LANGUAGES } from "@/features/chat/codeUtils";

interface ChatUser {
  id: string;
  type: "registered" | "guest";
  phone?: string;
  name: string;
  avatar?: string;
  about: string;
  guestCode?: string;
  guestRecoveryCode?: string;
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
  useVisibleViewport();
  // Auth & Session
  const [token, setToken] = useState<string | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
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
  const [roomFilter, setRoomFilter] = useState<"all" | "unread" | "groups">("all");
  const [msgSearchOpen, setMsgSearchOpen] = useState(false);
  const [msgSearchTab, setMsgSearchTab] = useState<"all" | "messages" | "files" | "code">("all");
  const [msgSearch, setMsgSearch] = useState("");
  const [phoneSearchResults, setPhoneSearchResults] = useState<ChatUser[]>([]);
  const [createRoomOpen, setCreateRoomOpen] = useState(false);
  const [roomModalTab, setRoomModalTab] = useState<"join" | "create">("join");
  const [directTarget, setDirectTarget] = useState("");
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomType, setNewRoomType] = useState<"group" | "guest_room" | "direct">("guest_room");
  const [newRoomPassword, setNewRoomPassword] = useState("");
  const [joinRoomOpen, setJoinRoomOpen] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [joinPassword, setJoinPassword] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileAbout, setProfileAbout] = useState("");
  const [profileAvatar, setProfileAvatar] = useState("");
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [viewerMedia, setViewerMedia] = useState<MediaAttachment | null>(null);
  const [roomInfoOpen, setRoomInfoOpen] = useState(false);
  const [chatHeaderMenuAnchor, setChatHeaderMenuAnchor] = useState<HTMLElement | null>(null);
  const [renameRoomName, setRenameRoomName] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<string>("granted");
  const [notifEnabled, setNotifEnabled] = useState(true);
  const [pushSupported, setPushSupported] = useState(false);
  const [webPushEnabled, setWebPushEnabled] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [notifAnchor, setNotifAnchor] = useState<HTMLElement | null>(null);
  const [avatarMenuAnchor, setAvatarMenuAnchor] = useState<HTMLElement | null>(null);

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

  useEffect(() => {
    const totalUnread = rooms.reduce((sum, r) => sum + (r.id === activeRoomId ? 0 : r.unreadCount || 0), 0);
    document.title = totalUnread > 0 ? `(${totalUnread}) Pager` : "Pager";
  }, [rooms, activeRoomId]);

  useEffect(() => {
    setPushSupported(supportsWebPush());
    if (!token || !supportsWebPush()) return;
    navigator.serviceWorker.getRegistration("/pager-push-sw.js")
      .then((registration) => registration?.pushManager.getSubscription())
      .then(async (subscription) => {
        setWebPushEnabled(Boolean(subscription));
        if (subscription && Notification.permission === "granted") await enableWebPush(token);
      })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    if (!token || !me) return;
    const redirect = new URLSearchParams(window.location.search).get("redirect");
    if (redirect && redirect.startsWith("/")) {
      window.location.href = redirect;
    }
  }, [token, me]);

  useEffect(() => {
    if (!token) return;
    const raw = sessionStorage.getItem("easytools_pending_code_share");
    if (!raw) return;
    sessionStorage.removeItem("easytools_pending_code_share");
    try {
      const parsed = JSON.parse(raw) as { filename?: string; language?: string; content?: string };
      if (parsed.filename) setCodeFilename(parsed.filename);
      if (parsed.language) {
        setCodeLanguage(parsed.language);
        setCodeLangOverride(true);
      }
      if (typeof parsed.content === "string") setCodeContent(parsed.content);
      setCodeModalOpen(true);
    } catch {
      // ignore invalid JSON
    }
  }, [token]);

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
        .catch((err) => {
          const msg = err instanceof Error ? err.message : "";
          if (msg.includes("401") || msg.toLowerCase().includes("unauthorized")) {
            localStorage.removeItem("easytools_chat_token");
            setToken(null);
          } else {
            setToast("Cannot reach chat server. Retrying...");
          }
        })
        .finally(() => setAuthChecking(false));
    } else {
      setAuthChecking(false);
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

  const downloadMediaFile = async (url: string, filename: string) => {
    try {
      const res = await fetch(getMediaFullUrl(url));
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename || "download";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      setToast("Download failed");
    }
  };

  const saveRoomKey = (roomId: string, key: string) => {
    setRoomKeys((prev) => {
      const next = { ...prev, [roomId]: key };
      localStorage.setItem("easytools_chat_keys", JSON.stringify(next));
      return next;
    });
  };

  const refreshRooms = async (authToken = token) => {
    if (!authToken) return;
    try {
      const data = await chatFetch<ChatRoom[]>("/rooms", {}, authToken);
      const keys = JSON.parse(localStorage.getItem("easytools_chat_keys") || "{}");
      const enriched = await Promise.all(
        data.map(async (r) => {
          let roomKey = keys[r.id];
          if (!roomKey && r.type === "direct") {
            roomKey = await deriveKeyFromCode(r.id);
            saveRoomKey(r.id, roomKey);
          } else if (!roomKey && r.code) {
            roomKey = await deriveKeyFromCode(r.code);
            saveRoomKey(r.id, roomKey);
          }
          if (r.lastMessage?.ciphertext && r.lastMessage.iv && roomKey) {
            const decryptedText = await decryptText(r.lastMessage.ciphertext, r.lastMessage.iv, roomKey);
            return { ...r, lastMessage: { ...r.lastMessage, decryptedText } };
          }
          return r;
        })
      );
      setRooms(enriched);
    } catch {
      setToast("Cannot reach chat server. Check if the backend is running.");
    }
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
        if (soundEnabled) playNotificationSound();
        socket.emit("message:delivered", { roomId: msg.roomId, messageId: msg.id });
        if (msg.roomId === activeRoomId) {
          socket.emit("message:read", { roomId: msg.roomId, messageIds: [msg.id] });
        }
      }
      const key = JSON.parse(localStorage.getItem("easytools_chat_keys") || "{}")[msg.roomId];
      const decryptedText =
        msg.ciphertext && msg.iv && key ? await decryptText(msg.ciphertext, msg.iv, key) : msg.ciphertext ? "[Encrypted]" : "";

      if (
        notifEnabled &&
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
        notifEnabled &&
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
      setCreateRoomOpen(false);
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

  const filteredRooms = rooms.filter((room) => {
    if (!room.name.toLowerCase().includes(chatSearch.toLowerCase())) return false;
    if (roomFilter === "unread") return Boolean(room.unreadCount);
    if (roomFilter === "groups") return room.type === "group" || room.type === "guest_room";
    return true;
  });
  const visibleMessages = msgSearch.trim()
    ? messages.filter((m) => m.decryptedText?.toLowerCase().includes(msgSearch.toLowerCase()))
    : messages;

  // ==========================================================================
  // Render Auth Screen
  // ==========================================================================
  if (authChecking) {
    return <PagerLoadingScreen label="Loading Pager..." />;
  }

  if (!token || !me) {
    return (
      <PagerLoginScreen
        onAuthenticated={(newToken, user) => {
          setToken(newToken);
          setMe({ ...user, online: true, lastSeen: new Date().toISOString(), blockedUserIds: [] });
        }}
      />
    );
  }

  // ==========================================================================
  // Render WhatsApp Web 2-Pane Layout
  // ==========================================================================
  return (
    <Box sx={{ height: { xs: "var(--pager-visible-height, 100dvh)", md: "100dvh" }, position: { xs: "fixed", md: "static" }, inset: { xs: 0, md: "auto" }, top: { xs: "var(--pager-visible-top, 0px)", md: "auto" }, width: "100%", minHeight: 0, display: "flex", bgcolor: "var(--pager-surface-raised)", color: "var(--pager-text)", overflow: "hidden" }}>
      {/* LEFT PANE: Chat List */}
      <Box
        sx={{
          width: { xs: activeRoomId ? 0 : "100%", md: 360 },
          minWidth: 0,
          display: { xs: activeRoomId ? "none" : "flex", md: "flex" },
          flexDirection: "column",
          borderRight: "1px solid var(--pager-border)",
          bgcolor: "var(--pager-surface-raised)",
          overflow: "hidden",
          position: "relative",
        }}
      >
        {/* User Header */}
        <Box sx={{ p: 1.5, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, bgcolor: "var(--pager-surface)" }}>
          <PagerLogo variant="horizontal" height={40} priority />
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Tooltip title="Code Space">
            <IconButton component={Link} href="/chat/code" aria-label="Open Code Space" sx={{ color: "var(--pager-accent)", width: 40, height: 40 }}>
              <CodeIcon />
            </IconButton>
          </Tooltip>
          <Tooltip title={`${me.name} • Menu`}>
            <IconButton
              size="small"
              onClick={(e) => setAvatarMenuAnchor(e.currentTarget)}
              sx={{ p: 0.25 }}
            >
              <Avatar src={me.avatar ? getMediaFullUrl(me.avatar) : undefined} sx={{ width: 34, height: 34 }}>
                {me.name[0]?.toUpperCase()}
              </Avatar>
            </IconButton>
          </Tooltip>
          </Box>
        </Box>

        {/* Enable Notifications Banner */}
        {notifPermission === "default" && (
          <Box sx={{ px: 1.5, py: 0.75, bgcolor: "var(--pager-surface)", display: { xs: "none", md: "flex" }, alignItems: "center", justifyContent: "space-between" }}>
            <Typography variant="caption" color="var(--pager-accent)">
              Turn on desktop notifications?
            </Typography>
            <Button
              size="small"
              onClick={() => {
                if ("Notification" in window) {
                  Notification.requestPermission().then((p) => setNotifPermission(p)).catch(() => {});
                }
              }}
              sx={{ color: "var(--pager-accent)", textTransform: "none", fontWeight: 700, minWidth: 0 }}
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
            placeholder="Search chats"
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
            sx={{ bgcolor: "var(--pager-surface)", borderRadius: 2, input: { color: "var(--pager-text)" } }}
          />
        </Box>

        <Box role="group" aria-label="Filter chats" sx={{ display: "flex", gap: 1, px: 1.25, pb: 1.25, overflowX: "auto" }}>
          {(["all", "unread", "groups"] as const).map((filter) => (
            <Button
              key={filter}
              size="small"
              aria-pressed={roomFilter === filter}
              onClick={() => setRoomFilter(filter)}
              sx={{
                flexShrink: 0,
                minWidth: 0,
                px: 1.5,
                borderRadius: 5,
                textTransform: "capitalize",
                bgcolor: roomFilter === filter ? "#0b5c4b" : "var(--pager-surface)",
                color: roomFilter === filter ? "#d9f8e9" : "#b9c7ca",
                "&:hover": { bgcolor: roomFilter === filter ? "#08745d" : "var(--pager-border)" },
              }}
            >
              {filter}
            </Button>
          ))}
        </Box>

        {/* Phone Search Results */}
        {phoneSearchResults.length > 0 && (
          <List dense sx={{ bgcolor: "var(--pager-surface)" }}>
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
                  <Typography variant="caption" color="var(--pager-muted)">
                    Start chat with {u.phone}
                  </Typography>
                </Box>
              </ListItemButton>
            ))}
          </List>
        )}

        {/* Chat List */}
        <List sx={{ flex: 1, minHeight: 0, overflowY: "auto", pb: 9 }}>
          {filteredRooms.map((room) => {
            const isPinned = room.pinnedBy.includes(me.id);
            return (
              <ListItemButton
                key={room.id}
                selected={room.id === activeRoomId}
                onClick={() => setActiveRoomId(room.id)}
                sx={{ "&.Mui-selected": { bgcolor: "var(--pager-border)" }, borderBottom: "1px solid var(--pager-border)" }}
              >
                <Avatar sx={{ mr: 1.5, bgcolor: "var(--pager-accent)" }}>{room.name[0]?.toUpperCase()}</Avatar>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <Typography variant="subtitle2" noWrap>
                      {room.name}
                    </Typography>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                      {isPinned && <PushPinIcon sx={{ fontSize: 14, color: "var(--pager-muted)" }} />}
                      {!!room.unreadCount && room.id !== activeRoomId && (
                        <Badge badgeContent={room.unreadCount} color="success" sx={{ mr: 1 }} />
                      )}
                    </Box>
                  </Box>
                  <Typography variant="caption" color="var(--pager-muted)" noWrap sx={{ display: "block" }}>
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
          {filteredRooms.length === 0 && (
            <Typography variant="body2" sx={{ p: 3, textAlign: "center", color: "var(--pager-muted)" }}>
              {rooms.length === 0 ? "No chats yet. Create or join a room to start." : "No chats match this filter."}
            </Typography>
          )}
        </List>

        {/* WhatsApp-style Floating Action Button */}
        <Tooltip title="New / Join Room">
          <IconButton
            onClick={() => {
              setRoomModalTab("join");
              setCreateRoomOpen(true);
            }}
            sx={{
              position: "absolute",
              bottom: 20,
              right: 20,
              width: 52,
              height: 52,
              bgcolor: "var(--pager-accent)",
              color: "var(--pager-surface-raised)",
              boxShadow: "0 6px 16px rgba(0, 0, 0, 0.2)",
              "&:hover": { bgcolor: "#78e3c5" },
            }}
          >
            <AddIcon />
          </IconButton>
        </Tooltip>
      </Box>

      {/* RIGHT PANE: Chat Window */}
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          width: "100%",
          overflow: "hidden",
          display: { xs: activeRoomId ? "flex" : "none", md: "flex" },
          flexDirection: "column",
          bgcolor: "var(--pager-bg)",
        }}
      >
        {!activeRoom ? (
          <Box sx={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", p: 4 }}>
            <Box sx={{ mb: 2 }}><PagerLogo variant="horizontal" height={56} /></Box>
            <Typography variant="body2" color="var(--pager-muted)" textAlign="center" maxWidth={420}>
              Select a chat, or create or join a room to start talking.
            </Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 1.5, mt: 2 }}>
              <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setRoomModalTab("create"); setCreateRoomOpen(true); }} sx={{ bgcolor: "var(--pager-accent)", color: "var(--pager-surface-raised)", textTransform: "none", "&:hover": { bgcolor: "#78e3c5" } }}>Create room</Button>
              <Button variant="outlined" onClick={() => { setRoomModalTab("join"); setCreateRoomOpen(true); }} sx={{ borderColor: "var(--pager-border)", color: "var(--pager-text)", textTransform: "none" }}>Join room</Button>
            </Box>
          </Box>
        ) : (
          <>
            {/* Chat Header */}
            <Box sx={{ p: { xs: 1, md: 1.5 }, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 0.5, bgcolor: "var(--pager-surface)" }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: { xs: 0.75, md: 1.5 }, minWidth: 0, flex: 1 }}>
                <IconButton aria-label="Back to chats" sx={{ display: { md: "none" }, color: "inherit", flexShrink: 0 }} onClick={() => setActiveRoomId(null)}>
                  <ArrowBackIcon />
                </IconButton>
                <Avatar sx={{ bgcolor: "var(--pager-accent)", width: { xs: 36, md: 40 }, height: { xs: 36, md: 40 }, flexShrink: 0 }}>{activeRoom.name[0]?.toUpperCase()}</Avatar>
                <Box
                  sx={{ cursor: "pointer", minWidth: 0 }}
                  onClick={() => {
                    setRenameRoomName(activeRoom?.name || "");
                    setRoomInfoOpen(true);
                  }}
                >
                  <Typography variant="subtitle1" fontWeight="bold" noWrap>
                    {activeRoom.name.replace(/ \(You\)$/, "")}
                  </Typography>
                  <Typography variant="caption" color="var(--pager-muted)" noWrap sx={{ display: "block" }}>
                    {typingUsers[activeRoom.id] || (() => {
                      const count = activeRoom.members?.length || activeRoom.memberIds.length;
                      return `${count} ${count === 1 ? "participant" : "participants"} • Timer: ${activeRoom.disappearingTimer}`;
                    })()}
                  </Typography>
                </Box>
              </Box>
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexShrink: 0 }}>
                <Tooltip title="Open Code Space">
                  <IconButton component={Link} href="/chat/code" aria-label="Open Code Space" color="inherit" sx={{ display: { xs: "none", sm: "inline-flex" }, minWidth: 40, minHeight: 40 }}>
                    <CodeIcon />
                  </IconButton>
                </Tooltip>
                {activeRoom.code && (
                  <Tooltip title="Copy room code">
                    <IconButton aria-label="Copy room code" color="inherit" sx={{ display: { xs: "none", sm: "inline-flex" } }} onClick={copyShareLink}>
                      <ContentCopyIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
                <IconButton aria-label="Search conversation" color="inherit" onClick={() => setMsgSearchOpen((p) => !p)}>
                  <SearchIcon />
                </IconButton>
                <IconButton
                  color="inherit"
                  aria-label={activeRoom.pinnedBy.includes(me.id) ? "Unpin chat" : "Pin chat"}
                  sx={{ display: { xs: "none", sm: "inline-flex" } }}
                  onClick={async () => {
                    try {
                      await chatFetch(`/rooms/${activeRoom.id}`, { method: "PUT", body: JSON.stringify({ togglePin: true }) }, token);
                      refreshRooms();
                    } catch (err) {
                      setToast(err instanceof Error ? err.message : "You can pin up to 3 chats");
                    }
                  }}
                >
                  <PushPinIcon color={activeRoom.pinnedBy.includes(me.id) ? "success" : "inherit"} />
                </IconButton>
                <IconButton aria-label="Conversation options" color="inherit" onClick={(e) => setChatHeaderMenuAnchor(e.currentTarget)}>
                  <MoreVertIcon />
                </IconButton>
                <Menu
                  open={Boolean(chatHeaderMenuAnchor)}
                  anchorEl={chatHeaderMenuAnchor}
                  onClose={() => setChatHeaderMenuAnchor(null)}
                  PaperProps={{
                    sx: {
                      bgcolor: "var(--pager-surface)",
                      color: "var(--pager-text)",
                      border: "1px solid var(--pager-border)",
                      borderRadius: 2,
                      minWidth: 180,
                      "& .MuiMenuItem-root:hover": { bgcolor: "var(--pager-surface)" },
                    },
                  }}
                >
                  <MenuItem sx={{ display: { xs: "flex", sm: "none" } }} component={Link} href="/chat/code" onClick={() => setChatHeaderMenuAnchor(null)}>Open Code Space</MenuItem>
                  {activeRoom.code && (
                    <MenuItem onClick={() => { setChatHeaderMenuAnchor(null); copyShareLink(); }}>Copy room code</MenuItem>
                  )}
                  <MenuItem onClick={async () => {
                    setChatHeaderMenuAnchor(null);
                    try {
                      await chatFetch(`/rooms/${activeRoom.id}`, { method: "PUT", body: JSON.stringify({ togglePin: true }) }, token);
                      refreshRooms();
                    } catch (err) {
                      setToast(err instanceof Error ? err.message : "You can pin up to 3 chats");
                    }
                  }}>
                    {activeRoom.pinnedBy.includes(me.id) ? "Unpin chat" : "Pin chat"}
                  </MenuItem>
                  <MenuItem onClick={() => {
                    setChatHeaderMenuAnchor(null);
                    setCodeFilename("snippet.ts");
                    setCodeLanguage("typescript");
                    setCodeLangOverride(false);
                    setCodeContent("");
                    setCodeModalOpen(true);
                  }}>Send code message</MenuItem>
                  <MenuItem
                    onClick={() => {
                      setChatHeaderMenuAnchor(null);
                      setRenameRoomName(activeRoom?.name || "");
                      setRoomInfoOpen(true);
                    }}
                  >
                    {activeRoom.type === "direct" ? "Contact Info" : "Group Info"}
                  </MenuItem>
                  <MenuItem
                    onClick={async () => {
                      setChatHeaderMenuAnchor(null);
                      try {
                        await chatFetch(`/rooms/${activeRoom.id}/clear`, { method: "POST", body: "{}" }, token);
                        setMessages([]);
                        await refreshRooms();
                        setToast("Chat cleared");
                      } catch (err) {
                        setToast(err instanceof Error ? err.message : "Failed to clear chat");
                      }
                    }}
                  >
                    Clear Chat
                  </MenuItem>
                  {!(activeRoom.type === "direct" && activeRoom.memberIds.length === 1) && (
                    <MenuItem
                      sx={{ color: "#f15c6d" }}
                      onClick={async () => {
                        setChatHeaderMenuAnchor(null);
                        try {
                          await chatFetch(`/rooms/${activeRoom.id}/leave`, { method: "POST", body: "{}" }, token);
                          setActiveRoomId(null);
                          await refreshRooms();
                          setToast(`Left ${activeRoom.name}`);
                        } catch (err) {
                          setToast(err instanceof Error ? err.message : "Failed to leave group");
                        }
                      }}
                    >
                      Leave {activeRoom.type === "direct" ? "Chat" : "Group"}
                    </MenuItem>
                  )}
                </Menu>
              </Box>
            </Box>

            {msgSearchOpen && (
              <Box sx={{ bgcolor: "var(--pager-surface-raised)", borderBottom: "1px solid var(--pager-border)", p: 1.5, display: "flex", flexDirection: "column", gap: 1.25 }}>
                <Box sx={{ maxWidth: 560, width: "100%", display: "flex", flexDirection: "column", gap: 1.25 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, bgcolor: "var(--pager-surface)", px: 1.5, py: 0.5, borderRadius: 2, border: "1px solid var(--pager-border)" }}>
                  <SearchIcon sx={{ color: "var(--pager-muted)", fontSize: 20 }} />
                  <input
                    autoFocus
                    value={msgSearch}
                    onChange={(e) => setMsgSearch(e.target.value)}
                    placeholder="Search messages, files, or code..."
                    style={{
                      flex: 1,
                      background: "transparent",
                      border: "none",
                      outline: "none",
                      color: "var(--pager-text)",
                      fontSize: "0.9rem",
                      padding: "6px 0",
                    }}
                  />
                  <IconButton
                    size="small"
                    onClick={() => {
                      setMsgSearch("");
                      setMsgSearchOpen(false);
                    }}
                    sx={{ color: "var(--pager-muted)" }}
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </Box>

                <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap" }}>
                  {(["all", "messages", "files", "code"] as const).map((tab) => (
                    <Button
                      key={tab}
                      size="small"
                      onClick={() => setMsgSearchTab(tab)}
                      sx={{
                        borderRadius: 5,
                        px: 1.75,
                        py: 0.35,
                        minWidth: 0,
                        textTransform: "capitalize",
                        fontSize: "0.78rem",
                        fontWeight: msgSearchTab === tab ? 700 : 500,
                        bgcolor: msgSearchTab === tab ? "var(--pager-accent)" : "var(--pager-surface)",
                        color: msgSearchTab === tab ? "var(--pager-surface-raised)" : "var(--pager-text)",
                        border: "1px solid",
                        borderColor: msgSearchTab === tab ? "var(--pager-accent)" : "var(--pager-border)",
                        "&:hover": { bgcolor: msgSearchTab === tab ? "#78e3c5" : "var(--pager-border)" },
                      }}
                    >
                      {tab}
                    </Button>
                  ))}
                </Box>

                {msgSearch.trim() && (() => {
                  const q = msgSearch.trim().toLowerCase();
                  const renderHighlight = (text: string) => {
                    const idx = text.toLowerCase().indexOf(q);
                    if (idx === -1) return text;
                    return (
                      <>
                        {text.slice(0, idx)}
                        <Box component="span" sx={{ bgcolor: "#d99b26", color: "var(--pager-surface-raised)", px: 0.4, borderRadius: 0.5, fontWeight: 700 }}>
                          {text.slice(idx, idx + q.length)}
                        </Box>
                        {text.slice(idx + q.length)}
                      </>
                    );
                  };

                  const matchedMsgs = messages.filter((m) => !m.deletedForEveryone && m.decryptedText?.toLowerCase().includes(q));
                  const matchedFiles = messages.filter((m) => !m.deletedForEveryone && m.media?.originalName?.toLowerCase().includes(q));
                  const matchedCode = messages.filter(
                    (m) =>
                      !m.deletedForEveryone &&
                      m.code &&
                      (m.code.filename.toLowerCase().includes(q) || m.code.content.toLowerCase().includes(q))
                  );

                  const showMsgs = msgSearchTab === "all" || msgSearchTab === "messages";
                  const showFiles = msgSearchTab === "all" || msgSearchTab === "files";
                  const showCode = msgSearchTab === "all" || msgSearchTab === "code";

                  const jumpTo = (id: string) => {
                    setMsgSearchOpen(false);
                    setTimeout(() => {
                      document.getElementById(`msg-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }, 50);
                  };

                  return (
                    <Box sx={{ maxHeight: 320, overflowY: "auto", display: "flex", flexDirection: "column", gap: 1, pr: 0.5 }}>
                      {showMsgs && matchedMsgs.length > 0 && (
                        <>
                          <Typography variant="caption" fontWeight={700} color="var(--pager-muted)" sx={{ px: 0.5 }}>
                            Messages ({matchedMsgs.length})
                          </Typography>
                          {matchedMsgs.slice(0, 8).map((m) => (
                            <Box
                              key={`sr-m-${m.id}`}
                              onClick={() => jumpTo(m.id)}
                              sx={{
                                p: 1.25,
                                borderRadius: 2,
                                bgcolor: "var(--pager-surface)",
                                border: "1px solid var(--pager-border)",
                                cursor: "pointer",
                                "&:hover": { bgcolor: "var(--pager-border)" },
                              }}
                            >
                              <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.25 }}>
                                <Typography variant="caption" fontWeight={700} color="var(--pager-accent)">
                                  {m.senderName}
                                </Typography>
                                <Typography variant="caption" color="var(--pager-muted)">
                                  {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                                </Typography>
                              </Box>
                              <Typography variant="body2" color="var(--pager-text)" noWrap>
                                {renderHighlight(m.decryptedText || "")}
                              </Typography>
                            </Box>
                          ))}
                        </>
                      )}

                      {showFiles && matchedFiles.length > 0 && (
                        <>
                          <Typography variant="caption" fontWeight={700} color="var(--pager-muted)" sx={{ px: 0.5, mt: 0.5 }}>
                            Files ({matchedFiles.length})
                          </Typography>
                          {matchedFiles.slice(0, 6).map((m) => (
                            <Box
                              key={`sr-f-${m.id}`}
                              onClick={() => jumpTo(m.id)}
                              sx={{
                                p: 1.25,
                                borderRadius: 2,
                                bgcolor: "var(--pager-surface)",
                                border: "1px solid var(--pager-border)",
                                cursor: "pointer",
                                display: "flex",
                                alignItems: "center",
                                gap: 1.25,
                                "&:hover": { bgcolor: "var(--pager-border)" },
                              }}
                            >
                              <AttachFileIcon sx={{ color: "var(--pager-accent)", fontSize: 18 }} />
                              <Box sx={{ minWidth: 0, flex: 1 }}>
                                <Typography variant="body2" fontWeight={600} color="var(--pager-text)" noWrap>
                                  {renderHighlight(m.media?.originalName || "")}
                                </Typography>
                                <Typography variant="caption" color="var(--pager-muted)">
                                  Shared by {m.senderName}
                                </Typography>
                              </Box>
                            </Box>
                          ))}
                        </>
                      )}

                      {showCode && matchedCode.length > 0 && (
                        <>
                          <Typography variant="caption" fontWeight={700} color="var(--pager-muted)" sx={{ px: 0.5, mt: 0.5 }}>
                            Code ({matchedCode.length})
                          </Typography>
                          {matchedCode.slice(0, 6).map((m) => (
                            <Box
                              key={`sr-c-${m.id}`}
                              onClick={() => jumpTo(m.id)}
                              sx={{
                                p: 1.25,
                                borderRadius: 2,
                                bgcolor: "var(--pager-surface)",
                                border: "1px solid var(--pager-border)",
                                cursor: "pointer",
                                display: "flex",
                                alignItems: "center",
                                gap: 1.25,
                                "&:hover": { bgcolor: "var(--pager-border)" },
                              }}
                            >
                              <CodeIcon sx={{ color: "var(--pager-accent)", fontSize: 18 }} />
                              <Box sx={{ minWidth: 0, flex: 1 }}>
                                <Typography variant="body2" fontWeight={600} color="var(--pager-text)" noWrap>
                                  {renderHighlight(m.code?.filename || "")}
                                </Typography>
                                <Typography variant="caption" color="var(--pager-muted)" noWrap display="block">
                                  {m.code?.language} · {m.senderName}
                                </Typography>
                              </Box>
                            </Box>
                          ))}
                        </>
                      )}

                      {(!showMsgs || matchedMsgs.length === 0) &&
                        (!showFiles || matchedFiles.length === 0) &&
                        (!showCode || matchedCode.length === 0) && (
                          <Typography variant="body2" color="var(--pager-muted)" textAlign="center" py={2}>
                            No results found for &ldquo;{msgSearch}&rdquo;
                          </Typography>
                        )}
                    </Box>
                  );
                })()}
                </Box>
              </Box>
            )}

            {/* Messages Area */}
            <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden", p: { xs: 1, md: 2 }, display: "flex", flexDirection: "column", gap: 1 }}>
              {visibleMessages.map((msg) => {
                const isMine = msg.senderId === me.id;
                const replyMsg = msg.replyToId ? messages.find((m) => m.id === msg.replyToId) : null;
                return (
                  <Box
                    key={msg.id}
                    id={`msg-${msg.id}`}
                    sx={{
                      alignSelf: isMine ? "flex-end" : "flex-start",
                      maxWidth: { xs: "92%", md: "72%" },
                      bgcolor: isMine ? "#005c4b" : "var(--pager-surface)",
                      p: 1.2,
                      borderRadius: 2,
                      position: "relative",
                      mb: msg.reactions.length > 0 ? 1.5 : 0,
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
                          bgcolor: "var(--pager-surface)",
                          border: "1px solid var(--pager-border)",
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
                              "&:hover": { bgcolor: "var(--pager-border)", transform: "scale(1.2)" },
                            }}
                          >
                            {em}
                          </Box>
                        ))}
                      </Box>
                    )}
                    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1 }}>
                      <Typography variant="caption" color="var(--pager-accent)" fontWeight="bold">
                        {msg.senderName}
                      </Typography>
                      <IconButton
                        size="small"
                        sx={{ color: "var(--pager-muted)", p: 0 }}
                        onClick={(e) => setMsgMenuAnchor({ el: e.currentTarget, msg })}
                      >
                        <MoreVertIcon fontSize="small" />
                      </IconButton>
                    </Box>

                    {replyMsg && (
                      <Box sx={{ bgcolor: "rgba(0,0,0,0.2)", p: 0.7, borderLeft: "3px solid var(--pager-accent)", borderRadius: 1, mb: 0.5 }}>
                        <Typography variant="caption" color="var(--pager-muted)">
                          {replyMsg.senderName}: {replyMsg.decryptedText || "[Media]"}
                        </Typography>
                      </Box>
                    )}

                    {msg.deletedForEveryone ? (
                      <Typography variant="body2" fontStyle="italic" color="var(--pager-muted)">
                        This message was deleted
                      </Typography>
                    ) : (
                      <>
                        {msg.media && (
                          <Box sx={{ mb: 0.5 }}>
                            {msg.media.kind === "image" && (
                              <Box
                                sx={{
                                  borderRadius: 2,
                                  overflow: "hidden",
                                  display: "inline-block",
                                }}
                              >
                                <img
                                  src={getMediaFullUrl(msg.media.url)}
                                  alt={msg.media.originalName}
                                  style={{ maxWidth: 340, maxHeight: 280, minWidth: 96, minHeight: 96, width: "100%", height: "auto", display: "block", objectFit: "contain", cursor: "pointer" }}
                                  onClick={() => setViewerMedia(msg.media!)}
                                />
                              </Box>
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
                                  color: "var(--pager-text)",
                                  borderColor: "rgba(255,255,255,0.25)",
                                  bgcolor: "rgba(0,0,0,0.2)",
                                  textTransform: "none",
                                  "&:hover": { borderColor: "var(--pager-accent)", bgcolor: "rgba(0,0,0,0.35)" },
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
                        {msg.decryptedText && (
                          <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                            {msg.decryptedText.split(/(https?:\/\/[^\s]+|@[A-Za-z0-9_]+)/g).map((part, idx) =>
                              /^https?:\/\//.test(part) ? (
                                <a
                                  key={idx}
                                  href={part}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{ color: "var(--pager-accent)", textDecoration: "underline", wordBreak: "break-all" }}
                                >
                                  {part}
                                </a>
                              ) : /^@[A-Za-z0-9_]+/.test(part) ? (
                                <Box component="span" key={idx} sx={{ color: "var(--pager-accent)", fontWeight: 700 }}>
                                  {part}
                                </Box>
                              ) : (
                                <React.Fragment key={idx}>{part}</React.Fragment>
                              )
                            )}
                          </Typography>
                        )}
                      </>
                    )}

                    {/* Reactions (WhatsApp-style floating pill at bottom edge) */}
                    {msg.reactions.length > 0 && (
                      <Box
                        sx={{
                          position: "absolute",
                          bottom: -14,
                          [isMine ? "right" : "left"]: 10,
                          display: "flex",
                          gap: 0.5,
                          bgcolor: "var(--pager-surface)",
                          border: "1px solid var(--pager-surface-raised)",
                          borderRadius: 5,
                          px: 0.75,
                          py: 0.15,
                          boxShadow: "0 2px 6px rgba(0,0,0,0.4)",
                          zIndex: 5,
                        }}
                      >
                        {Object.entries(
                          msg.reactions.reduce<Record<string, number>>((acc, r) => {
                            acc[r.emoji] = (acc[r.emoji] || 0) + 1;
                            return acc;
                          }, {})
                        ).map(([emoji, count]) => (
                          <Box
                            key={emoji}
                            component="span"
                            onClick={() =>
                              socketRef.current?.emit("message:react", {
                                roomId: activeRoom.id,
                                messageId: msg.id,
                                emoji,
                              })
                            }
                            sx={{
                              cursor: "pointer",
                              fontSize: "0.85rem",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 0.3,
                              color: "var(--pager-text)",
                            }}
                          >
                            <span>{emoji}</span>
                            {count > 1 && <span style={{ fontSize: "0.75rem", color: "var(--pager-muted)" }}>{count}</span>}
                          </Box>
                        ))}
                      </Box>
                    )}

                    {/* Timestamp & Ticks */}
                    <Box sx={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 0.5, mt: 0.3 }}>
                      {msg.edited && (
                        <Typography variant="caption" color="var(--pager-muted)">
                          edited
                        </Typography>
                      )}
                      <Typography variant="caption" color="var(--pager-muted)" sx={{ fontSize: "0.75rem" }}>
                        {new Date(msg.editedAt || msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </Typography>
                      {isMine &&
                        (msg.readBy.length > 1 ? (
                          <DoneAllIcon sx={{ fontSize: 15, color: "var(--pager-accent)" }} />
                        ) : msg.deliveredTo.length > 1 ? (
                          <DoneAllIcon sx={{ fontSize: 15, color: "var(--pager-muted)" }} />
                        ) : (
                          <DoneIcon sx={{ fontSize: 15, color: "var(--pager-muted)" }} />
                        ))}
                    </Box>
                  </Box>
                );
              })}
              <div ref={messagesEndRef} />
            </Box>

            {/* Reply / Edit / File Preview Banner */}
            {(replyTo || editingMsg || pendingFile) && (
              <Box sx={{ px: 2, py: 1, bgcolor: "var(--pager-surface)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1.5 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                  {pendingFile && pendingPreviewUrl && pendingFile.type.startsWith("image/") && (
                    <img
                      src={pendingPreviewUrl}
                      alt={pendingFile.name}
                      style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 6 }}
                    />
                  )}
                  <Typography variant="caption" color="var(--pager-accent)">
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
              <Box sx={{ px: 2, py: 0.75, bgcolor: "var(--pager-surface)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <Typography variant="caption" color="var(--pager-accent)">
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
            <Box sx={{ px: { xs: 0.75, md: 1.5 }, pt: { xs: 0.75, md: 1.5 }, pb: { xs: "calc(8px + env(safe-area-inset-bottom))", md: 1.5 }, display: "flex", alignItems: "center", gap: { xs: 0.25, md: 1 }, bgcolor: "var(--pager-surface)" }}>
              <IconButton aria-label="Emoji" color="inherit" sx={{ minWidth: 44, minHeight: 44 }} onClick={(e) => { setReactTargetMsg(null); setEmojiAnchor(e.currentTarget); }}>
                <EmojiEmotionsIcon />
              </IconButton>
              <IconButton component="label" aria-label="Attach file" color="inherit" sx={{ minWidth: 44, minHeight: 44 }}>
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
                  aria-label="Send code message"
                  sx={{ display: { xs: "none", sm: "inline-flex" } }}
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
              <Box sx={{ position: "relative", flex: 1, minWidth: 0 }}>
                {(() => {
                  const mMatch = textInput.match(/(?:^|\s)@([A-Za-z0-9_]*)$/);
                  if (!mMatch || !activeRoom?.members?.length) return null;
                  const q = mMatch[1].toLowerCase();
                  const candidates = activeRoom.members.filter(
                    (m) => m.id !== me.id && m.name.toLowerCase().includes(q)
                  );
                  if (!candidates.length) return null;
                  return (
                    <Paper
                      sx={{
                        position: "absolute",
                        bottom: "100%",
                        left: 0,
                        mb: 1,
                        minWidth: 220,
                        maxHeight: 180,
                        overflowY: "auto",
                        bgcolor: "var(--pager-surface)",
                        color: "var(--pager-text)",
                        border: "1px solid var(--pager-border)",
                        borderRadius: 2,
                        zIndex: 20,
                        boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
                      }}
                    >
                      {candidates.map((m) => (
                        <MenuItem
                          key={m.id}
                          onClick={() => {
                            const replaced = textInput.replace(/@([A-Za-z0-9_]*)$/, `@${m.name.replace(/\s+/g, "_")} `);
                            setTextInput(replaced);
                          }}
                          sx={{ fontSize: "0.875rem", "&:hover": { bgcolor: "var(--pager-surface)" } }}
                        >
                          <Avatar src={m.avatar ? getMediaFullUrl(m.avatar) : undefined} sx={{ width: 24, height: 24, mr: 1.25, fontSize: "0.75rem", bgcolor: "var(--pager-accent)", color: "var(--pager-surface-raised)" }}>
                            {m.name[0]?.toUpperCase()}
                          </Avatar>
                          {m.name}
                        </MenuItem>
                      ))}
                    </Paper>
                  );
                })()}
                <TextField
                  size="small"
                  fullWidth
                  placeholder="Message..."
                  autoComplete="off"
                  inputProps={{
                    name: "pager-chat-message",
                    autoComplete: "off",
                    autoCorrect: "on",
                    spellCheck: true,
                  }}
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
                  sx={{ bgcolor: "var(--pager-border)", borderRadius: 2, input: { color: "var(--pager-text)" } }}
                />
              </Box>
              {!textInput.trim() && !pendingFile ? (
                <IconButton aria-label={recording ? "Stop recording" : "Record voice message"} sx={{ minWidth: 44, minHeight: 44 }} color={recording ? "error" : "inherit"} onClick={toggleVoiceRecording}>
                  {recording ? <StopIcon /> : <MicIcon />}
                </IconButton>
              ) : (
                <IconButton aria-label="Send message" sx={{ color: "var(--pager-accent)", minWidth: 44, minHeight: 44 }} onClick={handleSendMessage}>
                  <SendIcon />
                </IconButton>
              )}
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
        {msgMenuAnchor?.msg.media && (
          <MenuItem
            onClick={() => {
              const m = msgMenuAnchor.msg.media!;
              setMsgMenuAnchor(null);
              downloadMediaFile(m.url, m.originalName);
            }}
          >
            Download
          </MenuItem>
        )}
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
        {msgMenuAnchor?.msg.media && (
          <MenuItem
            onClick={() => {
              const m = msgMenuAnchor.msg.media!;
              setMsgMenuAnchor(null);
              downloadMediaFile(m.url, m.originalName);
            }}
          >
            Download
          </MenuItem>
        )}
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

      {/* Combined Dark-Themed Join / Create Room Dialog */}
      <Dialog
        open={createRoomOpen || joinRoomOpen}
        onClose={() => {
          setCreateRoomOpen(false);
          setJoinRoomOpen(false);
        }}
        fullWidth
        maxWidth="xs"
        PaperProps={{
          sx: {
            bgcolor: "var(--pager-surface-raised)",
            color: "var(--pager-text)",
            border: "1px solid var(--pager-border)",
            borderRadius: 3,
            maxWidth: "calc(100vw - 24px)",
          },
        }}
      >
        <DialogTitle sx={{ fontWeight: "bold", pb: 1 }}>
          {roomModalTab === "join" || joinRoomOpen ? "Join Room" : "Create Room"}
        </DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
          <Box sx={{ display: "flex", bgcolor: "var(--pager-surface)", p: 0.5, borderRadius: 2, gap: 0.5 }}>
            <Button
              fullWidth
              size="small"
              onClick={() => {
                setRoomModalTab("join");
                setJoinRoomOpen(true);
                setCreateRoomOpen(false);
              }}
              sx={{
                borderRadius: 1.5,
                textTransform: "none",
                bgcolor: roomModalTab === "join" || joinRoomOpen ? "var(--pager-accent)" : "transparent",
                color: roomModalTab === "join" || joinRoomOpen ? "var(--pager-surface-raised)" : "var(--pager-muted)",
                fontWeight: roomModalTab === "join" || joinRoomOpen ? 700 : 500,
              }}
            >
              Join by Code
            </Button>
            <Button
              fullWidth
              size="small"
              onClick={() => {
                setRoomModalTab("create");
                setJoinRoomOpen(false);
                setCreateRoomOpen(true);
              }}
              sx={{
                borderRadius: 1.5,
                textTransform: "none",
                bgcolor: roomModalTab === "create" && !joinRoomOpen ? "var(--pager-accent)" : "transparent",
                color: roomModalTab === "create" && !joinRoomOpen ? "var(--pager-surface-raised)" : "var(--pager-muted)",
                fontWeight: roomModalTab === "create" && !joinRoomOpen ? 700 : 500,
              }}
            >
              Create Room
            </Button>
          </Box>

          {roomModalTab === "join" || joinRoomOpen ? (
            <>
              <TextField
                label="Room Code"
                size="small"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleJoinRoom();
                  }
                }}
                fullWidth
                sx={{ bgcolor: "var(--pager-surface)", borderRadius: 2, "& fieldset": { borderColor: "var(--pager-border)" }, input: { color: "var(--pager-text)", fontFamily: "var(--font-code), monospace" }, label: { color: "var(--pager-muted)" } }}
              />
              <TextField
                label="Password (if required)"
                size="small"
                type="password"
                value={joinPassword}
                onChange={(e) => setJoinPassword(e.target.value)}
                    fullWidth
                    sx={{ bgcolor: "var(--pager-surface)", borderRadius: 2, "& fieldset": { borderColor: "var(--pager-border)" }, input: { color: "var(--pager-text)" }, label: { color: "var(--pager-muted)" } }}
                  />
            </>
          ) : (
            <>
              <Box role="group" aria-label="Room type" sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" }, gap: 1 }}>
                {([
                  { value: "guest_room", label: "Shareable Guest Room", detail: "Join with a secure code" },
                  ...(me?.type !== "guest" ? [{ value: "group", label: "Group Chat", detail: "Chat with your group" }] : []),
                  { value: "direct", label: "1-on-1 Direct Chat", detail: "Message one person" },
                ] as const).map((option) => (
                  <Button
                    key={option.value}
                    type="button"
                    aria-pressed={newRoomType === option.value}
                    onClick={() => setNewRoomType(option.value as "group" | "direct" | "guest_room")}
                    sx={{ display: "flex", flexDirection: "column", alignItems: "flex-start", minWidth: 0, px: 1.5, py: 1, textAlign: "left", textTransform: "none", border: "1px solid", borderColor: newRoomType === option.value ? "var(--pager-accent)" : "var(--pager-border)", bgcolor: "var(--pager-surface)", color: "var(--pager-text)", "&:hover": { bgcolor: "var(--pager-border)" } }}
                  >
                    <Box component="span" sx={{ fontWeight: 700, lineHeight: 1.3 }}>{option.label}</Box>
                    <Box component="span" sx={{ color: "var(--pager-muted)", fontSize: "0.75rem", lineHeight: 1.3 }}>{option.detail}</Box>
                  </Button>
                ))}
              </Box>
              {newRoomType === "direct" ? (
                <TextField
                  label="Guest Code or Phone Number"
                  size="small"
                  value={directTarget}
                  onChange={(e) => setDirectTarget(e.target.value)}
                  placeholder="e.g. 3323 or +919876543210"
                  fullWidth
                  sx={{ bgcolor: "var(--pager-surface)", borderRadius: 2, "& fieldset": { borderColor: "var(--pager-border)" }, input: { color: "var(--pager-text)" }, label: { color: "var(--pager-muted)" } }}
                />
              ) : (
                <>
                  <TextField
                    label="Room Name"
                    size="small"
                    value={newRoomName}
                    onChange={(e) => setNewRoomName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleCreateRoom();
                      }
                    }}
                    fullWidth
                    sx={{ bgcolor: "var(--pager-surface)", borderRadius: 2, "& fieldset": { borderColor: "var(--pager-border)" }, input: { color: "var(--pager-text)" }, label: { color: "var(--pager-muted)" } }}
                  />
                  <TextField
                    label="Optional Password"
                    size="small"
                    type="password"
                    value={newRoomPassword}
                    onChange={(e) => setNewRoomPassword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleCreateRoom();
                      }
                    }}
                    fullWidth
                    sx={{ bgcolor: "var(--pager-surface)", borderRadius: 2, "& fieldset": { borderColor: "var(--pager-border)" }, input: { color: "var(--pager-text)" }, label: { color: "var(--pager-muted)" } }}
                  />
                </>
              )}
            </>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={() => {
              setCreateRoomOpen(false);
              setJoinRoomOpen(false);
            }}
            sx={{ color: "var(--pager-muted)", textTransform: "none" }}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={async () => {
              if (roomModalTab === "join" || joinRoomOpen) {
                await handleJoinRoom();
              } else if (newRoomType === "direct") {
                if (!directTarget.trim()) return;
                try {
                  const room = await chatFetch<ChatRoom>(
                    "/rooms/direct",
                    { method: "POST", body: JSON.stringify({ codeOrPhone: directTarget.trim() }) },
                    token
                  );
                  const dmKey = await deriveKeyFromCode(room.id);
                  saveRoomKey(room.id, dmKey);
                  setCreateRoomOpen(false);
                  setJoinRoomOpen(false);
                  setDirectTarget("");
                  const updatedRooms = await chatFetch<ChatRoom[]>("/rooms", {}, token);
                  setRooms(updatedRooms);
                  setActiveRoomId(room.id);
                } catch (err) {
                  setToast(err instanceof Error ? err.message : "User not found");
                }
              } else {
                await handleCreateRoom();
              }
            }}
            sx={{ bgcolor: "var(--pager-accent)", color: "var(--pager-surface-raised)", fontWeight: 700, textTransform: "none", borderRadius: 2, "&:hover": { bgcolor: "#78e3c5" } }}
          >
            {roomModalTab === "join" || joinRoomOpen ? "Join" : newRoomType === "direct" ? "Start Chat" : "Create"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Room Info & Settings Dialog */}
      <Dialog
        open={roomInfoOpen}
        onClose={() => setRoomInfoOpen(false)}
        fullWidth
        maxWidth="xs"
        PaperProps={{
          sx: {
            bgcolor: "var(--pager-surface-raised)",
            color: "var(--pager-text)",
            border: "1px solid var(--pager-border)",
            borderRadius: 3,
          },
        }}
      >
        <DialogTitle sx={{ fontWeight: 700, borderBottom: "1px solid var(--pager-border)", pb: 1.5 }}>
          Room Settings
        </DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: "16px !important" }}>
          {activeRoom && activeRoom.type !== "direct" && activeRoom.adminIds?.includes(me.id) && (
            <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
              <TextField
                label="Group Name"
                size="small"
                fullWidth
                value={renameRoomName}
                onChange={(e) => setRenameRoomName(e.target.value)}
                onKeyDown={async (e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  if (!renameRoomName.trim() || renameRoomName.trim() === activeRoom.name) return;
                  try {
                    await chatFetch(
                      `/rooms/${activeRoom.id}`,
                      { method: "PUT", body: JSON.stringify({ name: renameRoomName.trim() }) },
                      token
                    );
                    await refreshRooms();
                    setToast("Group renamed");
                  } catch (err) {
                    setToast(err instanceof Error ? err.message : "Failed to rename group");
                  }
                }}
                placeholder={activeRoom.name}
                sx={{
                  "& .MuiOutlinedInput-root": {
                    bgcolor: "var(--pager-surface)",
                    color: "var(--pager-text)",
                    "& fieldset": { borderColor: "var(--pager-border)" },
                    "&:hover fieldset": { borderColor: "var(--pager-accent)" },
                    "&.Mui-focused fieldset": { borderColor: "var(--pager-accent)" },
                  },
                  "& .MuiInputLabel-root": { color: "var(--pager-muted)" },
                  "& .MuiInputLabel-root.Mui-focused": { color: "var(--pager-accent)" },
                }}
              />
              <Button
                variant="contained"
                size="small"
                disabled={!renameRoomName.trim() || renameRoomName.trim() === activeRoom.name}
                sx={{
                  bgcolor: "var(--pager-accent)",
                  color: "var(--pager-surface-raised)",
                  fontWeight: 700,
                  textTransform: "none",
                  "&:hover": { bgcolor: "#78e3c5" },
                  "&.Mui-disabled": { bgcolor: "var(--pager-surface)", color: "var(--pager-muted)" },
                }}
                onClick={async () => {
                  try {
                    await chatFetch(
                      `/rooms/${activeRoom.id}`,
                      { method: "PUT", body: JSON.stringify({ name: renameRoomName.trim() }) },
                      token
                    );
                    await refreshRooms();
                    setToast("Group renamed");
                  } catch (err) {
                    setToast(err instanceof Error ? err.message : "Failed to rename group");
                  }
                }}
              >
                Save
              </Button>
            </Box>
          )}
          {activeRoom?.code && (
            <Typography variant="body2">
              Join Code: <strong>{activeRoom.code}</strong> (expires in 24h)
            </Typography>
          )}
          <Typography variant="subtitle2" color="var(--pager-muted)">
            Disappearing Messages
          </Typography>
          <Select
            size="small"
            value={activeRoom?.disappearingTimer || "off"}
            MenuProps={{
              PaperProps: {
                sx: { bgcolor: "var(--pager-surface)", color: "var(--pager-text)", border: "1px solid var(--pager-border)" },
              },
            }}
            sx={{
              bgcolor: "var(--pager-surface)",
              color: "var(--pager-text)",
              "& .MuiOutlinedInput-notchedOutline": { borderColor: "var(--pager-border)" },
              "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: "var(--pager-accent)" },
              "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: "var(--pager-accent)" },
              "& .MuiSvgIcon-root": { color: "var(--pager-muted)" },
            }}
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
          <Divider sx={{ borderColor: "var(--pager-border)" }} />
          <Typography variant="subtitle2" color="var(--pager-muted)">
            Members ({activeRoom?.members?.length || 0})
          </Typography>
          {activeRoom?.members?.map((m) => (
            <Box key={m.id} sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <Typography variant="body2">
                {m.name} {m.online ? "🟢" : ""}
              </Typography>
              {m.id !== me.id && (
                <Box sx={{ display: "flex", gap: 0.5 }}>
                  {activeRoom?.adminIds?.includes(me.id) && activeRoom.type !== "direct" && (
                    <Button
                      size="small"
                      color="warning"
                      onClick={async () => {
                        try {
                          await chatFetch(
                            `/rooms/${activeRoom.id}/members`,
                            { method: "POST", body: JSON.stringify({ targetUserId: m.id, action: "remove" }) },
                            token
                          );
                          await refreshRooms();
                          setToast(`Removed ${m.name}`);
                        } catch (err) {
                          setToast(err instanceof Error ? err.message : "Failed to remove member");
                        }
                      }}
                    >
                      Remove
                    </Button>
                  )}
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
                </Box>
              )}
            </Box>
          ))}
        </DialogContent>
        <DialogActions sx={{ justifyContent: "space-between", px: 3, pb: 2, pt: 1.5, borderTop: "1px solid var(--pager-border)" }}>
          <Box sx={{ display: "flex", gap: 1 }}>
            {activeRoom && (
              <Button
                sx={{ color: "var(--pager-muted)", textTransform: "none", fontWeight: 600 }}
                onClick={async () => {
                  try {
                    await chatFetch(`/rooms/${activeRoom.id}/clear`, { method: "POST", body: "{}" }, token);
                    setMessages([]);
                    setRoomInfoOpen(false);
                    await refreshRooms();
                    setToast("Chat cleared");
                  } catch (err) {
                    setToast(err instanceof Error ? err.message : "Failed to clear chat");
                  }
                }}
              >
                Clear Chat
              </Button>
            )}
            {activeRoom && !(activeRoom.type === "direct" && activeRoom.memberIds.length === 1) && (
              <Button
                sx={{ color: "#f15c6d", textTransform: "none", fontWeight: 600 }}
                onClick={async () => {
                  try {
                    await chatFetch(`/rooms/${activeRoom.id}/leave`, { method: "POST", body: "{}" }, token);
                    setRoomInfoOpen(false);
                    setActiveRoomId(null);
                    await refreshRooms();
                    setToast(`Left ${activeRoom.name}`);
                  } catch (err) {
                    setToast(err instanceof Error ? err.message : "Failed to leave group");
                  }
                }}
              >
                Leave Group
              </Button>
            )}
          </Box>
          <Button onClick={() => setRoomInfoOpen(false)} sx={{ color: "var(--pager-muted)", textTransform: "none" }}>
            Close
          </Button>
        </DialogActions>
      </Dialog>

      {/* Full-size Media Viewer */}
      <Dialog
        open={Boolean(viewerMedia)}
        onClose={() => setViewerMedia(null)}
        fullScreen
        PaperProps={{
          sx: {
            bgcolor: "rgba(11, 20, 26, 0.96)",
            color: "var(--pager-text)",
          },
        }}
      >
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", px: 3, py: 1.5 }}>
          <Typography variant="body2" noWrap sx={{ maxWidth: 420, color: "var(--pager-text)" }}>
            {viewerMedia?.originalName || "Image"}
          </Typography>
          <Box sx={{ display: "flex", gap: 1 }}>
            {viewerMedia && (
              <IconButton
                size="small"
                onClick={() => downloadMediaFile(viewerMedia.url, viewerMedia.originalName)}
                sx={{ color: "var(--pager-text)", bgcolor: "var(--pager-surface)", "&:hover": { bgcolor: "var(--pager-border)" } }}
              >
                <DownloadIcon fontSize="small" />
              </IconButton>
            )}
            <IconButton
              size="small"
              onClick={() => setViewerMedia(null)}
              sx={{ color: "var(--pager-text)", bgcolor: "var(--pager-surface)", "&:hover": { bgcolor: "var(--pager-border)" } }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>
        </Box>
        <DialogContent
          onClick={() => setViewerMedia(null)}
          sx={{ p: 2, display: "flex", alignItems: "center", justifyContent: "center", bgcolor: "transparent" }}
        >
          {viewerMedia?.kind === "image" && (
            <img
              src={getMediaFullUrl(viewerMedia.url)}
              alt={viewerMedia.originalName}
              onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: "92vw", maxHeight: "88vh", objectFit: "contain", borderRadius: 4 }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Code Message Modal (Part A) */}
      <Dialog
        open={codeModalOpen}
        onClose={() => setCodeModalOpen(false)}
        fullWidth
        maxWidth="md"
        PaperProps={{
          sx: {
            bgcolor: "var(--pager-surface-raised)",
            color: "var(--pager-text)",
            border: "1px solid var(--pager-border)",
            borderRadius: 3,
          },
        }}
      >
        <DialogTitle sx={{ fontWeight: 700, borderBottom: "1px solid var(--pager-border)", pb: 1.5 }}>
          Send Code Message
        </DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: "16px !important" }}>
          <Box sx={{ display: "flex", gap: 2, flexWrap: { xs: "wrap", sm: "nowrap" } }}>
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
              sx={{
                "& .MuiOutlinedInput-root": {
                  bgcolor: "var(--pager-surface)",
                  color: "var(--pager-text)",
                  "& fieldset": { borderColor: "var(--pager-border)" },
                  "&:hover fieldset": { borderColor: "var(--pager-accent)" },
                  "&.Mui-focused fieldset": { borderColor: "var(--pager-accent)" },
                },
                "& .MuiInputLabel-root": { color: "var(--pager-muted)" },
                "& .MuiInputLabel-root.Mui-focused": { color: "var(--pager-accent)" },
              }}
            />
            <Select
              size="small"
              value={codeLanguage}
              onChange={(e) => {
                setCodeLanguage(e.target.value);
                setCodeLangOverride(true);
              }}
              MenuProps={{
                PaperProps: {
                  sx: {
                    bgcolor: "var(--pager-surface)",
                    color: "var(--pager-text)",
                    border: "1px solid var(--pager-border)",
                    maxHeight: 300,
                  },
                },
              }}
              sx={{
                minWidth: { xs: "100%", sm: 160 },
                bgcolor: "var(--pager-surface)",
                color: "var(--pager-text)",
                "& .MuiOutlinedInput-notchedOutline": { borderColor: "var(--pager-border)" },
                "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: "var(--pager-accent)" },
                "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: "var(--pager-accent)" },
                "& .MuiSvgIcon-root": { color: "var(--pager-muted)" },
              }}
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
              fontFamily: "var(--font-code), monospace",
              fontSize: 13,
              whiteSpace: "pre",
              overflowX: "auto",
              padding: 12,
              backgroundColor: "var(--pager-bg)",
              color: "var(--pager-text)",
              border: "1px solid #30363d",
              borderRadius: 6,
              tabSize: 2,
            }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, pt: 1, borderTop: "1px solid var(--pager-border)" }}>
          <Button onClick={() => setCodeModalOpen(false)} sx={{ color: "var(--pager-muted)", textTransform: "none" }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            sx={{
              bgcolor: "var(--pager-accent)",
              color: "var(--pager-surface-raised)",
              fontWeight: 700,
              textTransform: "none",
              "&:hover": { bgcolor: "#78e3c5" },
            }}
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

      {/* WhatsApp-style Left Profile Drawer */}
      <Drawer
        anchor="left"
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        PaperProps={{
          sx: {
            width: { xs: "100%", md: 360 },
            bgcolor: "var(--pager-surface-raised)",
            color: "var(--pager-text)",
            borderRight: "1px solid var(--pager-border)",
          },
        }}
      >
        <Box sx={{ p: 2, bgcolor: "var(--pager-surface)", display: "flex", alignItems: "center", gap: 2 }}>
          <IconButton color="inherit" onClick={() => setProfileOpen(false)}>
            <ArrowBackIcon />
          </IconButton>
          <Typography variant="h6" fontWeight="bold">
            Profile
          </Typography>
        </Box>

        <Box sx={{ p: 3, display: "flex", flexDirection: "column", gap: 2.5, overflowY: "auto", flex: 1 }}>
          {/* Centered Large DP with Hover Camera Overlay */}
          <Box sx={{ display: "flex", justifyContent: "center", my: 1 }}>
            <Box
              component="label"
              sx={{
                position: "relative",
                width: 140,
                height: 140,
                borderRadius: "50%",
                overflow: "hidden",
                cursor: "pointer",
                border: "3px solid var(--pager-accent)",
                "&:hover .dp-overlay": { opacity: 1 },
              }}
            >
              <Avatar
                src={profileAvatar ? getMediaFullUrl(profileAvatar) : undefined}
                sx={{ width: "100%", height: "100%", fontSize: "3rem", bgcolor: "var(--pager-surface)" }}
              >
                {profileName[0]?.toUpperCase()}
              </Avatar>
              <Box
                className="dp-overlay"
                sx={{
                  position: "absolute",
                  inset: 0,
                  bgcolor: "rgba(11, 20, 26, 0.7)",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: 0,
                  transition: "opacity 0.2s",
                }}
              >
                <Typography variant="caption" fontWeight="bold" color="var(--pager-text)" textAlign="center" px={1}>
                  CHANGE PROFILE PHOTO
                </Typography>
              </Box>
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const form = new FormData();
                    form.append("file", file);
                    const uploaded = await chatFetch<MediaAttachment>("/media/upload", { method: "POST", body: form }, token);
                    setProfileAvatar(uploaded.url);
                  } catch (err) {
                    setToast(err instanceof Error ? err.message : "Failed to upload DP");
                  }
                }}
              />
            </Box>
          </Box>
          {profileAvatar && (
            <Box sx={{ display: "flex", justifyContent: "center", mt: -1 }}>
              <Button
                size="small"
                startIcon={<DeleteIcon fontSize="small" />}
                onClick={() => setProfileAvatar("")}
                sx={{
                  color: "#f15c6d",
                  textTransform: "none",
                  fontSize: "0.75rem",
                  "&:hover": { bgcolor: "rgba(241, 92, 109, 0.1)" },
                }}
              >
                Remove DP
              </Button>
            </Box>
          )}

          <TextField
            label="Your Name"
            size="small"
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
            fullWidth
            sx={{ bgcolor: "var(--pager-surface)", borderRadius: 2, "& fieldset": { borderColor: "var(--pager-border)" }, input: { color: "var(--pager-text)" }, label: { color: "var(--pager-accent)" } }}
          />
          <TextField
            label="About"
            size="small"
            value={profileAbout}
            onChange={(e) => setProfileAbout(e.target.value)}
            fullWidth
            sx={{ bgcolor: "var(--pager-surface)", borderRadius: 2, "& fieldset": { borderColor: "var(--pager-border)" }, input: { color: "var(--pager-text)" }, label: { color: "var(--pager-accent)" } }}
          />

          <Button
            variant="contained"
            fullWidth
            sx={{ bgcolor: "var(--pager-accent)", color: "var(--pager-surface-raised)", fontWeight: 700, textTransform: "none", borderRadius: 2, "&:hover": { bgcolor: "#78e3c5" } }}
            onClick={async () => {
              try {
                const updated = await chatFetch<ChatUser>(
                  "/me",
                  {
                    method: "PUT",
                    body: JSON.stringify({ name: profileName, about: profileAbout, avatar: profileAvatar }),
                  },
                  token
                );
                setMe(updated);
                setToast("Profile updated");
              } catch (err) {
                setToast(err instanceof Error ? err.message : "Failed to update profile");
              }
            }}
          >
            Save Profile
          </Button>

          {me.type === "guest" && me.guestRecoveryCode && (
            <Box sx={{ p: 1.5, bgcolor: "var(--pager-surface)", borderRadius: 2 }}>
              <Typography variant="caption" color="var(--pager-muted)">
                Guest Recovery Code (15 days): <strong style={{ color: "var(--pager-accent)" }}>{me.guestRecoveryCode}</strong>
              </Typography>
            </Box>
          )}
        </Box>
      </Drawer>

      {/* Small Avatar Dropdown Menu */}
      <Menu
        open={Boolean(avatarMenuAnchor)}
        anchorEl={avatarMenuAnchor}
        onClose={() => setAvatarMenuAnchor(null)}
        PaperProps={{
          sx: {
            bgcolor: "var(--pager-surface)",
            color: "var(--pager-text)",
            border: "1px solid var(--pager-border)",
            borderRadius: 2,
            minWidth: 210,
            py: 0.5,
            boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
            "& .MuiMenuItem-root": {
              fontSize: "0.875rem",
              py: 1,
              px: 2,
              gap: 0.5,
              "&:hover": { bgcolor: "var(--pager-surface)" },
            },
          },
        }}
      >
        <MenuItem
          onClick={() => {
            setAvatarMenuAnchor(null);
            setProfileName(me.name);
            setProfileAbout(me.about || "");
            setProfileAvatar(me.avatar || "");
            setProfileOpen(true);
          }}
        >
          <ListItemIcon sx={{ color: "var(--pager-muted)", minWidth: 32 }}>
            <PersonIcon fontSize="small" />
          </ListItemIcon>
          Profile (DP &amp; About)
        </MenuItem>
        <MenuItem component={Link} href="/chat/code" onClick={() => setAvatarMenuAnchor(null)}>
          <ListItemIcon sx={{ color: "var(--pager-muted)", minWidth: 32 }}>
            <CodeIcon fontSize="small" />
          </ListItemIcon>
          Code Space
        </MenuItem>
        <MenuItem
          onClick={() => {
            setAvatarMenuAnchor(null);
            setCreateRoomOpen(true);
          }}
        >
          <ListItemIcon sx={{ color: "var(--pager-muted)", minWidth: 32 }}>
            <AddIcon fontSize="small" />
          </ListItemIcon>
          New Room
        </MenuItem>
        <MenuItem
          onClick={() => {
            setAvatarMenuAnchor(null);
            setJoinRoomOpen(true);
          }}
        >
          <ListItemIcon sx={{ color: "var(--pager-muted)", minWidth: 32 }}>
            <GroupAddIcon fontSize="small" />
          </ListItemIcon>
          Join Room
        </MenuItem>
        <MenuItem
          onClick={() => {
            setNotifAnchor(avatarMenuAnchor);
            setAvatarMenuAnchor(null);
          }}
        >
          <ListItemIcon sx={{ color: "var(--pager-muted)", minWidth: 32 }}>
            <NotificationsIcon fontSize="small" />
          </ListItemIcon>
          Notifications
        </MenuItem>
        <Divider sx={{ borderColor: "var(--pager-border)", my: 0.5 }} />
        <MenuItem
          sx={{ color: "#f15c6d" }}
          onClick={async () => {
            if (token) {
              try { await disableWebPush(token); } catch { /* Finish logout even if push cleanup fails. */ }
            }
            setWebPushEnabled(false);
            localStorage.removeItem("easytools_chat_token");
            setAvatarMenuAnchor(null);
            setToken(null);
            setMe(null);
            setActiveRoomId(null);
            setRooms([]);
            setMessages([]);
          }}
        >
          <ListItemIcon sx={{ color: "#f15c6d", minWidth: 32 }}>
            <LogoutIcon fontSize="small" />
          </ListItemIcon>
          Logout
        </MenuItem>
      </Menu>

      {/* Notification Settings Popover */}
      <Popover
        open={Boolean(notifAnchor)}
        anchorEl={notifAnchor}
        onClose={() => setNotifAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        PaperProps={{ sx: { bgcolor: "var(--pager-surface-raised)", color: "var(--pager-text)", border: "1px solid var(--pager-border)", p: 2, width: 260 } }}
      >
        <Typography variant="subtitle2" fontWeight="bold" gutterBottom>
          Notifications
        </Typography>
        <Typography variant="caption" color="var(--pager-muted)" sx={{ display: "block", mb: 1.5 }}>
          Browser permission: <strong>{notifPermission}</strong>
        </Typography>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
          {pushSupported && <Button
            size="small"
            variant={webPushEnabled ? "contained" : "outlined"}
            onClick={async () => {
              if (!token) return;
              try {
                if (webPushEnabled) await disableWebPush(token);
                else await enableWebPush(token);
                setWebPushEnabled(!webPushEnabled);
                setNotifPermission(Notification.permission);
                setToast(webPushEnabled ? "Background alerts off" : "Background alerts on");
              } catch (error) {
                setToast(error instanceof Error ? error.message : "Could not update background alerts");
              }
            }}
            sx={{ textTransform: "none", borderColor: "var(--pager-border)", color: "var(--pager-text)" }}
          >
            Background alerts: {webPushEnabled ? "On" : "Off"}
          </Button>}
          <Button
            size="small"
            variant={notifEnabled ? "contained" : "outlined"}
            onClick={() => setNotifEnabled((p) => !p)}
            sx={{
              textTransform: "none",
              fontWeight: 700,
              borderColor: "var(--pager-border)",
              bgcolor: notifEnabled ? "var(--pager-accent)" : "transparent",
              color: notifEnabled ? "var(--pager-surface-raised)" : "var(--pager-text)",
              "&:hover": { bgcolor: notifEnabled ? "#78e3c5" : "var(--pager-border)" },
            }}
          >
            Desktop Popups: {notifEnabled ? "On" : "Off"}
          </Button>
          <Button
            size="small"
            variant={soundEnabled ? "contained" : "outlined"}
            onClick={() => setSoundEnabled((p) => !p)}
            sx={{
              textTransform: "none",
              fontWeight: 700,
              borderColor: "var(--pager-border)",
              bgcolor: soundEnabled ? "var(--pager-accent)" : "transparent",
              color: soundEnabled ? "var(--pager-surface-raised)" : "var(--pager-text)",
              "&:hover": { bgcolor: soundEnabled ? "#78e3c5" : "var(--pager-border)" },
            }}
          >
            Sound Chime: {soundEnabled ? "On" : "Off"}
          </Button>
          {notifPermission === "default" && (
            <Button
              size="small"
              variant="outlined"
              onClick={() => {
                if ("Notification" in window) {
                  Notification.requestPermission()
                    .then((p) => {
                      setNotifPermission(p);
                      setToast(`Notification permission: ${p}`);
                    })
                    .catch(() => setToast("Notification request blocked by browser"));
                }
              }}
              sx={{ textTransform: "none", borderColor: "var(--pager-accent)", color: "var(--pager-accent)" }}
            >
              Request Permission
            </Button>
          )}
          {notifPermission === "denied" && (
            <Typography variant="caption" color="var(--pager-muted)" sx={{ mt: 0.5 }}>
              Desktop popups are blocked by your browser (sound still works). Allow Notifications in your address bar site settings on localhost or HTTPS.
            </Typography>
          )}
        </Box>
      </Popover>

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
