"use client";

import React from "react";
import {
  FolderInput,
  FolderSync,
  LogOut,
  ExternalLink,
  CheckCircle2,
  HardDrive,
  Sliders,
} from "lucide-react";
import { ActiveSource } from "@/types/driveDirectory";

interface SettingsViewProps {
  activeSource: ActiveSource | null;
  onOpenConnect: () => void;
  onSync: (full: boolean) => void;
  onDisconnect: () => void;
  onOpenPriorityConfig?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  activeSource,
  onOpenConnect,
  onSync,
  onDisconnect,
  onOpenPriorityConfig,
}) => {
  return (
    <div className="space-y-5 max-w-4xl">
      <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-2xs space-y-5">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-blue-600 uppercase tracking-widest block">
                Active Repository
              </span>
              <h3 className="text-base font-bold text-gray-900">
                {activeSource ? activeSource.name : "No Active Drive Connected"}
              </h3>
            </div>
          </div>

          {activeSource && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Connected
            </span>
          )}
        </div>

        {activeSource && (
          <div className="space-y-3 text-xs">
            <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
              <span className="text-gray-500 text-[11px] block uppercase font-bold">
                Google Drive Root Folder URL
              </span>
              <a
                href={activeSource.rootUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline flex items-center gap-1.5 break-all font-medium"
              >
                <span>{activeSource.rootUrl}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                <span className="text-gray-500 text-[10px] block uppercase font-sans font-bold">
                  Folder ID
                </span>
                <span className="text-gray-800 text-xs break-all">
                  {activeSource.rootFolderId}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                <span className="text-gray-500 text-[10px] block uppercase font-sans font-bold">
                  Source Key
                </span>
                <span className="text-gray-800 text-xs break-all">
                  {activeSource.id}
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="pt-2 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenConnect}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            <FolderInput className="w-4 h-4" />
            <span>{activeSource ? "Change Drive Folder" : "Connect Drive Folder"}</span>
          </button>

          <button
            type="button"
            onClick={() => onSync(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            <FolderSync className="w-4 h-4 text-gray-600" />
            <span>Rebuild Full Index</span>
          </button>

          {onOpenPriorityConfig && (
            <button
              type="button"
              onClick={onOpenPriorityConfig}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              <Sliders className="w-4 h-4" />
              <span>Lead Priority Rules</span>
            </button>
          )}

          {activeSource && (
            <button
              type="button"
              onClick={onDisconnect}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer ml-auto"
            >
              <LogOut className="w-4 h-4" />
              <span>Disconnect</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
