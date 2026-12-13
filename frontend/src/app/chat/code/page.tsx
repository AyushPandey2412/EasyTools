"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { io, type Socket } from "socket.io-client";
import "highlight.js/styles/github-dark.css";
import {
  Alert,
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
  MenuItem,
  Select,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import FolderIcon from "@mui/icons-material/Folder";
import InsertDriveFileIcon from "@mui/icons-material/InsertDriveFile";
import AddIcon from "@mui/icons-material/Add";
import CreateNewFolderIcon from "@mui/icons-material/CreateNewFolder";
import SaveIcon from "@mui/icons-material/Save";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";
import SendIcon from "@mui/icons-material/Send";
import HistoryIcon from "@mui/icons-material/History";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import VisibilityIcon from "@mui/icons-material/Visibility";
import ArchiveIcon from "@mui/icons-material/Archive";
import MenuIcon from "@mui/icons-material/Menu";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import PeopleIcon from "@mui/icons-material/People";
import ShareIcon from "@mui/icons-material/Share";
import GroupAddIcon from "@mui/icons-material/GroupAdd";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { chatFetch } from "@/features/chat/api";
import { PagerLoadingScreen, PagerLoginScreen } from "@/components/chat/PagerLoginScreen";
import { PagerLogo } from "@/components/chat/PagerLogo";
import { useVisibleViewport } from "@/features/chat/useVisibleViewport";
import {
  detectLanguage,
  downloadTextFile,
  getTextStats,
  highlightLineHtml,
  SUPPORTED_LANGUAGES,
} from "@/features/chat/codeUtils";

type CodeRole = "owner" | "editor" | "viewer";
type CodeNodeKind = "code" | "prompt" | "note";

interface CodeSpace {
  id: string;
  name: string;
  ownerId: string;
  roomId?: string;
  shareCode?: string;
  members: { userId: string; role: CodeRole; name?: string; guestCode?: string }[];
  myRole: CodeRole;
  createdAt: string;
}

interface CodeNode {
  id: string;
  spaceId: string;
  parentId: string | null;
  type: "folder" | "file";
  name: string;
  kind?: CodeNodeKind;
  language?: string;
  content?: string;
  size: number;
  version: number;
  updatedBy: string;
  updatedAt: string;
}

interface CodeVersion {
  id: string;
  nodeId: string;
  version: number;
  content: string;
  by: string;
  byName: string;
  ts: string;
}

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");

const LANG_TO_EXT: Record<string, string> = {
  plaintext: "txt",
  typescript: "ts",
  javascript: "js",
  python: "py",
  sql: "sql",
  json: "json",
  yaml: "yaml",
  html: "html",
  css: "css",
  bash: "sh",
  java: "java",
  go: "go",
  rust: "rs",
  php: "php",
  c: "c",
  cpp: "cpp",
  csharp: "cs",
  ruby: "rb",
  markdown: "md",
};

export default function CodeSpacePage() {
  useVisibleViewport();
  const [token, setToken] = useState<string | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [spaces, setSpaces] = useState<CodeSpace[]>([]);
  const [activeSpaceId, setActiveSpaceId] = useState<string | null>(null);
  const [nodes, setNodes] = useState<CodeNode[]>([]);
  const [activeFileId, setActiveFileId] = useState<string | null>(null);

  // Editor state (exact text, never auto-formatted)
  const [draftContent, setDraftContent] = useState("");
  const [loadedVersion, setLoadedVersion] = useState<number>(1);
  const [dirty, setDirty] = useState(false);
  const [viewMode, setViewMode] = useState<"edit" | "view">("edit");
  const [wrapLines, setWrapLines] = useState(false);
  const [useTabs, setUseTabs] = useState(false);
  const [tabSize, setTabSize] = useState<2 | 4>(2);
  const [autoIndent, setAutoIndent] = useState(true);
  const [cursorPos, setCursorPos] = useState(0);
  const [escPressed, setEscPressed] = useState(false);

  // Search, Presence, History, Conflict, Dialogs
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<CodeNode[] | null>(null);
  const [presenceMsg, setPresenceMsg] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [versions, setVersions] = useState<CodeVersion[]>([]);
  const [previewVersion, setPreviewVersion] = useState<CodeVersion | null>(null);
  const [conflictNode, setConflictNode] = useState<CodeNode | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [mobileEditorSettingsOpen, setMobileEditorSettingsOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Create Space / Node Dialogs
  const [newSpaceOpen, setNewSpaceOpen] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState("");
  const [linkRoomId, setLinkRoomId] = useState<string | undefined>(undefined);
  const [newNodeOpen, setNewNodeOpen] = useState<{ type: "file" | "folder"; parentId: string | null } | null>(null);
  const [newNodeName, setNewNodeName] = useState("");
  const [newNodeKind, setNewNodeKind] = useState<CodeNodeKind>("code");
  const [quickFilename, setQuickFilename] = useState("");
  const [quickKind, setQuickKind] = useState<CodeNodeKind>("code");
  const [quickContent, setQuickContent] = useState("");
  const [membersOpen, setMembersOpen] = useState(false);
  const [memberUserId, setMemberUserId] = useState("");
  const [memberRole, setMemberRole] = useState<CodeRole>("editor");
  const [joinSpaceOpen, setJoinSpaceOpen] = useState(false);
  const [joinSpaceCode, setJoinSpaceCode] = useState("");

  const socketRef = useRef<Socket | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeSpace = useMemo(() => spaces.find((s) => s.id === activeSpaceId) || null, [spaces, activeSpaceId]);
  const activeFile = useMemo(() => nodes.find((n) => n.id === activeFileId && n.type === "file") || null, [nodes, activeFileId]);
  const canEdit = activeSpace?.myRole === "owner" || activeSpace?.myRole === "editor";
  const stats = useMemo(() => getTextStats(draftContent, cursorPos), [draftContent, cursorPos]);

  useEffect(() => {
    const savedToken = localStorage.getItem("easytools_chat_token");
    setAuthChecking(false);
    if (!savedToken) return;
    setToken(savedToken);

    const params = new URLSearchParams(window.location.search);
    const roomId = params.get("roomId") || undefined;
    const spaceCode = params.get("spaceCode") || undefined;
    if (roomId) setLinkRoomId(roomId);
    if (spaceCode) {
      chatFetch<CodeSpace>("/code/spaces/join", { method: "POST", body: JSON.stringify({ code: spaceCode }) }, savedToken)
        .then((joined) => {
          setSpaces((prev) => (prev.some((s) => s.id === joined.id) ? prev : [joined, ...prev]));
          setActiveSpaceId(joined.id);
          setToast(`Joined space "${joined.name}"`);
        })
        .catch(() => {});
    }

    chatFetch<CodeSpace[]>("/code/spaces", {}, savedToken)
      .then((list) => {
        setSpaces(list);
        if (roomId) {
          const linked = list.find((s) => s.roomId === roomId);
          if (linked) setActiveSpaceId(linked.id);
          else setNewSpaceOpen(true);
        } else if (list.length > 0) {
          setActiveSpaceId(list[0].id);
        }
      })
      .catch((err) => setToast(err instanceof Error ? err.message : "Failed to load spaces"));
  }, []);

  const loadNodes = async (spaceId: string, authToken = token) => {
    if (!authToken) return;
    const list = await chatFetch<CodeNode[]>(`/code/spaces/${spaceId}/nodes`, {}, authToken);
    setNodes(list);
    const targetFileId = new URLSearchParams(window.location.search).get("fileId");
    if (targetFileId && list.some((n) => n.id === targetFileId && n.type === "file")) {
      setActiveFileId(targetFileId);
    }
  };

  useEffect(() => {
    if (!activeSpaceId || !token) return;
    loadNodes(activeSpaceId, token);

    const socket = io(API_BASE, { auth: { token } });
    socketRef.current = socket;
    socket.emit("codespace:join", activeSpaceId);

    socket.on("codespace:tree:refresh", ({ spaceId }) => {
      if (spaceId === activeSpaceId) loadNodes(activeSpaceId, token);
    });

    socket.on("codespace:presence:update", ({ spaceId, nodeId, name, mode }) => {
      if (spaceId === activeSpaceId && nodeId === activeFileId) {
        setPresenceMsg(`${name} is ${mode} this file`);
      }
    });

    return () => {
      socket.emit("codespace:leave", activeSpaceId);
      socket.disconnect();
    };
  }, [activeSpaceId, token, activeFileId]);

  const openFile = (node: CodeNode) => {
    if (dirty && !window.confirm("You have unsaved changes. Discard them?")) return;
    setActiveFileId(node.id);
    setDraftContent(node.content ?? "");
    setLoadedVersion(node.version);
    setDirty(false);
    setPresenceMsg(null);
    setMobileDrawerOpen(false);
    if (activeSpaceId) {
      socketRef.current?.emit("codespace:presence", {
        spaceId: activeSpaceId,
        nodeId: node.id,
        mode: canEdit && viewMode === "edit" ? "editing" : "viewing",
      });
    }
  };

  const handleSave = async (forceOverwrite = false) => {
    if (!activeSpaceId || !activeFile || !canEdit) return;
    try {
      const res = await fetch(`${API_BASE}/api/v1/chat/code/spaces/${activeSpaceId}/nodes/${activeFile.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          content: draftContent,
          expectedVersion: forceOverwrite ? undefined : loadedVersion,
        }),
      });
      const json = await res.json();
      if (res.status === 409 && json.conflictNode) {
        setConflictNode(json.conflictNode as CodeNode);
        return;
      }
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Save failed");
      }
      const updated = json.data as CodeNode;
      setNodes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      setLoadedVersion(updated.version);
      setDirty(false);
      setConflictNode(null);
      socketRef.current?.emit("codespace:tree:changed", activeSpaceId);
      setToast("Saved");
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Save failed");
    }
  };

  // Ctrl+S / Cmd+S shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleSave(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    if (e.key === "Escape") {
      setEscPressed(true);
      return;
    }
    if (escPressed && e.key === "Tab") {
      setEscPressed(false);
      return; // Accessibility: allow leaving textarea
    }
    setEscPressed(false);

    if (e.key === "Tab") {
      e.preventDefault();
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const indent = useTabs ? "\t" : " ".repeat(tabSize);

      if (e.shiftKey) {
        const lineStart = draftContent.lastIndexOf("\n", start - 1) + 1;
        const linePrefix = draftContent.slice(lineStart, start);
        let removeLen = 0;
        if (linePrefix.startsWith("\t")) removeLen = 1;
        else {
          const spaces = linePrefix.match(/^ +/)?.[0].length || 0;
          removeLen = Math.min(spaces, tabSize);
        }
        if (removeLen > 0) {
          const next = draftContent.slice(0, lineStart) + draftContent.slice(lineStart + removeLen);
          setDraftContent(next);
          setDirty(true);
          requestAnimationFrame(() => {
            el.selectionStart = el.selectionEnd = Math.max(lineStart, start - removeLen);
          });
        }
      } else {
        const next = draftContent.slice(0, start) + indent + draftContent.slice(end);
        setDraftContent(next);
        setDirty(true);
        requestAnimationFrame(() => {
          el.selectionStart = el.selectionEnd = start + indent.length;
        });
      }
      return;
    }

    if (e.key === "Enter" && autoIndent) {
      e.preventDefault();
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const lineStart = draftContent.lastIndexOf("\n", start - 1) + 1;
      const currentLine = draftContent.slice(lineStart, start);
      const leadingIndent = currentLine.match(/^[ \t]*/)?.[0] || "";
      const eol = draftContent.includes("\r\n") ? "\r\n" : "\n";
      const insert = eol + leadingIndent;
      const next = draftContent.slice(0, start) + insert + draftContent.slice(end);
      setDraftContent(next);
      setDirty(true);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + insert.length;
      });
    }
  };

  const handleDownloadZip = async (folderId?: string) => {
    if (!activeSpaceId || !token) return;
    try {
      const url = `${API_BASE}/api/v1/chat/code/spaces/${activeSpaceId}/zip${folderId ? `?folderId=${folderId}` : ""}`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) {
        const errText = await res.text();
        setToast(`ZIP failed (${res.status}): ${errText}`);
        return;
      }
      const blob = await res.blob();
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = dlUrl;
      a.download = `${activeSpace?.name || "codespace"}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(dlUrl);
    } catch (err) {
      setToast(`ZIP error: ${err instanceof Error ? err.message : "Network error"}`);
    }
  };

  const renderTree = (parentId: string | null = null, depth = 0) => {
    const items = (searchResults ?? nodes).filter((n) => (searchResults ? true : n.parentId === parentId));
    if (searchResults && parentId !== null) return null;

    return items.map((node) => (
      <Box key={node.id}>
        <ListItemButton
          selected={node.id === activeFileId}
          onClick={() => (node.type === "file" ? openFile(node) : null)}
          sx={{ pl: 1.5 + depth * 2, py: 0.5, "&.Mui-selected": { bgcolor: "var(--pager-border)" } }}
        >
          {node.type === "folder" ? (
            <FolderIcon sx={{ fontSize: 18, mr: 1, color: "var(--pager-accent)" }} />
          ) : (
            <InsertDriveFileIcon sx={{ fontSize: 18, mr: 1, color: "var(--pager-muted)" }} />
          )}
          <Typography variant="body2" noWrap sx={{ flex: 1 }}>
            {node.name}
          </Typography>
          {node.type === "folder" && canEdit && (
            <IconButton
              size="small"
              onClick={(e) => {
                e.stopPropagation();
                setNewNodeOpen({ type: "file", parentId: node.id });
              }}
              sx={{ color: "var(--pager-muted)", p: 0.25 }}
            >
              <AddIcon fontSize="small" />
            </IconButton>
          )}
          {canEdit && (
            <IconButton
              size="small"
              onClick={async (e) => {
                e.stopPropagation();
                if (!activeSpaceId) return;
                await chatFetch(`/code/spaces/${activeSpaceId}/nodes/${node.id}`, { method: "DELETE" }, token);
                if (activeFileId === node.id) setActiveFileId(null);
                await loadNodes(activeSpaceId);
                socketRef.current?.emit("codespace:tree:changed", activeSpaceId);
              }}
              sx={{ color: "var(--pager-muted)", p: 0.25 }}
            >
              <DeleteIcon fontSize="small" />
            </IconButton>
          )}
        </ListItemButton>
        {node.type === "folder" && !searchResults && renderTree(node.id, depth + 1)}
      </Box>
    ));
  };

  if (authChecking) {
    return <PagerLoadingScreen label="Loading Code Space..." />;
  }

  if (!token) {
    return (
      <PagerLoginScreen
        onAuthenticated={() => {
          window.location.assign("/chat");
        }}
      />
    );
  }

  const sidebarContent = (
    <Box sx={{ width: { xs: "100vw", md: 290 }, height: "100%", display: "flex", flexDirection: "column", bgcolor: "var(--pager-surface-raised)", color: "var(--pager-text)" }}>
      <Box sx={{ p: 1.5, display: "flex", alignItems: "center", justifyContent: "space-between", bgcolor: "var(--pager-surface)" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <IconButton component={Link} href="/chat" size="small" color="inherit" aria-label="Back to chats">
            <ArrowBackIcon fontSize="small" />
          </IconButton>
          <PagerLogo variant="mark" height={28} />
          <Typography variant="subtitle1" fontWeight="bold">
            Code Space
          </Typography>
        </Box>
        <Box sx={{ display: "flex", gap: 0.5 }}>
          <Tooltip title="Join Space by Code">
            <IconButton size="small" color="inherit" onClick={() => setJoinSpaceOpen(true)}>
              <GroupAddIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="New Space">
            <IconButton size="small" color="inherit" onClick={() => { setLinkRoomId(undefined); setNewSpaceOpen(true); }}>
              <AddIcon />
            </IconButton>
          </Tooltip>
          <IconButton size="small" color="inherit" aria-label="Close explorer" onClick={() => setMobileDrawerOpen(false)} sx={{ display: { xs: "inline-flex", md: "none" } }}>
            <ChevronLeftIcon />
          </IconButton>
        </Box>
      </Box>

      {/* Space Selector */}
      <Box sx={{ p: 1 }}>
        <Select
          size="small"
          fullWidth
          displayEmpty
          value={activeSpaceId || ""}
          renderValue={(val) => {
            if (!val) return <span style={{ color: "var(--pager-muted)" }}>Select or create a space</span>;
            const sp = spaces.find((s) => s.id === val);
            return sp ? `${sp.name} (${sp.myRole})` : val;
          }}
          onChange={(e) => {
            setActiveSpaceId(e.target.value);
            setActiveFileId(null);
            setDirty(false);
            setMobileDrawerOpen(false);
          }}
          MenuProps={{
            PaperProps: {
              sx: { bgcolor: "var(--pager-surface)", color: "var(--pager-text)", border: "1px solid var(--pager-border)" },
            },
          }}
          sx={{ bgcolor: "var(--pager-surface)", color: "var(--pager-text)", "& .MuiSvgIcon-root": { color: "var(--pager-muted)" } }}
        >
          {spaces.map((s) => (
            <MenuItem key={s.id} value={s.id}>
              {s.name} ({s.myRole})
            </MenuItem>
          ))}
        </Select>
      </Box>

      {/* Space Actions & Search */}
      {activeSpace && (
        <Box sx={{ px: 1.5, pb: 1.5, display: "flex", flexDirection: "column", gap: 1.2 }}>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <Typography variant="caption" sx={{ color: "var(--pager-muted)", fontWeight: 700, letterSpacing: 0.8 }}>
              EXPLORER
            </Typography>
            <Box sx={{ display: "flex", gap: 0.5 }}>
              {canEdit && (
                <>
                  <Tooltip title="New File">
                    <IconButton size="small" onClick={() => setNewNodeOpen({ type: "file", parentId: null })} sx={{ color: "var(--pager-text)", bgcolor: "var(--pager-surface)", borderRadius: 1.5, p: 0.5 }}>
                      <AddIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="New Folder">
                    <IconButton size="small" onClick={() => setNewNodeOpen({ type: "folder", parentId: null })} sx={{ color: "var(--pager-text)", bgcolor: "var(--pager-surface)", borderRadius: 1.5, p: 0.5 }}>
                      <CreateNewFolderIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </Tooltip>
                </>
              )}
              <Tooltip title="Download Space ZIP">
                <IconButton size="small" onClick={() => handleDownloadZip()} sx={{ color: "var(--pager-text)", bgcolor: "var(--pager-surface)", borderRadius: 1.5, p: 0.5 }}>
                  <ArchiveIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </Tooltip>
              {activeSpace.shareCode && (
                <Tooltip title={`Share Code: ${activeSpace.shareCode} (Click to copy link)`}>
                  <IconButton
                    size="small"
                    onClick={async () => {
                      const url = `${window.location.origin}/chat/code?spaceCode=${activeSpace.shareCode}`;
                      try {
                        if (navigator.clipboard?.writeText) {
                          await navigator.clipboard.writeText(url);
                        } else {
                          const ta = document.createElement("textarea");
                          ta.value = url;
                          ta.style.position = "fixed";
                          ta.style.opacity = "0";
                          document.body.appendChild(ta);
                          ta.select();
                          document.execCommand("copy");
                          document.body.removeChild(ta);
                        }
                      } catch {
                        // ignore
                      }
                      setToast(`Code: ${activeSpace.shareCode} • Link copied!`);
                    }}
                    sx={{ color: "var(--pager-accent)", bgcolor: "var(--pager-surface)", borderRadius: 1.5, p: 0.5 }}
                  >
                    <ShareIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Tooltip>
              )}
              {activeSpace.myRole === "owner" && (
                <Tooltip title="Manage Members">
                  <IconButton size="small" onClick={() => setMembersOpen(true)} sx={{ color: "var(--pager-text)", bgcolor: "var(--pager-surface)", borderRadius: 1.5, p: 0.5 }}>
                    <PeopleIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Tooltip>
              )}
            </Box>
          </Box>
          <TextField
            size="small"
            placeholder="Search files & content..."
            value={searchQuery}
            onChange={async (e) => {
              const q = e.target.value;
              setSearchQuery(q);
              if (!q.trim()) {
                setSearchResults(null);
              } else {
                const res = await chatFetch<CodeNode[]>(
                  `/code/spaces/${activeSpace.id}/search?q=${encodeURIComponent(q)}`,
                  {},
                  token
                );
                setSearchResults(res);
              }
            }}
            sx={{
              bgcolor: "var(--pager-surface)",
              borderRadius: 2,
              "& fieldset": { borderColor: "var(--pager-border)" },
              input: { color: "var(--pager-text)", fontSize: "0.8rem" },
            }}
          />
        </Box>
      )}

      <Divider sx={{ borderColor: "var(--pager-border)" }} />
      <List dense sx={{ flex: 1, overflowY: "auto" }}>
        {renderTree(null, 0)}
      </List>
    </Box>
  );

  const effectiveLanguage =
    activeFile?.language ||
    (activeFile ? detectLanguage(activeFile.name, draftContent, activeFile.kind) : "plaintext");

  return (
    <Box sx={{ height: { xs: "var(--pager-visible-height, 100dvh)", md: "100dvh" }, position: { xs: "fixed", md: "static" }, inset: { xs: 0, md: "auto" }, top: { xs: "var(--pager-visible-top, 0px)", md: "auto" }, width: "100%", minHeight: 0, display: "flex", bgcolor: "var(--pager-bg)", color: "var(--pager-text)", overflow: "hidden" }}>
      {/* Desktop Sidebar */}
      {!sidebarCollapsed && (
        <Box sx={{ display: { xs: "none", md: "block" }, borderRight: "1px solid var(--pager-border)" }}>{sidebarContent}</Box>
      )}

      {/* Mobile Drawer */}
      <Drawer open={mobileDrawerOpen} onClose={() => setMobileDrawerOpen(false)} sx={{ display: { md: "none" }, "& .MuiDrawer-paper": { width: "100vw", maxWidth: "100vw" } }}>
        {sidebarContent}
      </Drawer>

      {/* Main Editor / Viewer Area */}
      <Box sx={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0 }}>
        {/* Top Bar */}
        <Box sx={{ p: { xs: 0.75, md: 1 }, bgcolor: "var(--pager-surface)", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: { xs: "nowrap", md: "wrap" }, gap: 1 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0, flex: { xs: 1, md: "initial" } }}>
            <IconButton sx={{ display: { md: "none" }, color: "inherit" }} onClick={() => setMobileDrawerOpen(true)}>
              <MenuIcon />
            </IconButton>
            <Tooltip title={sidebarCollapsed ? "Show Sidebar" : "Collapse Sidebar"}>
              <IconButton sx={{ display: { xs: "none", md: "inline-flex" }, color: "inherit" }} onClick={() => setSidebarCollapsed((p) => !p)}>
                {sidebarCollapsed ? <ChevronRightIcon /> : <ChevronLeftIcon />}
              </IconButton>
            </Tooltip>
            {activeFile ? (
              <>
                <Typography variant="subtitle1" fontFamily="var(--font-code), monospace" fontWeight="bold" noWrap sx={{ minWidth: 0, maxWidth: { xs: "100%", md: "none" } }}>
                  {activeFile.name}
                </Typography>
                <Chip size="small" label={dirty ? "Unsaved" : "Saved"} color={dirty ? "warning" : "default"} sx={{ height: 24, display: { xs: "none", sm: "inline-flex" } }} />
                {activeSpace && <Chip size="small" label={`${activeSpace.myRole} access`} sx={{ height: 24, textTransform: "capitalize", display: { xs: "none", md: "inline-flex" } }} />}
                {presenceMsg && <Chip size="small" label={presenceMsg} color="info" sx={{ height: 20, display: { xs: "none", md: "inline-flex" } }} />}
              </>
            ) : (
              <Typography variant="subtitle1" color="var(--pager-muted)">
                Select or create a file
              </Typography>
            )}
          </Box>

          {activeFile && (
            <Box sx={{ display: { xs: "flex", md: "none" }, alignItems: "center", gap: 0.5, flexShrink: 0 }}>
              {canEdit && <IconButton aria-label="Save file" disabled={!dirty} onClick={() => handleSave(false)} sx={{ color: "var(--pager-accent)", width: 40, height: 40 }}><SaveIcon /></IconButton>}
              <IconButton aria-label="File options" onClick={() => setMobileToolsOpen(true)} aria-expanded={mobileToolsOpen} sx={{ color: "var(--pager-text)", width: 40, height: 40 }}><MoreVertIcon /></IconButton>
            </Box>
          )}

          {activeFile && (
            <>
            {mobileToolsOpen && <Box onClick={() => setMobileToolsOpen(false)} sx={{ display: { xs: "block", md: "none" }, position: "absolute", inset: 0, bgcolor: "rgba(0,0,0,.55)", zIndex: 1299 }} />}
            <Box role={mobileToolsOpen ? "dialog" : undefined} aria-label={mobileToolsOpen ? "File options" : undefined} onKeyDown={(event) => { if (event.key === "Escape") setMobileToolsOpen(false); }} sx={{ display: { xs: mobileToolsOpen ? "flex" : "none", md: "flex" }, alignItems: "center", gap: 1, width: { xs: "100%", md: "auto" }, flexWrap: { xs: "wrap", md: "nowrap" }, p: { xs: 2, md: 0 }, position: { xs: "absolute", md: "static" }, bottom: 0, left: 0, right: 0, maxHeight: { xs: "70%", md: "none" }, overflowY: { xs: "auto", md: "visible" }, bgcolor: { xs: "var(--pager-surface)", md: "transparent" }, borderTop: { xs: "1px solid var(--pager-border)", md: "none" }, zIndex: { xs: 1300, md: "auto" }, "& > *": { flexShrink: 0 } }}>
              <Box sx={{ display: { xs: "flex", md: "none" }, alignItems: "center", justifyContent: "space-between", width: "100%", mb: 1 }}><Typography fontWeight={700}>File options · {activeSpace?.myRole} access</Typography><Button onClick={() => setMobileToolsOpen(false)} sx={{ color: "var(--pager-text)", textTransform: "none" }}>Close</Button></Box>
              <Select
                size="small"
                value={activeFile.kind || "code"}
                disabled={!canEdit}
                MenuProps={{
                  PaperProps: { sx: { bgcolor: "var(--pager-surface)", color: "var(--pager-text)", border: "1px solid var(--pager-border)" } },
                }}
                onChange={async (e) => {
                  if (!activeSpaceId) return;
                  const kind = e.target.value as CodeNodeKind;
                  const baseName = activeFile.name.includes(".")
                    ? activeFile.name.slice(0, activeFile.name.lastIndexOf("."))
                    : activeFile.name;
                  const newName =
                    kind === "prompt" || kind === "note"
                      ? `${baseName}.md`
                      : `${baseName}.${LANG_TO_EXT[effectiveLanguage] || "ts"}`;
                  const newLang = kind === "prompt" || kind === "note" ? "plaintext" : effectiveLanguage;
                  const updated = await chatFetch<CodeNode>(
                    `/code/spaces/${activeSpaceId}/nodes/${activeFile.id}`,
                    { method: "PUT", body: JSON.stringify({ kind, name: newName, language: newLang }) },
                    token
                  );
                  setNodes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
                }}
                sx={{
                  color: "var(--pager-text)",
                  bgcolor: "var(--pager-surface-raised)",
                  borderRadius: 1.5,
                  height: 32,
                  fontSize: "0.8rem",
                  "& fieldset": { borderColor: "var(--pager-border)" },
                  "& .MuiSvgIcon-root": { color: "var(--pager-muted)" },
                }}
              >
                <MenuItem value="code">Code</MenuItem>
                <MenuItem value="prompt">Prompt</MenuItem>
                <MenuItem value="note">Note</MenuItem>
              </Select>

              <Select
                size="small"
                value={effectiveLanguage}
                disabled={!canEdit || activeFile.kind === "prompt" || activeFile.kind === "note"}
                MenuProps={{
                  PaperProps: { sx: { bgcolor: "var(--pager-surface)", color: "var(--pager-text)", border: "1px solid var(--pager-border)", maxHeight: 320 } },
                }}
                onChange={async (e) => {
                  if (!activeSpaceId) return;
                  const newLang = e.target.value;
                  const newExt = LANG_TO_EXT[newLang];
                  const baseName = activeFile.name.includes(".")
                    ? activeFile.name.slice(0, activeFile.name.lastIndexOf("."))
                    : activeFile.name;
                  const newName = newExt ? `${baseName}.${newExt}` : activeFile.name;

                  const updated = await chatFetch<CodeNode>(
                    `/code/spaces/${activeSpaceId}/nodes/${activeFile.id}`,
                    { method: "PUT", body: JSON.stringify({ language: newLang, name: newName }) },
                    token
                  );
                  setNodes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
                }}
                sx={{
                  color: "var(--pager-text)",
                  bgcolor: "var(--pager-surface-raised)",
                  borderRadius: 1.5,
                  height: 32,
                  fontSize: "0.8rem",
                  "& fieldset": { borderColor: "var(--pager-border)" },
                  "& .MuiSvgIcon-root": { color: "var(--pager-muted)" },
                }}
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <MenuItem key={l} value={l}>
                    {l}
                  </MenuItem>
                ))}
              </Select>

              <Button
                size="small"
                variant="outlined"
                startIcon={viewMode === "edit" ? <VisibilityIcon /> : <EditIcon />}
                onClick={() => setViewMode((m) => (m === "edit" ? "view" : "edit"))}
                sx={{
                  borderColor: "var(--pager-border)",
                  color: "var(--pager-text)",
                  textTransform: "none",
                  borderRadius: 1.5,
                  "&:hover": { borderColor: "var(--pager-accent)", color: "var(--pager-accent)" },
                }}
              >
                {viewMode === "edit" ? "View" : "Edit"}
              </Button>

              {canEdit && (
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<SaveIcon />}
                  onClick={() => handleSave(false)}
                  disabled={!dirty}
                  sx={{
                    bgcolor: "var(--pager-accent)",
                    color: "var(--pager-surface-raised)",
                    fontWeight: 700,
                    textTransform: "none",
                    borderRadius: 1.5,
                    "&:hover": { bgcolor: "#78e3c5" },
                    "&.Mui-disabled": { bgcolor: "var(--pager-border)", color: "var(--pager-muted)" },
                  }}
                >
                  Save
                </Button>
              )}

              <Tooltip title="Copy exact text">
                <IconButton
                  size="small"
                  color="inherit"
                  onClick={async () => {
                    try {
                      if (navigator.clipboard?.writeText) {
                        await navigator.clipboard.writeText(draftContent);
                      } else {
                        const ta = document.createElement("textarea");
                        ta.value = draftContent;
                        ta.style.position = "fixed";
                        ta.style.opacity = "0";
                        document.body.appendChild(ta);
                        ta.select();
                        document.execCommand("copy");
                        document.body.removeChild(ta);
                      }
                      setToast("Copied exact text");
                    } catch {
                      setToast("Copy failed");
                    }
                  }}
                >
                  <ContentCopyIcon fontSize="small" />
                </IconButton>
              </Tooltip>

              <Tooltip title="Download file">
                <IconButton size="small" color="inherit" onClick={() => downloadTextFile(activeFile.name, draftContent)}>
                  <DownloadIcon fontSize="small" />
                </IconButton>
              </Tooltip>

              {activeSpace?.shareCode && (
                <Tooltip title="Share file link">
                  <IconButton
                    size="small"
                    color="inherit"
                    onClick={async () => {
                      const url = `${window.location.origin}/chat/code?spaceCode=${activeSpace.shareCode}&fileId=${activeFile.id}`;
                      try {
                        if (navigator.clipboard?.writeText) {
                          await navigator.clipboard.writeText(url);
                        } else {
                          const ta = document.createElement("textarea");
                          ta.value = url;
                          ta.style.position = "fixed";
                          ta.style.opacity = "0";
                          document.body.appendChild(ta);
                          ta.select();
                          document.execCommand("copy");
                          document.body.removeChild(ta);
                        }
                        setToast("File share link copied!");
                      } catch {
                        setToast("Copy failed");
                      }
                    }}
                  >
                    <ShareIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}

              {canEdit && (
                <Tooltip title="Delete file">
                  <IconButton
                    size="small"
                    sx={{ color: "#f85149" }}
                    onClick={async () => {
                      if (!activeSpaceId || !token) return;
                      try {
                        await chatFetch(`/code/spaces/${activeSpaceId}/nodes/${activeFile.id}`, { method: "DELETE" }, token);
                        setNodes((prev) => prev.filter((n) => n.id !== activeFile.id));
                        setActiveFileId(null);
                        setToast(`Deleted ${activeFile.name}`);
                      } catch (err) {
                        setToast(err instanceof Error ? err.message : "Failed to delete file");
                      }
                    }}
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}

              <Tooltip title="Version History">
                <IconButton
                  size="small"
                  color="inherit"
                  onClick={async () => {
                    if (!activeSpaceId) return;
                    const list = await chatFetch<CodeVersion[]>(
                      `/code/spaces/${activeSpaceId}/nodes/${activeFile.id}/versions`,
                      {},
                      token
                    );
                    setVersions(list);
                    setPreviewVersion(null);
                    setHistoryOpen(true);
                  }}
                >
                  <HistoryIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
            </>
          )}
        </Box>

        {/* Editor / View Body */}
        {activeFile ? (
          viewMode === "edit" && canEdit ? (
            <Box sx={{ flex: 1, position: "relative", bgcolor: "var(--pager-bg)", overflow: "hidden", display: "flex" }}>
              {/* Line Numbers Gutter */}
              <Box
                id="code-gutter"
                sx={{
                  width: 52,
                  py: "16px",
                  pr: 1.5,
                  bgcolor: "var(--pager-bg)",
                  borderRight: "1px solid var(--pager-border)",
                  fontFamily: "var(--font-code), monospace",
                  fontSize: "var(--pager-code-font-size, 14px)",
                  lineHeight: 1.5,
                  color: "var(--pager-muted)",
                  textAlign: "right",
                  userSelect: "none",
                  overflow: "hidden",
                  flexShrink: 0,
                }}
              >
                {draftContent.split(/\r?\n/).map((_, idx) => (
                  <div key={idx}>{idx + 1}</div>
                ))}
              </Box>

              {/* Overlay: Highlighted layer behind + Transparent Textarea on top */}
              <Box sx={{ flex: 1, position: "relative", overflow: "hidden" }}>
                <Box
                  id="code-highlight-layer"
                  className="hljs"
                  aria-hidden="true"
                  sx={{
                    position: "absolute",
                    inset: 0,
                    p: "16px",
                    m: 0,
                    fontFamily: "var(--font-code), monospace",
                    fontSize: "var(--pager-code-font-size, 14px)",
                    lineHeight: 1.5,
                    whiteSpace: wrapLines ? "pre-wrap" : "pre",
                    overflow: "hidden",
                    pointerEvents: "none",
                    tabSize,
                    bgcolor: "transparent",
                  }}
                >
                  {draftContent.split(/\r?\n/).map((line, idx) => (
                    <div
                      key={idx}
                      dangerouslySetInnerHTML={{ __html: highlightLineHtml(line, effectiveLanguage) || " " }}
                    />
                  ))}
                </Box>

                <textarea
                  ref={textareaRef}
                  value={draftContent}
                  onScroll={(e) => {
                    const hl = document.getElementById("code-highlight-layer");
                    const gutter = document.getElementById("code-gutter");
                    if (hl) {
                      hl.scrollTop = e.currentTarget.scrollTop;
                      hl.scrollLeft = e.currentTarget.scrollLeft;
                    }
                    if (gutter) {
                      gutter.scrollTop = e.currentTarget.scrollTop;
                    }
                  }}
                  onChange={(e) => {
                    setDraftContent(e.target.value);
                    setDirty(true);
                    setCursorPos(e.target.selectionStart);
                  }}
                  onClick={(e) => setCursorPos(e.currentTarget.selectionStart)}
                  onKeyUp={(e) => setCursorPos(e.currentTarget.selectionStart)}
                  onKeyDown={handleTextareaKeyDown}
                  onPaste={(e) => {
                    e.preventDefault();
                    const plain = e.clipboardData.getData("text/plain");
                    const el = e.currentTarget;
                    const start = el.selectionStart;
                    const end = el.selectionEnd;
                    const next = draftContent.slice(0, start) + plain + draftContent.slice(end);
                    setDraftContent(next);
                    setDirty(true);
                    requestAnimationFrame(() => {
                      el.selectionStart = el.selectionEnd = start + plain.length;
                    });
                  }}
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="off"
                  autoComplete="off"
                  style={{
                    position: "relative",
                    zIndex: 1,
                    width: "100%",
                    height: "100%",
                    fontFamily: "var(--font-code), monospace",
                    fontSize: "var(--pager-code-font-size, 14px)",
                    lineHeight: 1.5,
                    whiteSpace: wrapLines ? "pre-wrap" : "pre",
                    overflow: "auto",
                    padding: 16,
                    backgroundColor: "transparent",
                    color: "transparent",
                    caretColor: "var(--pager-text)",
                    border: "none",
                    outline: "none",
                    resize: "none",
                    tabSize,
                  }}
                />
              </Box>
            </Box>
          ) : (
            <Box className="hljs" sx={{ flex: 1, overflow: "auto", p: 2, bgcolor: "var(--pager-bg)", fontFamily: "var(--font-code), monospace", fontSize: 14, lineHeight: 1.5 }}>
              {draftContent.split(/\r?\n/).map((line, idx) => (
                <Box key={idx} sx={{ display: "flex", whiteSpace: wrapLines ? "pre-wrap" : "pre" }}>
                  <Box component="span" sx={{ userSelect: "none", color: "var(--pager-muted)", minWidth: 40, pr: 2, textAlign: "right", flexShrink: 0 }}>
                    {idx + 1}
                  </Box>
                  <Box component="span" dangerouslySetInnerHTML={{ __html: highlightLineHtml(line, effectiveLanguage) || " " }} />
                </Box>
              ))}
            </Box>
          )
        ) : (
          <Box sx={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, color: "var(--pager-muted)" }}>
            <Typography variant="h6" color="var(--pager-text)">
              {activeSpace ? activeSpace.name : "Code Space"}
            </Typography>
            <Typography variant="body2">
              Select a file from the explorer or create a new one.
            </Typography>
            {!activeSpace ? (
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => {
                  setLinkRoomId(undefined);
                  setNewSpaceOpen(true);
                }}
                sx={{ bgcolor: "var(--pager-accent)", color: "var(--pager-surface-raised)", fontWeight: 600, textTransform: "none", mt: 1, "&:hover": { bgcolor: "#78e3c5" } }}
              >
                Create Code Space
              </Button>
            ) : (
              activeSpace &&
              canEdit && (
              <Box sx={{ display: "flex", gap: 1.5, mt: 1 }}>
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => setNewNodeOpen({ type: "file", parentId: null })}
                  sx={{ bgcolor: "var(--pager-accent)", color: "var(--pager-surface-raised)", fontWeight: 600, textTransform: "none", "&:hover": { bgcolor: "#78e3c5" } }}
                >
                  New File
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<CreateNewFolderIcon />}
                  onClick={() => setNewNodeOpen({ type: "folder", parentId: null })}
                  sx={{ borderColor: "var(--pager-border)", color: "var(--pager-text)", textTransform: "none" }}
                >
                  New Folder
                </Button>
              </Box>
              )
            )}
          </Box>
        )}

        {/* Status Bar */}
        {activeFile && (
          <Box
            sx={{
              px: 2,
              py: 0.5,
              bgcolor: "var(--pager-surface)",
              borderTop: "1px solid var(--pager-border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexDirection: { xs: "column", md: "row" },
              gap: { xs: 0, md: 2 },
              fontSize: "0.75rem",
              color: "var(--pager-muted)",
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: { xs: 1, md: 2 }, width: { xs: "100%", md: "auto" }, minWidth: 0 }}>
              <span>Ln {stats.line}, Col {stats.col}</span>
              <Box component="span" sx={{ display: { xs: "none", md: "inline" } }}>{stats.indentType}</Box>
              <Box component="span" sx={{ display: { xs: "none", md: "inline" } }}>{stats.eol}</Box>
              <Box component="span" sx={{ ml: { xs: "auto", md: 0 } }}>{stats.chars} chars</Box>
              <Box component="span" sx={{ display: { xs: "none", md: "inline" } }}>/ {stats.bytes} bytes</Box>
              <Button size="small" aria-expanded={mobileEditorSettingsOpen} onClick={() => setMobileEditorSettingsOpen((open) => !open)} sx={{ display: { xs: "inline-flex", md: "none" }, color: "var(--pager-accent)", minWidth: 0, px: 0.5, textTransform: "none" }}>Settings</Button>
            </Box>
            <Box sx={{ display: { xs: mobileEditorSettingsOpen ? "flex" : "none", md: "flex" }, alignItems: "center", justifyContent: { xs: "space-between", md: "flex-start" }, gap: { xs: 0.5, md: 1.5 }, flexWrap: { xs: "wrap", md: "nowrap" }, width: { xs: "100%", md: "auto" }, borderTop: { xs: "1px solid var(--pager-border)", md: "none" }, pt: { xs: 0.5, md: 0 } }}>
              <Box sx={{ display: "flex", alignItems: "center" }}>
                <span>Wrap</span>
                <Switch size="small" checked={wrapLines} onChange={(e) => setWrapLines(e.target.checked)} />
              </Box>
              <Button size="small" onClick={() => setUseTabs((p) => !p)} sx={{ color: "var(--pager-muted)", minWidth: 0, textTransform: "none", whiteSpace: "nowrap" }}>
                Tab: {useTabs ? "Tab" : `${tabSize} Spaces`}
              </Button>
              <Button size="small" onClick={() => setTabSize((p) => (p === 2 ? 4 : 2))} sx={{ color: "var(--pager-muted)", minWidth: 0, textTransform: "none", whiteSpace: "nowrap" }}>
                Size: {tabSize}
              </Button>
              <Button size="small" onClick={() => setAutoIndent((p) => !p)} sx={{ color: "var(--pager-muted)", minWidth: 0, textTransform: "none", whiteSpace: "nowrap" }}>
                AutoIndent: {autoIndent ? "On" : "Off"}
              </Button>
            </Box>
          </Box>
        )}
      </Box>

      {/* Conflict Dialog */}
      <Dialog open={Boolean(conflictNode)} onClose={() => setConflictNode(null)}>
        <DialogTitle>Someone else changed this file</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            The server has version {conflictNode?.version}, while you loaded version {loadedVersion}. Choose how to proceed:
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={async () => {
              await navigator.clipboard.writeText(draftContent);
              setToast("Copied your text to clipboard");
            }}
          >
            Copy my text
          </Button>
          <Button
            onClick={() => {
              if (conflictNode) {
                setDraftContent(conflictNode.content ?? "");
                setLoadedVersion(conflictNode.version);
                setDirty(false);
                setConflictNode(null);
              }
            }}
          >
            Reload
          </Button>
          <Button variant="contained" color="warning" onClick={() => handleSave(true)}>
            Overwrite
          </Button>
        </DialogActions>
      </Dialog>

      {/* Version History Dialog */}
      <Dialog open={historyOpen} onClose={() => setHistoryOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>Version History (Last 30)</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, gap: 2, minHeight: { xs: 0, sm: 300 } }}>
          <List sx={{ width: { xs: "100%", sm: 240 }, maxHeight: { xs: 140, sm: "none" }, flexShrink: 0, borderRight: { sm: "1px solid #30363d" }, borderBottom: { xs: "1px solid #30363d", sm: "none" }, overflowY: "auto" }}>
            {versions.length === 0 && <Typography variant="body2">No previous versions yet.</Typography>}
            {versions.map((v) => (
              <ListItemButton key={v.id} selected={previewVersion?.id === v.id} onClick={() => setPreviewVersion(v)}>
                <Box>
                  <Typography variant="body2">Version {v.version} by {v.byName}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {new Date(v.ts).toLocaleString()}
                  </Typography>
                </Box>
              </ListItemButton>
            ))}
          </List>
          <Box sx={{ flex: 1, minWidth: 0, minHeight: { xs: 120, sm: 0 }, overflow: "auto" }}>
            {previewVersion ? (
              <>
                <pre style={{ fontFamily: "var(--font-code), monospace", fontSize: 14, whiteSpace: "pre", margin: 0 }}>
                  {previewVersion.content}
                </pre>
                {canEdit && (
                  <Button
                    sx={{ mt: 2 }}
                    variant="contained"
                    onClick={async () => {
                      if (!activeSpaceId || !activeFile) return;
                      const updated = await chatFetch<CodeNode>(
                        `/code/spaces/${activeSpaceId}/nodes/${activeFile.id}/versions/${previewVersion.id}/restore`,
                        { method: "POST" },
                        token
                      );
                      setNodes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
                      setDraftContent(updated.content ?? "");
                      setLoadedVersion(updated.version);
                      setDirty(false);
                      setHistoryOpen(false);
                      socketRef.current?.emit("codespace:tree:changed", activeSpaceId);
                      setToast(`Restored v${previewVersion.version}`);
                    }}
                  >
                    Restore this version
                  </Button>
                )}
              </>
            ) : (
              <Typography variant="body2" color="text.secondary">
                Select a version on the left to view it.
              </Typography>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* Create Space Dialog */}
      <Dialog
        open={newSpaceOpen}
        onClose={() => setNewSpaceOpen(false)}
        fullWidth
        maxWidth="xs"
        PaperProps={{ sx: { bgcolor: "var(--pager-surface-raised)", color: "var(--pager-text)", border: "1px solid var(--pager-border)", borderRadius: 3 } }}
      >
        <DialogTitle sx={{ fontWeight: 700, borderBottom: "1px solid var(--pager-border)", pb: 1.5 }}>
          Create Code Space
        </DialogTitle>
        <DialogContent sx={{ pt: "16px !important" }}>
          <TextField
            label="Space Name"
            size="small"
            value={newSpaceName}
            onChange={(e) => setNewSpaceName(e.target.value)}
            onKeyDown={async (e) => {
              if (e.key !== "Enter" || !newSpaceName.trim()) return;
              e.preventDefault();
              try {
                const created = await chatFetch<CodeSpace>(
                  "/code/spaces",
                  { method: "POST", body: JSON.stringify({ name: newSpaceName, roomId: linkRoomId }) },
                  token
                );
                setSpaces((prev) => [{ ...created, myRole: "owner" }, ...prev]);
                setActiveSpaceId(created.id);
                setNewSpaceName("");
                setNewSpaceOpen(false);
              } catch (err) {
                setToast(err instanceof Error ? err.message : "Failed to create space");
              }
            }}
            fullWidth
            sx={{
              "& .MuiOutlinedInput-root": { bgcolor: "var(--pager-surface)", color: "var(--pager-text)", "& fieldset": { borderColor: "var(--pager-border)" } },
              "& .MuiInputLabel-root": { color: "var(--pager-muted)" },
            }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, pt: 1, borderTop: "1px solid var(--pager-border)" }}>
          <Button onClick={() => setNewSpaceOpen(false)} sx={{ color: "var(--pager-muted)", textTransform: "none" }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            sx={{ bgcolor: "var(--pager-accent)", color: "var(--pager-surface-raised)", fontWeight: 700, textTransform: "none", "&:hover": { bgcolor: "#78e3c5" } }}
            onClick={async () => {
              try {
                const created = await chatFetch<CodeSpace>(
                  "/code/spaces",
                  { method: "POST", body: JSON.stringify({ name: newSpaceName, roomId: linkRoomId }) },
                  token
                );
                setSpaces((prev) => [{ ...created, myRole: "owner" }, ...prev]);
                setActiveSpaceId(created.id);
                setNewSpaceName("");
                setNewSpaceOpen(false);
              } catch (err) {
                setToast(err instanceof Error ? err.message : "Failed to create space");
              }
            }}
          >
            Create
          </Button>
        </DialogActions>
      </Dialog>

      {/* Create File/Folder Dialog */}
      <Dialog
        open={Boolean(newNodeOpen)}
        onClose={() => setNewNodeOpen(null)}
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
        <DialogTitle sx={{ fontWeight: "bold", pb: 1 }}>
          Create {newNodeOpen?.type === "folder" ? "Folder" : "File"}
        </DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
          <TextField
            size="small"
            placeholder={newNodeOpen?.type === "folder" ? "Folder name (e.g. src)" : "File name (e.g. app.ts)"}
            value={newNodeName}
            onChange={(e) => setNewNodeName(e.target.value)}
            fullWidth
            sx={{
              bgcolor: "var(--pager-surface)",
              borderRadius: 2,
              "& fieldset": { borderColor: "var(--pager-border)" },
              input: { color: "var(--pager-text)", fontFamily: "var(--font-code), monospace" },
            }}
          />
          {newNodeOpen?.type === "file" && (
            <Box sx={{ display: "flex", bgcolor: "var(--pager-surface)", p: 0.5, borderRadius: 2, gap: 0.5 }}>
              {(["code", "prompt", "note"] as CodeNodeKind[]).map((k) => (
                <Button
                  key={k}
                  fullWidth
                  size="small"
                  onClick={() => setNewNodeKind(k)}
                  sx={{
                    textTransform: "capitalize",
                    borderRadius: 1.5,
                    fontSize: "0.8rem",
                    bgcolor: newNodeKind === k ? "var(--pager-accent)" : "transparent",
                    color: newNodeKind === k ? "var(--pager-surface-raised)" : "var(--pager-muted)",
                    fontWeight: newNodeKind === k ? 700 : 500,
                    "&:hover": { bgcolor: newNodeKind === k ? "var(--pager-accent)" : "var(--pager-border)" },
                  }}
                >
                  {k}
                </Button>
              ))}
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setNewNodeOpen(null)} sx={{ color: "var(--pager-muted)", textTransform: "none" }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            sx={{
              bgcolor: "var(--pager-accent)",
              color: "var(--pager-surface-raised)",
              fontWeight: 700,
              textTransform: "none",
              borderRadius: 2,
              "&:hover": { bgcolor: "#78e3c5" },
            }}
            onClick={async () => {
              if (!activeSpaceId || !newNodeOpen) return;
              try {
                const created = await chatFetch<CodeNode>(
                  `/code/spaces/${activeSpaceId}/nodes`,
                  {
                    method: "POST",
                    body: JSON.stringify({
                      parentId: newNodeOpen.parentId,
                      type: newNodeOpen.type,
                      name: newNodeName,
                      kind: newNodeOpen.type === "file" ? newNodeKind : undefined,
                    }),
                  },
                  token
                );
                await loadNodes(activeSpaceId);
                socketRef.current?.emit("codespace:tree:changed", activeSpaceId);
                setNewNodeOpen(null);
                setNewNodeName("");
                if (created.type === "file") openFile(created);
              } catch (err) {
                setToast(err instanceof Error ? err.message : "Failed to create");
              }
            }}
          >
            Create
          </Button>
        </DialogActions>
      </Dialog>

      {/* Manage Members Dialog */}
      <Dialog
        open={membersOpen}
        onClose={() => setMembersOpen(false)}
        fullWidth
        maxWidth="xs"
        PaperProps={{ sx: { bgcolor: "var(--pager-surface-raised)", color: "var(--pager-text)", border: "1px solid var(--pager-border)", borderRadius: 3 } }}
      >
        <DialogTitle sx={{ fontWeight: 700, borderBottom: "1px solid var(--pager-border)", pb: 1.5 }}>
          Manage Space Members
        </DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: "16px !important" }}>
          <TextField
            label="Guest Code, Phone, or User ID"
            size="small"
            value={memberUserId}
            onChange={(e) => setMemberUserId(e.target.value)}
            placeholder="e.g. 3323"
            fullWidth
            sx={{
              "& .MuiOutlinedInput-root": { bgcolor: "var(--pager-surface)", color: "var(--pager-text)", "& fieldset": { borderColor: "var(--pager-border)" } },
              "& .MuiInputLabel-root": { color: "var(--pager-muted)" },
            }}
          />
          <Select
            size="small"
            value={memberRole}
            onChange={(e) => setMemberRole(e.target.value as CodeRole)}
            MenuProps={{ PaperProps: { sx: { bgcolor: "var(--pager-surface)", color: "var(--pager-text)", border: "1px solid var(--pager-border)" } } }}
            sx={{
              bgcolor: "var(--pager-surface)",
              color: "var(--pager-text)",
              "& .MuiOutlinedInput-notchedOutline": { borderColor: "var(--pager-border)" },
              "& .MuiSvgIcon-root": { color: "var(--pager-muted)" },
            }}
          >
            <MenuItem value="editor">Editor</MenuItem>
            <MenuItem value="viewer">Viewer</MenuItem>
            <MenuItem value="owner">Owner</MenuItem>
          </Select>

          {activeSpace?.members && activeSpace.members.length > 0 && (
            <Box sx={{ borderTop: "1px solid var(--pager-border)", pt: 1.5, display: "flex", flexDirection: "column", gap: 1 }}>
              <Typography variant="caption" fontWeight={700} color="var(--pager-muted)">
                Current Members ({activeSpace.members.length})
              </Typography>
              {activeSpace.members.map((m) => (
                <Box key={m.userId} sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", bgcolor: "var(--pager-surface)", px: 1.5, py: 0.75, borderRadius: 1.5 }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" noWrap sx={{ color: "var(--pager-text)", fontWeight: 500 }}>
                      {m.name || m.userId}{m.guestCode ? ` (${m.guestCode})` : ""}
                    </Typography>
                    <Typography variant="caption" sx={{ color: "var(--pager-accent)", textTransform: "capitalize" }}>
                      {m.role}
                    </Typography>
                  </Box>
                  {m.userId !== activeSpace.ownerId && (
                    <Button
                      size="small"
                      sx={{ color: "#f15c6d", textTransform: "none", minWidth: 0 }}
                      onClick={async () => {
                        if (!activeSpaceId) return;
                        await chatFetch(
                          `/code/spaces/${activeSpaceId}/members`,
                          { method: "POST", body: JSON.stringify({ targetUserId: m.userId, role: "remove" }) },
                          token
                        );
                        const updated = await chatFetch<CodeSpace[]>("/code/spaces", {}, token);
                        setSpaces(updated);
                        setToast("Member removed");
                      }}
                    >
                      Remove
                    </Button>
                  )}
                </Box>
              ))}
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, pt: 1, borderTop: "1px solid var(--pager-border)" }}>
          <Button onClick={() => setMembersOpen(false)} sx={{ color: "var(--pager-muted)", textTransform: "none" }}>
            Close
          </Button>
          <Button
            variant="contained"
            sx={{ bgcolor: "var(--pager-accent)", color: "var(--pager-surface-raised)", fontWeight: 700, textTransform: "none", "&:hover": { bgcolor: "#78e3c5" } }}
            onClick={async () => {
              if (!activeSpaceId || !memberUserId.trim()) return;
              try {
                await chatFetch(
                  `/code/spaces/${activeSpaceId}/members`,
                  { method: "POST", body: JSON.stringify({ targetUserId: memberUserId.trim(), role: memberRole }) },
                  token
                );
                const updated = await chatFetch<CodeSpace[]>("/code/spaces", {}, token);
                setSpaces(updated);
                setMemberUserId("");
                setToast("Member role updated");
                setMembersOpen(false);
              } catch (err) {
                setToast(err instanceof Error ? err.message : "Failed to update member");
              }
            }}
          >
            Save Role
          </Button>
        </DialogActions>
      </Dialog>

      {/* Join Space Dialog */}
      <Dialog
        open={joinSpaceOpen}
        onClose={() => setJoinSpaceOpen(false)}
        fullWidth
        maxWidth="xs"
        PaperProps={{ sx: { bgcolor: "var(--pager-surface-raised)", color: "var(--pager-text)", border: "1px solid var(--pager-border)", borderRadius: 3 } }}
      >
        <DialogTitle sx={{ fontWeight: "bold" }}>Join Code Space</DialogTitle>
        <DialogContent sx={{ pt: 1 }}>
          <TextField
            size="small"
            placeholder="Enter 6-character code (e.g. A1B2C3)"
            value={joinSpaceCode}
            onChange={(e) => setJoinSpaceCode(e.target.value)}
            fullWidth
            sx={{ bgcolor: "var(--pager-surface)", borderRadius: 2, "& fieldset": { borderColor: "var(--pager-border)" }, input: { color: "var(--pager-text)", fontFamily: "var(--font-code), monospace" } }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setJoinSpaceOpen(false)} sx={{ color: "var(--pager-muted)", textTransform: "none" }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            sx={{ bgcolor: "var(--pager-accent)", color: "var(--pager-surface-raised)", fontWeight: 700, textTransform: "none", borderRadius: 2 }}
            onClick={async () => {
              try {
                const joined = await chatFetch<CodeSpace>(
                  "/code/spaces/join",
                  { method: "POST", body: JSON.stringify({ code: joinSpaceCode }) },
                  token
                );
                setSpaces((prev) => (prev.some((s) => s.id === joined.id) ? prev : [joined, ...prev]));
                setActiveSpaceId(joined.id);
                setJoinSpaceCode("");
                setJoinSpaceOpen(false);
                setToast(`Joined "${joined.name}"`);
              } catch (err) {
                setToast(err instanceof Error ? err.message : "Failed to join space");
              }
            }}
          >
            Join
          </Button>
        </DialogActions>
      </Dialog>

      {toast && (
        <Alert severity="info" onClose={() => setToast(null)} sx={{ position: "fixed", bottom: 20, right: 20, zIndex: 9999 }}>
          {toast}
        </Alert>
      )}
    </Box>
  );
}
