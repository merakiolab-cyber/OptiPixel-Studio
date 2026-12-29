import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, ArrowsClockwise, Check, ImageBroken, Play, Trash, WarningCircle } from '@phosphor-icons/react';
import { ConversionItem } from '../types';
import { formatBytes } from '../utils/converter';

/** Kulaté zaškrtávátko: neaktivní = černé se zeleným okrajem, aktivní = zelené s černým zatržením */
export const RoundCheck: React.FC<{ checked: boolean }> = ({ checked }) => (
  <span
    className={`w-5 h-5 rounded-full border-2 border-[#3ECF8E] flex items-center justify-center shrink-0 transition-colors ${
      checked ? 'bg-[#3ECF8E]' : 'bg-[#0C0D0E]'
    }`}
    aria-hidden="true"
  >
    {checked && <Check className="w-3 h-3 text-[#0C0D0E]" weight="bold" />}
  </span>
);

interface QueueCardProps {
  item: ConversionItem;
  /** Popis výsledku podle aktuálního globálního nastavení (např. "WebP · 82 % · 1920×1080 px") */
  plannedLabel: string;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  onExport: (id: string) => void;
  onDelete: (id: string) => void;
}

export const QueueCard: React.FC<QueueCardProps> = ({ item, plannedLabel, selected, onToggleSelect, onExport, onDelete }) => {
  const isProcessing = item.status === 'processing';
  const origExt = item.originalName.split('.').pop()?.toUpperCase() || 'IMG';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.2 }}
      onClick={() => onToggleSelect(item.id)}
      role="checkbox"
      aria-checked={selected}
      className={`w-full bg-[#121415] border rounded-xl p-3 flex items-center gap-3 shadow-md transition-colors cursor-pointer ${
        selected ? 'border-[#3ECF8E]/70' : 'border-[#232628] hover:border-[#3ECF8E]/30'
      }`}
    >
      <RoundCheck checked={selected} />
      <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#17191A] border border-[#2E3235] shrink-0">
        {item.originalPreview ? (
          <img src={item.originalPreview} alt={item.originalName} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[#5C6064]">
            <ImageBroken className="w-5 h-5" />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <h4 className="text-xs sm:text-sm font-bold text-[#EDEDED] font-mono truncate" title={item.originalName}>
          {item.originalName}
        </h4>
        <div className="text-[11px] font-mono text-[#8E9296]">
          {origExt} · {item.originalWidth}×{item.originalHeight} px · {formatBytes(item.originalSize)}
        </div>
        {item.status === 'error' ? (
          <div className="flex items-center gap-1.5 text-[11px] text-red-400 font-mono">
            <WarningCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{item.error || 'Chyba konverze'}</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#3ECF8E]">
            <ArrowRight className="w-3 h-3 shrink-0" />
            <span className="truncate">{plannedLabel}</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <motion.button
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
          onClick={(e) => { e.stopPropagation(); onExport(item.id); }}
          disabled={isProcessing}
          className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-md ${
            isProcessing
              ? 'bg-[#17191A] text-[#5C6064] border border-[#232628] cursor-not-allowed'
              : 'bg-[#3ECF8E] hover:bg-[#34B27B] text-[#0C0D0E]'
          }`}
        >
          {isProcessing ? <ArrowsClockwise className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
          <span>{isProcessing ? 'Exportuji...' : 'Exportovat'}</span>
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={(e) => { e.stopPropagation(); onDelete(item.id); }}
          disabled={isProcessing}
          className="p-2 rounded-lg bg-[#17191A] hover:bg-red-500/10 text-[#8E9296] hover:text-red-400 border border-[#232628] hover:border-red-500/30 transition-colors disabled:opacity-40"
          title="Odebrat ze seznamu"
        >
          <Trash className="w-4 h-4" />
        </motion.button>
      </div>
    </motion.div>
  );
};
