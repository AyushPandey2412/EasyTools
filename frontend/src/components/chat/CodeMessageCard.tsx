"use client";

import React, { useState } from "react";
import { Box, Button, Chip, IconButton, Tooltip, Typography } from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import "highlight.js/styles/github-dark.css";
import { downloadTextFile, highlightLineHtml } from "@/features/chat/codeUtils";

interface CodeMessageCardProps {
  filename: string;
  language: string;
  content: string;
}

export function CodeMessageCard({ filename, language, content }: CodeMessageCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const lines = content.split(/\r?\n/);
  const isLong = lines.length > 15;
  const visibleLines = expanded || !isLong ? lines : lines.slice(0, 15);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <Box
      sx={{
        bgcolor: "var(--pager-bg)",
        border: "1px solid #30363d",
        borderRadius: 1.5,
        overflow: "hidden",
        minWidth: { xs: 220, sm: 280 },
        maxWidth: "100%",
        my: 0.5,
      }}
    >
      {/* Header */}
      <Box
        sx={{
          px: 1.5,
          py: 0.75,
          bgcolor: "#161b22",
          borderBottom: "1px solid #30363d",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
          <Typography variant="caption" fontFamily="var(--font-code), monospace" color="var(--pager-text)" noWrap>
            {filename}
          </Typography>
          <Chip
            size="small"
            label={language}
            sx={{ height: 18, fontSize: "0.65rem", bgcolor: "#21262d", color: "#79c0ff" }}
          />
        </Box>
        <Box sx={{ display: "flex", alignItems: "center" }}>
          <Tooltip title={copied ? "Copied!" : "Copy exact text"}>
            <IconButton size="small" onClick={handleCopy} sx={{ color: "#8b949e" }}>
              <ContentCopyIcon sx={{ fontSize: 15 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Download file">
            <IconButton size="small" onClick={() => downloadTextFile(filename, content)} sx={{ color: "#8b949e" }}>
              <DownloadIcon sx={{ fontSize: 15 }} />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Code Lines */}
      <Box
        sx={{
          p: 1,
          overflowX: "auto",
          fontFamily: "var(--font-code), monospace",
          fontSize: "0.78rem",
          lineHeight: 1.5,
          color: "var(--pager-text)",
        }}
      >
        {visibleLines.map((line, idx) => (
          <Box key={idx} sx={{ display: "flex", whiteSpace: "pre" }}>
            <Box
              component="span"
              sx={{
                userSelect: "none",
                color: "var(--pager-muted)",
                minWidth: 32,
                pr: 1.5,
                textAlign: "right",
                flexShrink: 0,
              }}
            >
              {idx + 1}
            </Box>
            <Box
              component="span"
              dangerouslySetInnerHTML={{ __html: highlightLineHtml(line, language) || " " }}
            />
          </Box>
        ))}
      </Box>

      {isLong && (
        <Button
          fullWidth
          size="small"
          onClick={() => setExpanded((p) => !p)}
          startIcon={expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          sx={{
            bgcolor: "#161b22",
            color: "#58a6ff",
            borderTop: "1px solid #30363d",
            borderRadius: 0,
            textTransform: "none",
            fontSize: "0.75rem",
          }}
        >
          {expanded ? "Collapse" : `Show all ${lines.length} lines`}
        </Button>
      )}
    </Box>
  );
}
