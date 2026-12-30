"use client";

import * as React from "react";

import {
  Stack,
  Button,
  TextField,
  InputAdornment,
  Tooltip,
  IconButton,
  Badge,
} from "@mui/material";

import {
  Search,
  Refresh,
  FilterList,
  FileUpload,
  Download,
  Add,
} from "@mui/icons-material";

interface LeadToolbarProps {
  search: string;

  onSearchChange: (
    value: string,
  ) => void;

  onCreate: () => void;

  onRefresh: () => void;

  onFilter: () => void;

  onExport: () => void;

  onBulkUpload: () => void;

  onSyncOms?: () => void;

  activeFilterCount?: number;

  canExport?: boolean;
}

export default function LeadToolbar({
  search,
  onSearchChange,
  onCreate,
  onRefresh,
  onFilter,
  onExport,
  onBulkUpload,
  onSyncOms,
  activeFilterCount = 0,
  canExport = false,
}: LeadToolbarProps) {
  return (
    <Stack
      direction={{
        xs: "column",
        md: "row",
      }}
      spacing={2}
      sx={{
        alignItems: {
          xs: "stretch",
          md: "center",
        },
        justifyContent: "space-between",
        mb: 3,
      }}
    >
      {/* Search */}

      <TextField
        value={search}
        placeholder="Search Lead..."
        size="small"
        onChange={(e) =>
          onSearchChange(
            e.target.value,
          )
        }
        sx={{
          width: {
            xs: "100%",
            md: 350,
          },
        }}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <Search
                  fontSize="small"
                />
              </InputAdornment>
            ),
          },
        }}
      />

      {/* Actions */}

      <Stack
        direction="row"
        spacing={1}
        sx={{ flexWrap: "wrap" }}
      >
        <Tooltip title="Refresh">
          <IconButton
            onClick={
              onRefresh
            }
          >
            <Refresh />
          </IconButton>
        </Tooltip>

        <Tooltip title="Filters">
          <IconButton
            onClick={
              onFilter
            }
          >
            <Badge
              badgeContent={activeFilterCount}
              color="primary"
              invisible={activeFilterCount === 0}
            >
              <FilterList />
            </Badge>
          </IconButton>
        </Tooltip>

        {canExport && (
          <Button
            variant="outlined"
            size="small"
            startIcon={<Download />}
            onClick={onExport}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            Export CSV
          </Button>
        )}

        {/* <Button
          variant="outlined"
          startIcon={
            <FileUpload />
          }
          onClick={
            onBulkUpload
          }
        >
          Bulk Upload
        </Button> */}

        {/* <Button
          variant="outlined"
          startIcon={
            <Refresh />
          }
          onClick={
            onSyncOms
          }
        >
          Sync OMS
        </Button> */}

        {/* <Button
          variant="contained"
          startIcon={<Add />}
          onClick={onCreate}
        >
          New Lead
        </Button> */}
      </Stack>
    </Stack>
  );
}