"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  InputBase,
  Menu,
  MenuItem,
  Skeleton,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Inbox,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Search,
  Share2,
  Smile,
  Table as TableIcon,
  Trash2,
  UserPlus,
  X,
  Download,
  RotateCcw,
  Sparkles,
  Layers,
  CheckCircle2,
  Calendar,
  ExternalLink,
  SlidersHorizontal,
  FileSpreadsheet,
} from "lucide-react";
import useNotionPages, { NotionPageItem } from "@/hooks/useNotionPages";
import { useAuth } from "@/hooks/useAuth";
import api from "@/lib/axios";
import NotionPageView from "@/components/notion/NotionPageView";
import TrashDialog from "@/components/notion/dialogs/TrashDialog";
import ActivityLogDialog from "@/components/notion/dialogs/ActivityLogDialog";
import NotionDispositionSelect from "@/components/notion/NotionDispositionSelect";
import NotionSegmentFilterBar from "@/components/notion/NotionSegmentFilterBar";
import NotionPhoneCell, { detectPhoneNumber } from "@/components/notion/NotionPhoneCell";
import {
  DispositionCategory,
  getDispositionConfig,
  isDispositionPending,
} from "@/components/notion/dispositionConstants";

/* ------------------------------------------------------------------ *
 * Tokens
 * ------------------------------------------------------------------ */

const c = {
  bg: "#ffffff",
  surface: "#fafbfd",
  sidebarBg: "#f8fafc",
  hover: "rgba(241, 245, 249, 0.85)",
  active: "rgba(79, 70, 229, 0.08)",
  textMain: "#0f172a",
  textMuted: "#64748b",
  textFaint: "#94a3b8",
  border: "#e2e8f0",
  borderStrong: "#cbd5e1",
  accent: "#4f46e5",
  accentLight: "#6366f1",
  accentSoft: "rgba(79, 70, 229, 0.08)",
  accentHover: "#4338ca",
  danger: "#ef4444",
  dangerSoft: "rgba(239, 68, 68, 0.08)",
  success: "#10b981",
  successSoft: "rgba(16, 185, 129, 0.08)",
  cardBorder: "rgba(226, 232, 240, 0.8)",
  subtleGlow: "0 4px 20px -2px rgba(79, 70, 229, 0.08)",
};

const FONT_SANS =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Helvetica, Arial, sans-serif';
const FONT_SERIF = 'ui-serif, Lyon-Text, Georgia, "Times New Roman", serif';
const FONT_MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

const AVATAR_COLORS = ["#eb5757", "#e08840", "#2383e2", "#9b6bd6", "#0f9d8c"];

function hashColor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = seed.charCodeAt(i) + ((h << 5) - h);
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
}

/* Feedback is stored as "[timestamp]: text" blocks joined by blank lines.
   Parse it back into entries so history can render as a real log. */
type FeedbackEntry = { time: string; text: string };

function parseFeedback(notes?: string): FeedbackEntry[] {
  if (!notes) return [];
  return notes
    .split("\n\n")
    .map((chunk) => {
      const m = chunk.match(/^\[(.*?)\]:\s*([\s\S]*)$/);
      return m
        ? { time: m[1].trim(), text: m[2].trim() }
        : { time: "", text: chunk.trim() };
    })
    .filter((e) => e.text.length > 0);
}

function matchesQuery(node: NotionPageItem, q: string): boolean {
  if (!node) return false;
  if (!q) return true;
  if (node.title?.toLowerCase().includes(q)) return true;
  return Array.isArray(node.children) && node.children.some((child) => matchesQuery(child, q));
}

/* ------------------------------------------------------------------ *
 * Component
 * ------------------------------------------------------------------ */

export default function NotionPagesClientPage() {
  const {
    treeData,
    activePage,
    fetchTree,
    fetchPageDetails,
    createPage,
    updatePageTitle,
    deletePage,
    assignPage,
    setActivePage,
  } = useNotionPages();

  useEffect(() => {
    fetchTree();
  }, [fetchTree]);

  const { user, role, isTeamLeader, isManager } = useAuth();
  const currentUser = user;

  const isAdmin = useMemo(() => {
    const r = role?.toUpperCase();
    return r === "SUPER_ADMIN" || r === "ADMIN" || r === "SUB_ADMIN";
  }, [role]);

  const handleUpdateColumnName = async (colKey: string, newName: string) => {
    if (!activePage || !selectedPageId) return;
    const finalName = newName.trim();
    if (!finalName) return;

    const newColumns = activePage.columns.map((col: any) =>
      col.key === colKey ? { ...col, name: finalName } : col
    );

    setActivePage({ ...activePage, columns: newColumns });
    try {
      await api.patch(`/notion-pages/${selectedPageId}`, { columns: newColumns });
      notify("Column renamed");
    } catch (e) {
      console.error(e);
      notify("Couldn’t rename column.", "error");
      await fetchPageDetails(selectedPageId);
    }
  };

  const handleExportData = () => {
    if (!activePage || !activePage.rows || !activePage.columns) return;
    const headers = ["#", ...activePage.columns.map((c: any) => c.name), "Disposition", "Remarks"];
    const csvRows = [headers.join(",")];

    const rowsToExport =
      selectedCategory !== "ALL" || searchQuery.trim()
        ? filteredRows.map((item) => item.row)
        : activePage.rows;

    rowsToExport.forEach((row: any, i: number) => {
      const rowData = [
        i + 1,
        ...activePage.columns.map((c: any) => {
          let val = row[c.key] || "";
          if (typeof val === "string" && val.includes(",")) {
            val = `"${val}"`;
          }
          return val;
        }),
        `"${row.disposition || ""}"`,
        `"${row.feedback_notes || ""}"`
      ];
      csvRows.push(rowData.join(","));
    });
    const csvContent = csvRows.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${selectedPageTitle || "export"}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const [selectedPageTitle, setSelectedPageTitle] = useState("Untitled");
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});
  const [rowsData, setRowsData] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [sidebarQuery, setSidebarQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<DispositionCategory>("ALL");
  const [loadingPage, setLoadingPage] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [pageMenuAnchor, setPageMenuAnchor] = useState<null | HTMLElement>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // Pagination
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(50);

  // Upload
  const [uploadOpen, setUploadOpen] = useState(false);
  const [pastedData, setPastedData] = useState("");
  const [replaceData, setReplaceData] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Create page
  const [createOpen, setCreateOpen] = useState(false);
  const [createParentId, setCreateParentId] = useState<string | undefined>();
  const [createTitle, setCreateTitle] = useState("");
  const [creating, setCreating] = useState(false);

  // Clear confirm
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  // Delete page
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Trash
  const [trashOpen, setTrashOpen] = useState(false);

  // Activity log
  const [activityLogOpen, setActivityLogOpen] = useState(false);

  // Assign page
  const [assignOpen, setAssignOpen] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [selectedAssignee, setSelectedAssignee] = useState("");

  // Toast
  const savingRemarksRef = useRef<Set<number>>(new Set());

  const historyRef = useRef<HTMLDivElement | null>(null);

  const notify = useCallback(
    (msg: string, severity: "success" | "error" = "success") => {
      if (severity === "success") {
        toast.success(msg);
      } else {
        toast.error(msg);
      }
    },
    []
  );

  /* ---------------- effects ---------------- */

  useEffect(() => {
    if (!selectedPageId) {
      let queryPageId = null;
      if (typeof window !== "undefined") {
        queryPageId = new URLSearchParams(window.location.search).get("pageId");
      }

      if (queryPageId) {
        setSelectedPageId(queryPageId);
        setLoadingPage(true);
        fetchPageDetails(queryPageId)
          .then((page: any) => {
            if (page?.title) setSelectedPageTitle(page.title);
          })
          .catch((err) => {
            console.warn("Requested pageId could not be loaded or was deleted:", err);
            setSelectedPageId(null);
          })
          .finally(() => setLoadingPage(false));
      }
    }
  }, [treeData, selectedPageId, fetchPageDetails]);

  useEffect(() => {
    if (!activePage) return;
    setRowsData(Array.isArray(activePage.rows) ? activePage.rows : []);
    if (activePage.title) setSelectedPageTitle(activePage.title);
  }, [activePage]);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Don't interfere if user is typing in an input/textarea
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || document.activeElement?.getAttribute("contenteditable") === "true") {
        return;
      }

      const container = document.getElementById("notion-table-container");
      if (!container) return;

      const scrollAmount = 80;

      switch (e.key) {
        case "ArrowDown":
          container.scrollTop += scrollAmount;
          e.preventDefault();
          break;
        case "ArrowUp":
          container.scrollTop -= scrollAmount;
          e.preventDefault();
          break;
        case "ArrowLeft":
          container.scrollLeft -= scrollAmount;
          e.preventDefault();
          break;
        case "ArrowRight":
          container.scrollLeft += scrollAmount;
          e.preventDefault();
          break;
        case "PageDown":
          container.scrollTop += container.clientHeight;
          e.preventDefault();
          break;
        case "PageUp":
          container.scrollTop -= container.clientHeight;
          e.preventDefault();
          break;
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  /* ---------------- permissions ---------------- */

  const canEdit = useCallback(
    (nodeId?: string, pageObj: any = null) => {
      if (!user) return false;
      const r = role?.toUpperCase();
      if (r === "SUPER_ADMIN" || r === "ADMIN") return true;
      const isElevated = r === "MANAGER" || r === "TEAM_LEADER";

      if (nodeId?.startsWith("user_")) {
        const target = nodeId.replace("user_", "");
        if (target === user.id || target === (user as any)._id) return true;
        return isElevated;
      }
      if (pageObj?.assignedMemberId) {
        const a = pageObj.assignedMemberId;
        if (a === user.id || a === (user as any)._id) return true;
        return isElevated;
      }
      return isElevated;
    },
    [user, role]
  );

  const editable = canEdit(selectedPageId || undefined, activePage);
  const r = role?.toUpperCase();
  const canUploadData = editable;
  const canCreatePage = true;

  const isSyntheticNode = useMemo(() => {
    const isTeam = treeData?.shared?.some(t => t.id === selectedPageId || t._id === selectedPageId);
    const isUser = selectedPageId?.startsWith("user_");
    return isTeam || isUser;
  }, [treeData, selectedPageId]);

  const findPath = useCallback((
    nodes: NotionPageItem[],
    targetId: string,
    currentPath: NotionPageItem[] = []
  ): NotionPageItem[] | null => {
    if (!nodes) return null;
    for (const node of nodes) {
      const newPath = [...currentPath, node];
      if (node.id === targetId || node._id === targetId) return newPath;
      if (node.children && node.children.length > 0) {
        const found = findPath(node.children, targetId, newPath);
        if (found) return found;
      }
    }
    return null;
  }, []);

  const breadcrumbs = useMemo(() => {
    if (!selectedPageId) return [];
    const allRoots = [
      ...(treeData?.shared || []),
      ...(treeData?.workspace || []),
      ...(treeData?.private || []),
    ];
    return findPath(allRoots, selectedPageId) || [];
  }, [treeData, selectedPageId, findPath]);

  /* ---------------- actions ---------------- */

  const assignableUsers = useMemo(() => {
    const users: { id: string; name: string }[] = [];
    treeData?.shared?.forEach(team => {
      team.children?.forEach(child => {
        if (child.id?.startsWith("user_")) {
          users.push({ id: child.id.replace("user_", ""), name: child.title });
        }
      });
    });
    return users;
  }, [treeData]);

  const handleShareClick = () => {
    if (!selectedPageId) return;
    const shareUrl = `${window.location.origin}/notion-pages?pageId=${selectedPageId}`;
    navigator.clipboard.writeText(shareUrl)
      .then(() => notify("Link copied to clipboard!", "success"))
      .catch(() => notify("Failed to copy link", "error"));
  };

  const handleSelectPage = async (node: NotionPageItem) => {
    const pageId = node._id || node.id;
    if (!pageId || pageId === selectedPageId) return;
    setSelectedPageTitle(node.title);
    setSelectedPageId(pageId);
    setSearchQuery("");
    setLoadingPage(true);
    setIsSidebarOpen(false); // Auto-hide sidebar when a page is selected
    try {
      await fetchPageDetails(pageId);
    } finally {
      setLoadingPage(false);
    }
  };

  const openCreateDialog = (parentId?: string) => {
    setCreateParentId(parentId);
    setCreateTitle("");
    setCreateOpen(true);
  };

  const handleCreatePage = async () => {
    setCreating(true);
    try {
      const title = createTitle.trim() || "Untitled";
      const created = await createPage({
        title,
        pageType: "SHEET",
        section: "SHARED",
        parentId: createParentId || undefined,
      });
      const newId = created?._id || created?.id;
      if (newId) {
        if (createParentId) {
          setExpandedNodes((p) => ({ ...p, [createParentId]: true }));
        }
        setSelectedPageId(newId);
        setSelectedPageTitle(title);
        await fetchPageDetails(newId);
      }
      setCreateOpen(false);
      notify(`Created “${title}”`);
    } catch (e) {
      console.error(e);
      notify("Couldn’t create the page. Try again.", "error");
    } finally {
      setCreating(false);
    }
  };

  const handleRenamePage = async (newTitle: string) => {
    const next = newTitle.trim();
    if (!selectedPageId || !next || next === activePage?.title) {
      setSelectedPageTitle(activePage?.title || "Untitled");
      return;
    }
    try {
      await api.patch(`/notion-pages/${selectedPageId}`, { title: next });
      setSelectedPageTitle(next);
      if (activePage) setActivePage({ ...activePage, title: next });
      await fetchTree(); // refresh sidebar titles
    } catch (e) {
      console.error(e);
      setSelectedPageTitle(activePage?.title || "Untitled");
      notify("Couldn’t rename the page.", "error");
    }
  };

  const handleUpload = async () => {
    if (!pastedData.trim() || !selectedPageId) return;
    const lines = pastedData.trim().split("\n").filter((l) => l.trim());
    if (!lines.length) return;

    const split = (line: string) =>
      line.split("\t").length > 1 ? line.split("\t") : line.split(",");

    let finalColumns: any[] = replaceData ? [] : activePage?.columns || [];
    const firstParts = split(lines[0]);
    let startIndex = 0;

    let dispositionIndex = -1;
    let remarksIndex = -1;
    const ignoredIndices = new Set<number>();

    let isHeaderRow = false;
    if (finalColumns.length === 0) {
      isHeaderRow = true;
    } else if (
      firstParts[0]?.trim().toLowerCase() === finalColumns[0]?.name?.toLowerCase() ||
      firstParts[0]?.trim() === "#"
    ) {
      isHeaderRow = true;
    }

    if (isHeaderRow) {
      startIndex = 1;
      if (finalColumns.length === 0) {
        firstParts.forEach((headerRaw, idx) => {
          const header = headerRaw.trim();
          const headerLower = header.toLowerCase();
          if (headerLower === "disposition") dispositionIndex = idx;
          else if (headerLower === "remarks" || headerLower === "feedback_notes") remarksIndex = idx;
          else if (headerLower === "#") ignoredIndices.add(idx);
          else {
            finalColumns.push({
              key: `col_${idx}`,
              name: header || `Column ${idx + 1}`,
              type: "text",
            });
          }
        });
      } else {
        firstParts.forEach((headerRaw, idx) => {
          const headerLower = headerRaw.trim().toLowerCase();
          if (headerLower === "disposition") dispositionIndex = idx;
          else if (headerLower === "remarks" || headerLower === "feedback_notes") remarksIndex = idx;
          else if (headerLower === "#") ignoredIndices.add(idx);
        });
      }
    }

    const newRows = lines.slice(startIndex).map((line, rowIndex) => {
      const parts = split(line);
      const rowObj: any = { id: `row_${Date.now()}_${rowIndex}` };

      if (isHeaderRow) {
        // Read data using the mapped indices
        finalColumns.forEach((col) => {
          // find the idx in firstParts for this col key
          const colIdx = parseInt(col.key.split('_')[1]);
          if (!isNaN(colIdx) && parts[colIdx] !== undefined) {
            rowObj[col.key] = parts[colIdx]?.trim() || "";
          }
        });
        if (dispositionIndex !== -1 && parts[dispositionIndex] !== undefined) {
          rowObj.disposition = parts[dispositionIndex]?.trim() || "";
        }
        if (remarksIndex !== -1 && parts[remarksIndex] !== undefined) {
          rowObj.feedback_notes = parts[remarksIndex]?.trim() || "";
        }
      } else {
        // No headers, just map sequentially to finalColumns
        finalColumns.forEach((col, idx) => {
          rowObj[col.key] = parts[idx]?.trim() || "";
        });
      }
      return rowObj;
    });

    const updatedRows = replaceData
      ? newRows
      : [...(activePage?.rows || []), ...newRows];

    setUploading(true);
    try {
      const res = await api.patch(`/notion-pages/${selectedPageId}`, {
        columns: finalColumns,
        rows: updatedRows,
      });
      setActivePage(res.data?.data ?? res.data);
      setUploadOpen(false);
      setPastedData("");
      setReplaceData(false);
      notify(
        `${newRows.length} ${newRows.length === 1 ? "lead" : "leads"} added`
      );
    } catch (e: any) {
      console.error(e);
      notify(
        e?.response?.data?.message || "Upload failed. Check the format and retry.",
        "error"
      );
    } finally {
      setUploading(false);
    }
  };

  const handleClearData = async () => {
    if (!selectedPageId) return;
    setClearing(true);
    try {
      const res = await api.patch(`/notion-pages/${selectedPageId}`, {
        columns: [],
        rows: [],
      });
      setActivePage(res.data?.data ?? res.data);
      setClearOpen(false);
      notify("All rows removed");
    } catch (e) {
      console.error(e);
      notify("Couldn’t clear the data.", "error");
    } finally {
      setClearing(false);
    }
  };

  const handleSaveRemark = async (rowIndex: number, value: string) => {
    if (!activePage || !selectedPageId) return;
    const remark = value.trim();

    const updatedRows = [...(activePage?.rows || [])];
    if (!updatedRows[rowIndex]) return;
    const row = { ...updatedRows[rowIndex] };

    if ((row.feedback_notes || "") === remark) return;

    if (savingRemarksRef.current.has(rowIndex)) return;
    savingRemarksRef.current.add(rowIndex);

    row.feedback_notes = remark;
    updatedRows[rowIndex] = row;

    // Optimistic UI update for instant feedback
    setActivePage({ ...activePage, rows: updatedRows });
    setRowsData(updatedRows);

    try {
      try {
        await api.patch(`/notion-pages/${selectedPageId}/row-field`, {
          rowIndex,
          rowId: row.id,
          field: "feedback_notes",
          value: remark,
        });
      } catch {
        await api.patch(`/notion-pages/${selectedPageId}`, {
          rows: updatedRows,
        });
      }
      notify("Remark saved");
    } catch (e) {
      console.error(e);
      notify("Couldn’t save the remark.", "error");
      await fetchPageDetails(selectedPageId);
    } finally {
      savingRemarksRef.current.delete(rowIndex);
    }
  };

  const handleSaveDisposition = async (rowIndex: number, value: string) => {
    if (!activePage || !selectedPageId) return;

    const updatedRows = [...(activePage.rows || [])];
    if (!updatedRows[rowIndex]) return;
    const row = { ...updatedRows[rowIndex] };

    if ((row.disposition || "") === value) return;

    row.disposition = value;
    updatedRows[rowIndex] = row;

    // Optimistic UI update for instant feedback
    setRowsData(updatedRows);
    setActivePage({ ...activePage, rows: updatedRows });

    try {
      try {
        await api.patch(`/notion-pages/${selectedPageId}/row-field`, {
          rowIndex,
          rowId: row.id,
          field: "disposition",
          value,
        });
      } catch {
        await api.patch(`/notion-pages/${selectedPageId}`, {
          rows: updatedRows,
        });
      }
      notify(`Disposition saved: ${value}`);
    } catch (e) {
      console.error(e);
      notify("Couldn’t save disposition.", "error");
      await fetchPageDetails(selectedPageId);
    }
  };

  /* ---------------- derived ---------------- */

  const pageColumns = Array.isArray(activePage?.columns) ? activePage.columns : [];

  const categoryCounts = useMemo(() => {
    const counts: Record<DispositionCategory, number> = {
      ALL: Array.isArray(rowsData) ? rowsData.length : 0,
      INTERESTED: 0,
      FOLLOWUP: 0,
      RINGING: 0,
      NOT_INTERESTED: 0,
      PENDING: 0,
    };

    (Array.isArray(rowsData) ? rowsData : []).forEach((row) => {
      if (!row || typeof row !== "object") return;
      const cat = getDispositionConfig(row.disposition).category;
      counts[cat] = (counts[cat] || 0) + 1;
    });

    return counts;
  }, [rowsData]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const safeRows = Array.isArray(rowsData) ? rowsData : [];
    return safeRows
      .map((row, i) => ({ row, i }))
      .filter(({ row }) => {
        if (!row || typeof row !== "object") return false;
        // 1. Search Query
        if (q) {
          const inColumns = pageColumns.some((col: any) =>
            col && col.key && String(row[col.key] ?? "").toLowerCase().includes(q)
          );
          const inDisp = String(row.disposition ?? "").toLowerCase().includes(q);
          const inRemarks = String(row.feedback_notes ?? "").toLowerCase().includes(q);
          if (!inColumns && !inDisp && !inRemarks) return false;
        }

        // 2. Simple Category Filter
        if (selectedCategory !== "ALL") {
          const rowCat = getDispositionConfig(row.disposition).category;
          if (rowCat !== selectedCategory) return false;
        }

        return true;
      });
  }, [rowsData, searchQuery, pageColumns, selectedCategory]);

  const workspaceName =
    treeData?.teamName ||
    currentUser?.teamName ||
    currentUser?.team?.name ||
    (isAdmin
      ? "CRM Workspace"
      : isTeamLeader || isManager
      ? `${currentUser?.firstName || "My"}’s Team`
      : "CRM Workspace");
  const initials = workspaceName.charAt(0).toUpperCase() || "W";
  const avatarColor = hashColor(workspaceName || "workspace");

  const paginatedRows = useMemo(() => {
    if (!Array.isArray(filteredRows)) return [];
    return filteredRows.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);
  }, [filteredRows, page, rowsPerPage]);

  const handleChangePage = (event: unknown, newPage: number) => {
    setPage(newPage);
  };

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    setRowsPerPage(parseInt(event.target.value, 10));
    setPage(0);
  };

  useEffect(() => {
    setPage(0);
  }, [searchQuery, selectedPageId, selectedCategory]);

  useEffect(() => {
    setSelectedCategory("ALL");
    setSearchQuery("");
  }, [selectedPageId]);

  /* ---------------- sidebar tree ---------------- */

  const renderTreeNodes = (nodes: NotionPageItem[], depth = 0) => {
    if (!Array.isArray(nodes)) return null;
    const q = sidebarQuery.trim().toLowerCase();
    return nodes
      .filter((node) => node && matchesQuery(node, q))
      .map((node) => {
        const nodeKey = node._id || node.id || `node-${Math.random()}`;
        const hasChildren = !!node.children?.length;
        const isExpanded = q ? true : expandedNodes[nodeKey] === true;
        const isSelected = selectedPageId === nodeKey;

        return (
          <Box key={nodeKey}>
            <Stack
              className="tree-row"
              direction="row"
              onClick={() => handleSelectPage(node)}
              sx={{
                alignItems: "center",
                gap: 0.75,
                height: 34,
                pl: 0.75 + depth * 1.25,
                pr: 0.75,
                mx: 0.75,
                my: 0.3,
                borderRadius: "8px",
                cursor: "pointer",
                bgcolor: isSelected ? "rgba(79, 70, 229, 0.09)" : "transparent",
                color: isSelected ? c.accent : c.textMain,
                border: isSelected ? "1px solid rgba(79, 70, 229, 0.2)" : "1px solid transparent",
                transition: "all 140ms ease",
                "&:hover": {
                  bgcolor: isSelected ? "rgba(79, 70, 229, 0.12)" : "rgba(241, 245, 249, 0.9)",
                  transform: "translateX(2px)",
                },
                "&:focus-visible": {
                  outline: `2px solid ${c.accent}`,
                  outlineOffset: 1,
                },
              }}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSelectPage(node);
              }}
            >
              <IconButton
                size="small"
                aria-label={isExpanded ? "Collapse" : "Expand"}
                onClick={(e) => {
                  e.stopPropagation();
                  setExpandedNodes((p) => ({ ...p, [nodeKey]: !isExpanded }));
                }}
                sx={{
                  p: 0.3,
                  color: isSelected ? c.accent : c.textFaint,
                  visibility: hasChildren ? "visible" : "hidden",
                  "&:hover": { bgcolor: "rgba(0,0,0,0.04)" },
                }}
              >
                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </IconButton>

              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 22,
                  height: 22,
                  borderRadius: "5px",
                  bgcolor: isSelected ? "rgba(79, 70, 229, 0.15)" : "transparent",
                  color: isSelected ? c.accent : c.textMuted,
                  flexShrink: 0,
                }}
              >
                {node.pageType === "SHEET" ? (
                  <TableIcon size={14} />
                ) : (
                  <FileText size={14} />
                )}
              </Box>

              <Typography
                noWrap
                sx={{
                  fontSize: "13px",
                  fontWeight: isSelected ? 650 : 450,
                  flexGrow: 1,
                  letterSpacing: "-0.05px",
                  color: isSelected ? "#3730a3" : c.textMain,
                }}
              >
                {node.title}
              </Typography>

              {canCreatePage && canEdit(nodeKey) && (
                <Tooltip title="Add a page inside" placement="top" arrow>
                  <IconButton
                    size="small"
                    aria-label="Add a page inside"
                    onClick={(e) => {
                      e.stopPropagation();
                      openCreateDialog(nodeKey);
                    }}
                    sx={{
                      p: 0.3,
                      color: c.textMuted,
                      opacity: 0,
                      borderRadius: "4px",
                      ".tree-row:hover &": { opacity: 1 },
                      "&:focus-visible": { opacity: 1 },
                      "&:hover": { bgcolor: "rgba(0,0,0,0.06)", color: c.accent },
                    }}
                  >
                    <Plus size={14} />
                  </IconButton>
                </Tooltip>
              )}
            </Stack>

            {hasChildren && isExpanded && renderTreeNodes(node.children!, depth + 1)}
          </Box>
        );
      });
  };

  const sectionLabel = (text: string) => (
    <Typography
      sx={{
        color: c.textMuted,
        fontWeight: 700,
        fontSize: "11px",
        textTransform: "uppercase",
        letterSpacing: "0.05em",
        px: 2,
        mb: 0.75,
        display: "block",
      }}
    >
      {text}
    </Typography>
  );

  /* ---------------- render ---------------- */

  return (
    <Box
      sx={{
        display: "flex",
        height: "calc(100vh - 144px)",
        bgcolor: c.bg,
        fontFamily: FONT_SANS,
        color: c.textMain,
        "@media (prefers-reduced-motion: no-preference)": {
          "& .tree-row, & button": { transition: "background-color 120ms ease" },
        },
      }}
    >
      {/* ============================ Sidebar ============================ */}
      <Box
        id="notion-sidebar"
        component="nav"
        sx={{
          width: { xs: "100%", md: 268 },
          flexShrink: 0,
          bgcolor: c.sidebarBg,
          borderRight: { md: `1px solid ${c.border}` },
          display: isSidebarOpen ? "flex" : "none",
          flexDirection: "column",
          position: { xs: "fixed", md: "static" },
          inset: { xs: 0, md: "auto" },
          zIndex: { xs: 50, md: 1 },
          boxShadow: { xs: "0 20px 25px -5px rgba(0, 0, 0, 0.2)", md: "none" },
        }}
      >
        <Stack
          direction="row"
          sx={{
            alignItems: "center",
            justifyContent: "space-between",
            p: 1.25,
            mx: 1,
            mt: 1,
            mb: 0.5,
            borderRadius: "10px",
            bgcolor: "#ffffff",
            border: `1px solid ${c.border}`,
            boxShadow: "0 1px 3px rgba(0,0,0,0.02)",
            cursor: "pointer",
            transition: "all 0.18s ease",
            "&:hover": {
              borderColor: c.borderStrong,
              boxShadow: "0 2px 6px rgba(0,0,0,0.05)",
            },
          }}
        >
          <Stack direction="row" sx={{ alignItems: "center", gap: 1.25, minWidth: 0, flexGrow: 1 }}>
            <Box
              sx={{
                width: 30,
                height: 30,
                borderRadius: "8px",
                background: "linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)",
                color: "#fff",
                display: "grid",
                placeItems: "center",
                fontSize: 13,
                fontWeight: 700,
                flexShrink: 0,
                boxShadow: "0 2px 5px rgba(79, 70, 229, 0.3)",
              }}
            >
              {initials}
            </Box>
            <Box sx={{ minWidth: 0, flexGrow: 1 }}>
              <Typography
                noWrap
                sx={{ fontWeight: 600, fontSize: "13px", letterSpacing: "-0.1px", color: c.textMain, lineHeight: 1.2 }}
              >
                {workspaceName}
              </Typography>
              <Stack direction="row" sx={{ alignItems: "center", gap: 0.5, mt: 0.2 }}>
                <Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: c.success }} />
                <Typography sx={{ fontSize: "11px", color: c.textMuted, fontWeight: 500 }}>
                  Enterprise Workspace
                </Typography>
              </Stack>
            </Box>
          </Stack>
          <IconButton
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              setIsSidebarOpen(false);
            }}
            sx={{ display: { xs: "inline-flex", md: "none" }, color: c.textMuted }}
          >
            <X size={18} />
          </IconButton>
        </Stack>

        <Stack
          direction="row"
          sx={{
            alignItems: "center",
            gap: 1,
            height: 34,
            px: 1.25,
            mx: 1,
            mt: 0.75,
            mb: 1.25,
            borderRadius: "8px",
            border: `1px solid ${c.border}`,
            bgcolor: "#ffffff",
            boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
            color: c.textMuted,
            transition: "all 0.15s ease",
            "&:hover": { borderColor: c.borderStrong },
            "&:focus-within": { borderColor: c.accent, boxShadow: "0 0 0 3px rgba(79, 70, 229, 0.12)" },
          }}
        >
          <Search size={14} color={c.textFaint} />
          <InputBase
            placeholder="Search sheets, pages..."
            value={sidebarQuery}
            onChange={(e) => setSidebarQuery(e.target.value)}
            sx={{ fontSize: "12px", color: c.textMain, flexGrow: 1 }}
          />
          {sidebarQuery && (
            <IconButton
              size="small"
              aria-label="Clear"
              onClick={() => setSidebarQuery("")}
              sx={{ p: 0.2, color: c.textFaint }}
            >
              <X size={13} />
            </IconButton>
          )}
        </Stack>

        <Box sx={{ flexGrow: 1, overflowY: "auto", pb: 2 }}>
          {sectionLabel("Shared")}
          {treeData?.shared?.length ? (
            renderTreeNodes(treeData.shared)
          ) : (
            <Typography sx={{ px: 2, fontSize: "12.5px", color: c.textFaint }}>
              Nothing here yet
            </Typography>
          )}

          {Array.isArray(treeData?.workspace) && treeData.workspace.length > 0 && (
            <Box sx={{ mt: 2.5 }}>
              {sectionLabel("Workspace")}
              {renderTreeNodes(treeData.workspace)}
            </Box>
          )}

          <Box sx={{ mt: 2.5 }}>
            {sectionLabel("Private")}
            {treeData?.private?.length ? (
              renderTreeNodes(treeData.private)
            ) : (
              <Typography sx={{ px: 2, fontSize: "12.5px", color: c.textFaint }}>
                Nothing here yet
              </Typography>
            )}
          </Box>
        </Box>

        <Divider sx={{ borderColor: c.border }} />
        <Box sx={{ p: 1, display: "flex", flexDirection: "column", gap: 0.5 }}>
          <Button
            id="notion-add-page-btn"
            fullWidth
            startIcon={<Plus size={15} />}
            onClick={() => openCreateDialog(undefined)}
            sx={{
              justifyContent: "flex-start",
              textTransform: "none",
              color: c.accent,
              fontSize: "13px",
              fontWeight: 600,
              py: 0.8,
              px: 1.5,
              borderRadius: "8px",
              bgcolor: "rgba(79, 70, 229, 0.05)",
              "&:hover": { bgcolor: "rgba(79, 70, 229, 0.12)", color: c.accentHover },
            }}
          >
            New page
          </Button>
          {user?.role && ["SUPER_ADMIN", "ADMIN"].includes(user.role) && (
            <Button
              fullWidth
              startIcon={<Trash2 size={15} />}
              onClick={() => setTrashOpen(true)}
              sx={{
                justifyContent: "flex-start",
                textTransform: "none",
                color: c.textMuted,
                fontSize: "13px",
                fontWeight: 500,
                py: 0.8,
                px: 1.5,
                borderRadius: "8px",
                "&:hover": { bgcolor: c.hover, color: c.danger },
              }}
            >
              Trash
            </Button>
          )}
        </Box>
      </Box>

      {/* ========================= Main column ========================= */}
      <Box
        id="notion-main-view"
        onScroll={(e) => setScrolled((e.target as HTMLElement).scrollTop > 4)}
        sx={{ flexGrow: 1, display: "flex", flexDirection: "column", overflowY: "auto", width: isSidebarOpen ? { xs: "none", md: "calc(100% - 264px)" } : "100%" }}
      >
        {/* Topbar */}
        <Stack
          direction="row"
          sx={{
            justifyContent: "space-between",
            alignItems: "center",
            height: 52,
            px: { xs: 2, md: 3 },
            position: "sticky",
            top: 0,
            zIndex: 10,
            bgcolor: "rgba(255, 255, 255, 0.85)",
            backdropFilter: "blur(12px)",
            borderBottom: `1px solid ${c.border}`,
          }}
        >
          <Stack
            direction="row"
            sx={{ alignItems: "center", gap: 0.75, color: c.textMuted, minWidth: 0, overflow: "hidden" }}
          >
            {!isSidebarOpen && (
              <IconButton
                sx={{
                  mr: 1,
                  p: 0.6,
                  borderRadius: "8px",
                  bgcolor: "rgba(241, 245, 249, 0.8)",
                  "&:hover": { bgcolor: c.hover, color: c.accent },
                }}
                onClick={() => setIsSidebarOpen(true)}
              >
                <ChevronRight size={18} />
              </IconButton>
            )}
            {breadcrumbs.length > 0 ? (
              breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={crumb.id || crumb._id}>
                  {idx > 0 && <Typography sx={{ color: c.textFaint, fontSize: "13px" }}>/</Typography>}
                  {idx === breadcrumbs.length - 1 && editable ? (
                    <InputBase
                      value={selectedPageTitle}
                      onChange={(e) => setSelectedPageTitle(e.target.value)}
                      onBlur={(e) => handleRenamePage(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                        if (e.key === "Escape") {
                          setSelectedPageTitle(activePage?.title || crumb.title);
                          (e.target as HTMLInputElement).blur();
                        }
                      }}
                      sx={{
                        color: c.textMain,
                        fontSize: "13.5px",
                        fontWeight: 600,
                        minWidth: 80,
                        px: 1,
                        py: 0.25,
                        borderRadius: "6px",
                        bgcolor: "rgba(241, 245, 249, 0.6)",
                        "&:hover, &.Mui-focused": { bgcolor: "#ffffff", boxShadow: "0 0 0 1.5px #cbd5e1" },
                      }}
                    />
                  ) : (
                    <Typography
                      noWrap
                      onClick={() => {
                        if (idx !== breadcrumbs.length - 1) {
                          const node = breadcrumbs[idx];
                          const id = node.id || node._id;
                          if (id) {
                            setSelectedPageTitle(node.title);
                            setSelectedPageId(id);
                            setSearchQuery("");
                            setLoadingPage(true);
                            setIsSidebarOpen(false);
                            fetchPageDetails(id).finally(() => setLoadingPage(false));
                          }
                        }
                      }}
                      sx={{
                        fontSize: "13px",
                        fontWeight: idx === breadcrumbs.length - 1 ? 600 : 450,
                        color: idx === breadcrumbs.length - 1 ? c.textMain : c.textMuted,
                        px: 0.75,
                        py: 0.3,
                        borderRadius: "5px",
                        cursor: idx === breadcrumbs.length - 1 ? "default" : "pointer",
                        "&:hover": idx === breadcrumbs.length - 1 ? {} : { bgcolor: c.hover, color: c.textMain },
                        maxWidth: "150px",
                      }}
                    >
                      {idx === breadcrumbs.length - 1 ? selectedPageTitle : crumb.title}
                    </Typography>
                  )}
                </React.Fragment>
              ))
            ) : selectedPageId ? (
              <>
                <Typography
                  noWrap
                  sx={{
                    fontSize: "13px",
                    px: 0.5,
                    borderRadius: "4px",
                    color: c.textMuted,
                  }}
                >
                  {workspaceName}
                </Typography>
                <Typography sx={{ color: c.textFaint, fontSize: "13px" }}>/</Typography>
                <Typography noWrap sx={{ color: c.textMain, fontSize: "13px", fontWeight: 600 }}>
                  {selectedPageTitle}
                </Typography>
              </>
            ) : (
              <Typography
                noWrap
                sx={{
                  fontSize: "13px",
                  px: 0.5,
                  borderRadius: "4px",
                  color: c.textMain,
                  fontWeight: 600,
                }}
              >
                {workspaceName}
              </Typography>
            )}
          </Stack>

          <Stack direction="row" sx={{ alignItems: "center", gap: 0.75 }}>
            <Button
              startIcon={<Share2 size={14} />}
              onClick={handleShareClick}
              sx={{
                color: c.textMuted,
                textTransform: "none",
                fontSize: "12.5px",
                fontWeight: 600,
                minWidth: 0,
                px: 1.5,
                py: 0.5,
                borderRadius: "7px",
                border: `1px solid ${c.border}`,
                bgcolor: "#ffffff",
                boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
                "&:hover": { bgcolor: c.hover, color: c.textMain, borderColor: c.borderStrong },
              }}
            >
              Share
            </Button>
            {selectedPageId && !selectedPageId.startsWith("user_") && (
              <Tooltip title="Page Activity Log" placement="bottom" arrow>
                <IconButton
                  size="small"
                  aria-label="Activity log"
                  onClick={() => setActivityLogOpen(true)}
                  sx={{
                    color: c.textMuted,
                    borderRadius: "7px",
                    border: `1px solid ${c.border}`,
                    bgcolor: "#ffffff",
                    p: 0.6,
                    "&:hover": { bgcolor: c.hover, color: c.accent, borderColor: c.borderStrong },
                  }}
                >
                  <Activity size={16} />
                </IconButton>
              </Tooltip>
            )}
            <IconButton
              size="small"
              aria-label="More actions"
              onClick={(e) => setPageMenuAnchor(e.currentTarget)}
              sx={{
                color: c.textMuted,
                borderRadius: "7px",
                border: `1px solid ${c.border}`,
                bgcolor: "#ffffff",
                p: 0.6,
                "&:hover": { bgcolor: c.hover, color: c.textMain, borderColor: c.borderStrong },
              }}
            >
              <MoreHorizontal size={17} />
            </IconButton>
          </Stack>
        </Stack>

        <Menu
          anchorEl={pageMenuAnchor}
          open={!!pageMenuAnchor}
          onClose={() => setPageMenuAnchor(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
          slotProps={{
            paper: {
              sx: {
                minWidth: 210,
                borderRadius: "10px",
                border: `1px solid ${c.border}`,
                boxShadow: "0 10px 30px rgba(15, 15, 15, 0.12)",
                "& .MuiMenuItem-root": { fontSize: "13.5px", gap: 1.25, py: 0.9 },
              },
            }
          }}
        >
          {canCreatePage && (
            <MenuItem
              onClick={() => {
                setPageMenuAnchor(null);
                openCreateDialog(selectedPageId || undefined);
              }}
              disabled={!editable}
            >
              <Plus size={15} /> Add a page inside
            </MenuItem>
          )}
          <MenuItem
            onClick={() => {
              setPageMenuAnchor(null);
              setUploadOpen(true);
            }}
            disabled={!editable || !canUploadData || activePage?.pageType !== "SHEET"}
          >
            <TableIcon size={15} /> Paste leads
          </MenuItem>
          <Divider sx={{ borderColor: c.border }} />
          <MenuItem
            onClick={() => {
              setPageMenuAnchor(null);
              setClearOpen(true);
            }}
            disabled={!editable || !rowsData.length}
            sx={{ color: c.danger }}
          >
            <Trash2 size={15} /> Remove all rows
          </MenuItem>

          {!isSyntheticNode && (r === "MANAGER" || r === "TEAM_LEADER" || r === "SUPER_ADMIN" || r === "ADMIN") && (
            <MenuItem
              onClick={() => {
                setPageMenuAnchor(null);
                setAssignOpen(true);
              }}
              disabled={!editable}
            >
              <UserPlus size={15} /> Assign page
            </MenuItem>
          )}

          {!isSyntheticNode && (r === "SUPER_ADMIN" || r === "ADMIN") && (
            <MenuItem
              onClick={() => {
                setPageMenuAnchor(null);
                setDeleteOpen(true);
              }}
              sx={{ color: c.danger }}
            >
              <Trash2 size={15} /> Delete page
            </MenuItem>
          )}
        </Menu>

        {/* Page body */}
        <Box
          sx={{
            px: { xs: 1.5, sm: 3, md: 8, lg: 12 },
            pt: { xs: 2.5, md: 5 },
            pb: 10,
            width: "100%",
            maxWidth: 1180,
            mx: "auto",
          }}
        >
          {loadingPage || deleting ? (
            <Stack sx={{ alignItems: "center", justifyContent: "center", height: "45vh" }}>
              <CircularProgress size={32} sx={{ color: c.accent }} />
            </Stack>
          ) : !selectedPageId ? (
            <Box
              sx={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                minHeight: "55vh",
                textAlign: "center",
                px: 2,
              }}
            >
              <Box
                sx={{
                  width: 64,
                  height: 64,
                  borderRadius: "16px",
                  background: "linear-gradient(135deg, rgba(79, 70, 229, 0.1) 0%, rgba(99, 102, 241, 0.15) 100%)",
                  display: "grid",
                  placeItems: "center",
                  color: c.accent,
                  mb: 2,
                  boxShadow: "0 4px 14px rgba(79, 70, 229, 0.12)",
                }}
              >
                <FileSpreadsheet size={32} />
              </Box>
              <Typography sx={{ fontSize: "20px", fontWeight: 700, color: c.textMain, mb: 0.75, letterSpacing: "-0.3px" }}>
                Select a page or lead sheet
              </Typography>
              <Typography sx={{ fontSize: "14px", color: c.textMuted, maxWidth: 460, mb: 3.5, lineHeight: 1.5 }}>
                Choose an existing sheet from the left navigation tree, or create a brand new workspace page to manage calling leads.
              </Typography>

              <Stack direction="row" spacing={1.5}>
                <Button
                  variant="contained"
                  disableElevation
                  startIcon={<Plus size={16} />}
                  onClick={() => openCreateDialog(undefined)}
                  sx={primaryBtn}
                >
                  Create New Page
                </Button>
                {!isSidebarOpen && (
                  <Button
                    variant="outlined"
                    startIcon={<ChevronRight size={16} />}
                    onClick={() => setIsSidebarOpen(true)}
                    sx={outlineBtn}
                  >
                    Open Workspace Tree
                  </Button>
                )}
              </Stack>
            </Box>
          ) : (
            <>
              {/* Title block */}
              <Box className="title-block" sx={{ mb: 3 }}>
                <InputBase
                  value={selectedPageTitle}
                  onChange={(e) => setSelectedPageTitle(e.target.value)}
                  onBlur={() => {
                    if (selectedPageId && !selectedPageId.startsWith("user_")) {
                      updatePageTitle(selectedPageId, selectedPageTitle.trim() || "Untitled");
                    }
                  }}
                  placeholder="Untitled"
                  readOnly={!editable}
                  sx={{
                    width: "100%",
                    fontFamily: FONT_SANS,
                    fontWeight: 750,
                    fontSize: { xs: "28px", md: "34px" },
                    lineHeight: 1.2,
                    letterSpacing: "-0.6px",
                    color: c.textMain,
                    "& input": { p: 0 },
                    "& input::placeholder": { color: "rgba(55,53,47,0.2)", opacity: 1 },
                  }}
                />

                {/* Page meta badges */}
                <Stack
                  direction="row"
                  sx={{ alignItems: "center", gap: 1.25, mt: 1.5, flexWrap: "wrap" }}
                >
                  <Box
                    sx={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 0.6,
                      px: 1.2,
                      py: 0.4,
                      borderRadius: "6px",
                      bgcolor: "rgba(79, 70, 229, 0.08)",
                      color: c.accent,
                      fontSize: "12px",
                      fontWeight: 600,
                    }}
                  >
                    <TableIcon size={13} />
                    <span>
                      {rowsData.length
                        ? `${rowsData.length} ${rowsData.length === 1 ? "lead" : "leads"}`
                        : "No leads"}
                    </span>
                  </Box>

                  {pageColumns.length > 0 && (
                    <Box
                      sx={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 0.6,
                        px: 1.2,
                        py: 0.4,
                        borderRadius: "6px",
                        bgcolor: "rgba(241, 245, 249, 0.8)",
                        color: c.textMuted,
                        fontSize: "12px",
                        fontWeight: 500,
                        border: `1px solid ${c.border}`,
                      }}
                    >
                      <Layers size={13} />
                      <span>{pageColumns.length} columns</span>
                    </Box>
                  )}

                  <Box
                    sx={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 0.6,
                      px: 1.2,
                      py: 0.4,
                      borderRadius: "6px",
                      bgcolor: editable ? "rgba(16, 185, 129, 0.08)" : "rgba(241, 245, 249, 0.8)",
                      color: editable ? "#059669" : c.textMuted,
                      fontSize: "12px",
                      fontWeight: 500,
                      border: `1px solid ${editable ? "rgba(16, 185, 129, 0.2)" : c.border}`,
                    }}
                  >
                    <CheckCircle2 size={13} />
                    <span>{editable ? "Full Access" : "Read Only"}</span>
                  </Box>
                </Stack>

                {/* Actions */}
                {editable && (
                  <Stack
                    direction="row"
                    sx={{
                      gap: 1,
                      flexWrap: "wrap",
                      mt: 2.5,
                      pb: 2.5,
                      borderBottom: `1px solid ${c.border}`,
                    }}
                  >
                    {canCreatePage && (
                      <Button
                        size="small"
                        startIcon={<Plus size={15} />}
                        onClick={() => openCreateDialog(selectedPageId || undefined)}
                        sx={outlineBtn}
                      >
                        Add a page inside
                      </Button>
                    )}
                    {activePage?.pageType === "SHEET" && (
                      <>
                        {canUploadData && (
                          <Button
                            size="small"
                            startIcon={<TableIcon size={15} />}
                            onClick={() => setUploadOpen(true)}
                            sx={outlineBtn}
                          >
                            Paste leads
                          </Button>
                        )}
                        {isAdmin && rowsData.length > 0 && (
                          <Button
                            size="small"
                            startIcon={<Download size={15} />}
                            onClick={handleExportData}
                            sx={outlineBtn}
                          >
                            Export sheet
                          </Button>
                        )}
                        {rowsData.length > 0 && (
                          <Button
                            size="small"
                            startIcon={<Trash2 size={15} />}
                            onClick={() => setClearOpen(true)}
                            sx={{
                              ...outlineBtn,
                              color: c.danger,
                              "&:hover": {
                                bgcolor: c.dangerSoft,
                                borderColor: "rgba(213,73,63,0.4)",
                              },
                            }}
                          >
                            Remove all rows
                          </Button>
                        )}
                      </>
                    )}
                  </Stack>
                )}
              </Box>

              {/* Sheet */}
              {activePage?.pageType === "SHEET" &&
                (loadingPage ? (
                  <Stack sx={{ gap: 1 }}>
                    {[...Array(6)].map((_, i) => (
                      <Skeleton
                        key={i}
                        variant="rounded"
                        height={36}
                        sx={{ bgcolor: c.hover }}
                      />
                    ))}
                  </Stack>
                ) : rowsData.length > 0 && pageColumns.length > 0 ? (
                  <Box>
                    <NotionSegmentFilterBar
                      searchQuery={searchQuery}
                      onSearchChange={setSearchQuery}
                      selectedCategory={selectedCategory}
                      onSelectCategory={setSelectedCategory}
                      counts={categoryCounts}
                      totalRows={rowsData.length}
                      filteredCount={filteredRows.length}
                      isAdmin={isAdmin}
                      canUploadData={canUploadData}
                      onOpenUpload={() => setUploadOpen(true)}
                      onExport={handleExportData}
                      onOpenClear={() => setClearOpen(true)}
                      onResetFilters={() => {
                        setSelectedCategory("ALL");
                        setSearchQuery("");
                      }}
                    />

                    <TableContainer
                      id="notion-table-container"
                      tabIndex={0}
                      sx={{
                        border: `1px solid ${c.border}`,
                        borderRadius: "10px",
                        maxHeight: "62vh",
                        "&:focus": { outline: "none" }
                      }}
                    >
                      <Table size="small" stickyHeader>
                        <TableHead>
                          <TableRow>
                            <TableCell sx={{ ...headCell, width: 44, textAlign: "right", pr: 1.5 }}>
                              #
                            </TableCell>
                            {pageColumns.map((col: any) => (
                              <TableCell key={col.key} sx={headCell}>
                                {isAdmin ? (
                                  <InputBase
                                    defaultValue={col.name}
                                    onBlur={(e) => {
                                      if (e.target.value !== col.name) {
                                        handleUpdateColumnName(col.key, e.target.value);
                                      }
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        (e.target as HTMLInputElement).blur();
                                      }
                                    }}
                                    sx={{
                                      color: "inherit",
                                      fontSize: "inherit",
                                      fontWeight: "inherit",
                                      fontFamily: "inherit",
                                      "& input": { p: 0, textOverflow: "ellipsis" }
                                    }}
                                  />
                                ) : (
                                  col.name
                                )}
                              </TableCell>
                            ))}
                            <TableCell sx={{ ...headCell, minWidth: 180, textAlign: "left" }}>
                              <span>Disposition</span>
                              <Box component="span" sx={{ color: "#ef4444", fontWeight: 700, ml: 0.5 }}>*</Box>
                            </TableCell>
                            <TableCell
                              sx={{ ...headCell, minWidth: 200, textAlign: "left" }}
                            >
                              Remarks
                            </TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {loadingPage ? (
                            Array.from(new Array(10)).map((_, i) => (
                              <TableRow key={`skeleton-${i}`}>
                                <TableCell sx={{ ...bodyCell, width: 44 }} />
                                {pageColumns.map((col: any) => (
                                  <TableCell key={`skeleton-${col.key}`} sx={bodyCell}>
                                    <Skeleton variant="text" width={`${Math.random() * 40 + 40}%`} animation="wave" />
                                  </TableCell>
                                ))}
                                <TableCell sx={{ ...bodyCell, minWidth: 150 }}>
                                  <Skeleton variant="rectangular" width="100%" height={28} sx={{ borderRadius: 1 }} />
                                </TableCell>
                                <TableCell sx={{ ...bodyCell, minWidth: 200 }}>
                                  <Skeleton variant="text" width="80%" animation="wave" />
                                </TableCell>
                              </TableRow>
                            ))
                          ) : (
                            paginatedRows.map(({ row, i }) => {
                              if (!row) return null;
                              const isPending = isDispositionPending(row.disposition);
                              const dispConfig = getDispositionConfig(row.disposition);

                              return (
                                <TableRow
                                  key={row.id || `row-${i}`}
                                  sx={{
                                    "&:hover": { bgcolor: c.hover },
                                    "&:last-child td": { borderBottom: 0 },
                                    borderLeft: `3.5px solid ${dispConfig.dot}`,
                                    transition: "border-left 0.15s ease",
                                  }}
                                >
                                  <TableCell
                                    sx={{
                                      ...bodyCell,
                                      color: c.textFaint,
                                      fontFamily: FONT_MONO,
                                      fontSize: "12px",
                                      textAlign: "right",
                                      pr: 1.5,
                                    }}
                                  >
                                    {i + 1}
                                  </TableCell>

                                  {pageColumns.map((col: any) => {
                                    if (!col) return null;
                                    const val = row[col.key];
                                    const phoneInfo = detectPhoneNumber(val, col.name || col.key);

                                    return (
                                      <TableCell key={col.key || `col-${Math.random()}`} sx={bodyCell}>
                                        {phoneInfo.isPhone ? (
                                          <NotionPhoneCell
                                            displayPhone={phoneInfo.displayPhone}
                                            dialPhone={phoneInfo.dialPhone}
                                          />
                                        ) : val !== undefined && val !== null && String(val).trim() !== "" ? (
                                          String(val)
                                        ) : (
                                          <Box component="span" sx={{ color: c.textFaint }}>
                                            —
                                          </Box>
                                        )}
                                      </TableCell>
                                    );
                                  })}

                                  {/* MNC Enterprise Disposition Selector */}
                                  <TableCell sx={{ ...bodyCell, textAlign: "left", py: 0.6, width: 205 }}>
                                    <NotionDispositionSelect
                                      value={row.disposition}
                                      onChange={(val) => handleSaveDisposition(i, val)}
                                      disabled={!editable}
                                    />
                                  </TableCell>

                                  <TableCell sx={{ ...bodyCell, textAlign: "left", py: 0.4 }}>
                                    <InputBase
                                      multiline
                                      maxRows={5}
                                      defaultValue={row.feedback_notes || ""}
                                      onBlur={(e) => handleSaveRemark(i, e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter" && !e.shiftKey) {
                                          e.preventDefault();
                                          (e.target as HTMLInputElement).blur();
                                        }
                                      }}
                                      placeholder="Add remark..."
                                      sx={{
                                        fontSize: "13px",
                                        color: c.textMain,
                                        width: "100%",
                                        px: 1.5,
                                        py: 0.75,
                                        borderRadius: "6px",
                                        border: "1px solid transparent",
                                        transition: "all 0.2s ease",
                                        "&:hover": {
                                          bgcolor: "rgba(0,0,0,0.02)",
                                        },
                                        "&.Mui-focused": {
                                          border: `1px solid ${c.border}`,
                                          bgcolor: c.sidebarBg,
                                          boxShadow: "0 2px 6px rgba(0,0,0,0.05)",
                                        },
                                      }}
                                    />
                                  </TableCell>
                                </TableRow>
                              );
                            }))}

                          {!loadingPage && filteredRows.length === 0 && (
                            <TableRow>
                              <TableCell
                                colSpan={pageColumns.length + 3}
                                sx={{ ...bodyCell, textAlign: "center", py: 6, color: c.textMuted }}
                              >
                                <Box sx={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
                                  <Typography sx={{ fontSize: "14.5px", fontWeight: 700, color: c.textMain }}>
                                    No records match current filter
                                  </Typography>
                                  <Typography sx={{ fontSize: "12.5px", color: c.textMuted, maxWidth: 360 }}>
                                    {selectedCategory !== "ALL"
                                      ? `No records found in filter "${selectedCategory}".`
                                      : `No records match search "${searchQuery}".`}
                                  </Typography>
                                  {(selectedCategory !== "ALL" || searchQuery) && (
                                    <Button
                                      size="small"
                                      startIcon={<RotateCcw size={13} />}
                                      onClick={() => {
                                        setSelectedCategory("ALL");
                                        setSearchQuery("");
                                      }}
                                      sx={{ ...outlineBtn, mt: 1, fontSize: "12px", py: 0.45 }}
                                    >
                                      Reset all filters
                                    </Button>
                                  )}
                                </Box>
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </TableContainer>

                    <TablePagination
                      rowsPerPageOptions={[25, 50, 100]}
                      component="div"
                      count={filteredRows.length}
                      rowsPerPage={rowsPerPage}
                      page={page}
                      onPageChange={handleChangePage}
                      onRowsPerPageChange={handleChangeRowsPerPage}
                      sx={{ borderBottom: "none" }}
                    />

                    <Typography
                      sx={{ mt: 1.25, fontSize: "12.5px", color: c.textFaint, px: 0.5 }}
                    >
                      {filteredRows.length}{" "}
                      {filteredRows.length === 1 ? "row" : "rows"}
                      {searchQuery ? ` of ${rowsData.length}` : ""}
                    </Typography>
                  </Box>
                ) : (
                  <Box
                    sx={{
                      display: "grid",
                      placeItems: "center",
                      gap: 1,
                      py: 8,
                      px: 3,
                      border: `1px dashed ${c.borderStrong}`,
                      borderRadius: "12px",
                      bgcolor: c.sidebarBg,
                      textAlign: "center",
                    }}
                  >
                    <Inbox size={26} color={c.textFaint} />
                    <Typography sx={{ fontSize: "14.5px", fontWeight: 600 }}>
                      This sheet is empty
                    </Typography>
                    <Typography
                      sx={{ fontSize: "13.5px", color: c.textMuted, maxWidth: 380 }}
                    >
                      Copy rows straight from Excel or Google Sheets and paste them
                      here. The first row becomes your column names.
                    </Typography>
                    {editable && canUploadData && (
                      <Button
                        variant="contained"
                        disableElevation
                        startIcon={<TableIcon size={15} />}
                        onClick={() => setUploadOpen(true)}
                        sx={{ ...primaryBtn, mt: 1 }}
                      >
                        Paste leads
                      </Button>
                    )}
                  </Box>
                ))}

              {/* Child pages */}
              {activePage?.children?.length > 0 && (
                <Box sx={{ mt: 5 }}>
                  <Typography
                    sx={{ fontSize: "12.5px", color: c.textFaint, fontWeight: 600, mb: 0.75 }}
                  >
                    Pages inside
                  </Typography>
                  {activePage.children.map((child: any) => (
                    <Stack
                      key={child._id || child.id}
                      direction="row"
                      onClick={() => handleSelectPage(child)}
                      sx={{
                        alignItems: "center",
                        gap: 1.25,
                        py: 1,
                        px: 1,
                        mx: -1,
                        borderRadius: "6px",
                        cursor: "pointer",
                        "&:hover": { bgcolor: c.hover },
                      }}
                    >
                      {child.pageType === "SHEET" ? (
                        <TableIcon size={16} color={c.textMuted} />
                      ) : (
                        <FileText size={16} color={c.textMuted} />
                      )}
                      <Typography
                        sx={{
                          fontSize: "14.5px",
                          fontWeight: 500,
                          borderBottom: `1px solid ${c.border}`,
                        }}
                      >
                        {child.title}
                      </Typography>
                    </Stack>
                  ))}
                </Box>
              )}
            </>
          )}
        </Box>
      </Box>

      {/* ========================= Create page ========================= */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        slotProps={{ paper: { sx: dialogPaper(420) } }}
      >
        <DialogTitle sx={dialogTitle}>New page</DialogTitle>
        <DialogContent sx={{ px: 3, pt: 1 }}>
          <Typography sx={{ fontSize: "13.5px", color: c.textMuted, mb: 1.5 }}>
            {createParentId
              ? "This page will live inside the page you selected."
              : "This page will be added to your shared workspace."}
          </Typography>
          <TextField
            fullWidth
            autoFocus
            placeholder="Untitled"
            value={createTitle}
            onChange={(e) => setCreateTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !creating) handleCreatePage();
            }}
            sx={textFieldSx}
          />
        </DialogContent>
        <DialogActions sx={dialogActions}>
          <Button onClick={() => setCreateOpen(false)} sx={ghostBtn}>
            Cancel
          </Button>
          <Button
            variant="contained"
            disableElevation
            onClick={handleCreatePage}
            disabled={creating}
            startIcon={creating ? <CircularProgress size={14} color="inherit" /> : null}
            sx={primaryBtn}
          >
            Create page
          </Button>
        </DialogActions>
      </Dialog>

      {/* ========================= Paste leads ========================= */}
      <Dialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        slotProps={{ paper: { sx: dialogPaper(560) } }}
      >
        <DialogTitle sx={dialogTitle}>Paste leads</DialogTitle>
        <DialogContent sx={{ px: 3, pt: 1 }}>
          <Typography sx={{ fontSize: "13.5px", color: c.textMuted, mb: 1.75 }}>
            Copy a block of cells from Excel or Google Sheets and paste it below.
            Tabs and commas both work as separators.
          </Typography>
          <TextField
            fullWidth
            multiline
            rows={8}
            autoFocus
            placeholder={"ID\tPhone\tName\tPAN\tCity\n1042\t9876543210\tAsha Rao\tABCDE1234F\tNoida"}
            value={pastedData}
            onChange={(e) => setPastedData(e.target.value)}
            sx={{
              ...textFieldSx,
              "& .MuiOutlinedInput-root": {
                ...(textFieldSx["& .MuiOutlinedInput-root"] as object),
                fontFamily: FONT_MONO,
                fontSize: "12.5px",
                lineHeight: 1.7,
                bgcolor: c.sidebarBg,
              },
            }}
          />
          <FormControlLabel
            sx={{ mt: 1.25, ml: 0 }}
            control={
              <Checkbox
                size="small"
                checked={replaceData}
                onChange={(e) => setReplaceData(e.target.checked)}
                sx={{ color: c.borderStrong, "&.Mui-checked": { color: c.accent } }}
              />
            }
            label={
              <Box>
                <Typography sx={{ fontSize: "13.5px", fontWeight: 500 }}>
                  Replace what’s already here
                </Typography>
                <Typography sx={{ fontSize: "12.5px", color: c.textMuted }}>
                  Existing rows and columns are removed first. Feedback on those
                  rows goes with them.
                </Typography>
              </Box>
            }
          />
        </DialogContent>
        <DialogActions sx={dialogActions}>
          <Button onClick={() => setUploadOpen(false)} sx={ghostBtn}>
            Cancel
          </Button>
          <Button
            variant="contained"
            disableElevation
            onClick={handleUpload}
            disabled={!pastedData.trim() || uploading}
            startIcon={uploading ? <CircularProgress size={14} color="inherit" /> : null}
            sx={primaryBtn}
          >
            {replaceData ? "Replace leads" : "Add leads"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ====================== Remove all rows ======================= */}
      <Dialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        slotProps={{ paper: { sx: dialogPaper(420) } }}
      >
        <DialogTitle sx={dialogTitle}>Remove all rows?</DialogTitle>
        <DialogContent sx={{ px: 3, pt: 1 }}>
          <Typography sx={{ fontSize: "13.5px", color: c.textMuted }}>
            This clears all {rowsData.length} rows and their columns from{" "}
            <Box component="span" sx={{ color: c.textMain, fontWeight: 600 }}>
              {selectedPageTitle}
            </Box>
            , including any feedback saved on them. It can’t be undone.
          </Typography>
        </DialogContent>
        <DialogActions sx={dialogActions}>
          <Button onClick={() => setClearOpen(false)} sx={ghostBtn}>
            Keep them
          </Button>
          <Button
            variant="contained"
            disableElevation
            onClick={handleClearData}
            disabled={clearing}
            startIcon={clearing ? <CircularProgress size={14} color="inherit" /> : null}
            sx={{
              ...primaryBtn,
              bgcolor: c.danger,
              "&:hover": { bgcolor: "#b93c33" },
            }}
          >
            Remove all rows
          </Button>
        </DialogActions>
      </Dialog>



      {/* ========================= Delete confirm ========================= */}
      <Dialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        slotProps={{ paper: { sx: dialogPaper(420) } }}
      >
        <DialogTitle sx={dialogTitle}>Delete this page?</DialogTitle>
        <DialogContent sx={{ px: 3, pt: 1 }}>
          <Typography variant="body2" sx={{ color: c.textMuted }}>
            This will permanently delete the page and all of its contents. This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions sx={dialogActions}>
          <Button onClick={() => setDeleteOpen(false)} sx={ghostBtn}>
            Cancel
          </Button>
          <Button
            onClick={async () => {
              if (!selectedPageId) return;
              setDeleting(true);
              try {
                await deletePage(selectedPageId);
                notify("Page deleted successfully", "success");
                setDeleteOpen(false);
              } catch (e: any) {
                notify(e?.message || "Failed to delete page", "error");
              } finally {
                setDeleting(false);
              }
            }}
            disabled={deleting}
            sx={{
              ...primaryBtn,
              bgcolor: c.danger,
              "&:hover": { bgcolor: "#b93c33" },
            }}
          >
            {deleting ? "Deleting..." : "Delete Page"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ========================= Assign page ========================= */}
      <Dialog
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        slotProps={{ paper: { sx: dialogPaper(420) } }}
      >
        <DialogTitle sx={dialogTitle}>Assign Page</DialogTitle>
        <DialogContent sx={{ px: 3, pt: 1 }}>
          <Typography variant="body2" sx={{ color: c.textMuted, mb: 2 }}>
            Assign this page to a team member.
          </Typography>
          <TextField
            select
            fullWidth
            label="Select Team Member"
            value={selectedAssignee}
            onChange={(e) => setSelectedAssignee(e.target.value)}
            size="small"
            sx={{
              "& .MuiOutlinedInput-root": { borderRadius: "8px" },
            }}
          >
            {assignableUsers.map((u) => (
              <MenuItem key={u.id} value={u.id}>
                {u.name}
              </MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions sx={dialogActions}>
          <Button onClick={() => setAssignOpen(false)} sx={ghostBtn}>
            Cancel
          </Button>
          <Button
            onClick={async () => {
              if (!selectedPageId || !selectedAssignee) return;
              setAssigning(true);
              try {
                await assignPage(selectedPageId, selectedAssignee);
                notify("Page assigned successfully", "success");
                setAssignOpen(false);
                setSelectedAssignee("");
              } catch (e: any) {
                notify(e?.message || "Failed to assign page", "error");
              } finally {
                setAssigning(false);
              }
            }}
            disabled={assigning || !selectedAssignee}
            sx={{ ...primaryBtn, bgcolor: c.accent, "&:hover": { bgcolor: c.accentHover } }}
          >
            {assigning ? "Assigning..." : "Assign"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* =========================== Toast ============================ */}

      <TrashDialog open={trashOpen} onClose={() => setTrashOpen(false)} />

      <ActivityLogDialog
        open={activityLogOpen}
        onClose={() => setActivityLogOpen(false)}
        pageId={selectedPageId}
        pageTitle={selectedPageTitle}
      />
    </Box>
  );
}

/* ------------------------------------------------------------------ *
 * Shared style objects
 * ------------------------------------------------------------------ */

const outlineBtn = {
  textTransform: "none",
  fontSize: "13px",
  fontWeight: 500,
  color: c.textMain,
  border: `1px solid ${c.border}`,
  borderRadius: "7px",
  px: 1.5,
  py: 0.6,
  "&:hover": { bgcolor: c.hover, borderColor: c.borderStrong },
} as const;

const primaryBtn = {
  textTransform: "none",
  fontSize: "13.5px",
  fontWeight: 600,
  bgcolor: c.accent,
  color: "#fff",
  borderRadius: "8px",
  px: 2.25,
  py: 0.7,
  boxShadow: "none",
  "&:hover": { bgcolor: c.accentHover, boxShadow: "none" },
  "&.Mui-disabled": { bgcolor: "rgba(35,131,226,0.35)", color: "#fff" },
} as const;

const ghostBtn = {
  textTransform: "none",
  fontSize: "13.5px",
  fontWeight: 500,
  color: c.textMuted,
  borderRadius: "8px",
  px: 1.75,
  "&:hover": { bgcolor: c.hover, color: c.textMain },
} as const;

const dialogPaper = (minWidth: number) =>
({
  bgcolor: c.bg,
  width: "100%",
  maxWidth: minWidth,
  borderRadius: "14px",
  border: `1px solid ${c.border}`,
  boxShadow: "0 16px 48px rgba(15, 15, 15, 0.16)",
} as const);

const dialogTitle = {
  fontFamily: FONT_SANS,
  fontWeight: 600,
  fontSize: "16.5px",
  color: c.textMain,
  px: 3,
  pt: 2.5,
  pb: 0.5,
} as const;

const dialogActions = { px: 3, pb: 2.5, pt: 1.5, gap: 0.5 } as const;

const textFieldSx = {
  "& .MuiOutlinedInput-root": {
    fontSize: "13.5px",
    borderRadius: "9px",
    bgcolor: c.bg,
    "& fieldset": { borderColor: c.border },
    "&:hover fieldset": { borderColor: c.borderStrong },
    "&.Mui-focused fieldset": {
      borderColor: c.accent,
      borderWidth: "1px",
      boxShadow: `0 0 0 3px ${c.accentSoft}`,
    },
  },
} as const;

const headCell = {
  color: "#475569",
  fontWeight: 650,
  fontSize: "12px",
  letterSpacing: "0.02em",
  py: 1.1,
  px: 1.5,
  bgcolor: "#f8fafc",
  borderBottom: "1px solid #e2e8f0",
  whiteSpace: "nowrap",
} as const;

const bodyCell = {
  color: "#1e293b",
  fontSize: "13px",
  py: 0.8,
  px: 1.5,
  borderBottom: "1px solid #f1f5f9",
  maxWidth: 280,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
} as const;