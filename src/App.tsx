/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback } from 'react';
import JSZip from 'jszip';
import { motion, AnimatePresence } from 'motion/react';
import { Header } from './components/Header';
import { DropZone } from './components/DropZone';
import { ControlPanel } from './components/ControlPanel';
import { SummaryStats } from './components/SummaryStats';
import { ImageCard } from './components/ImageCard';
import { QueueCard, RoundCheck } from './components/QueueCard';
import { ComparisonModal } from './components/ComparisonModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { ConversionIndicator } from './components/ConversionIndicator';
import { ConversionItem, ItemSettings, QualityPreset, TargetFormat, ResizeMode } from './types';
import { 
  formatBytes, 
  determineTargetFormat, 
  convertSingleImage, 
  getImageDimensions,
  getExtension 
} from './utils/converter';
import { DownloadSimple, Play, Trash } from '@phosphor-icons/react';
import { openUrl } from '@tauri-apps/plugin-opener';

const AUTHOR_URL = 'https://merak-visual.vercel.app/';

// V Tauri otevře odkaz v systémovém prohlížeči, v běžném prohlížeči nechá výchozí chování
const handleExternalLink = (e: React.MouseEvent<HTMLAnchorElement>) => {
  if ('__TAURI_INTERNALS__' in window) {
    e.preventDefault();
    openUrl(AUTHOR_URL).catch(err => console.error('Odkaz nelze otevřít:', err));
  }
};

const effQuality = (s: ItemSettings) =>
  s.qualityPreset === 'max' ? 1.0 : s.qualityPreset === 'web' ? 0.82 : s.customQuality;

const calcDims = (s: ItemSettings, origWidth: number, origHeight: number) => {
  if (s.resizeMode === 'scale' && s.scalePercent !== 100) {
    const factor = s.scalePercent / 100;
    return {
      width: Math.max(1, Math.round(origWidth * factor)),
      height: Math.max(1, Math.round(origHeight * factor)),
    };
  }
  if (s.resizeMode === 'custom_px' && typeof s.targetWidth === 'number' && s.targetWidth > 0) {
    const targetW = Math.max(1, Math.round(s.targetWidth));
    const targetH = s.lockAspectRatio
      ? Math.max(1, Math.round((targetW / origWidth) * origHeight))
      : origHeight;
    return { width: targetW, height: targetH };
  }
  return { width: origWidth, height: origHeight };
};

// Vrátí název, který v ZIPu ještě není (foto.webp, foto-2.webp, foto-3.webp...)
const uniqueName = (name: string, used: Set<string>) => {
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  let candidate = name;
  let n = 2;
  while (used.has(candidate.toLowerCase())) {
    candidate = `${base}-${n}${ext}`;
    n++;
  }
  used.add(candidate.toLowerCase());
  return candidate;
};

export default function App() {
  const [items, setItems] = useState<ConversionItem[]>([]);
  const [globalTargetFormat, setGlobalTargetFormat] = useState<TargetFormat>('auto');
  const [qualityPreset, setQualityPreset] = useState<QualityPreset>('web');
  const [customQuality, setCustomQuality] = useState<number>(0.82);

  // Global Resize Settings
  const [resizeMode, setResizeMode] = useState<ResizeMode>('original');
  const [globalScalePercent, setGlobalScalePercent] = useState<number>(100);
  const [globalTargetWidth, setGlobalTargetWidth] = useState<number | ''>(1920);
  const [globalLockAspectRatio, setGlobalLockAspectRatio] = useState<boolean>(true);

  // UI state
  const [inspectedItem, setInspectedItem] = useState<ConversionItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ConversionItem | 'all' | null>(null);
  const [isZipping, setIsZipping] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [currentConvertingName, setCurrentConvertingName] = useState<string>('');

  // Snapshot of the settings currently shown in the panel
  const currentSettings: ItemSettings = {
    targetFormat: globalTargetFormat,
    qualityPreset,
    customQuality,
    resizeMode,
    scalePercent: globalScalePercent,
    targetWidth: globalTargetWidth,
    lockAspectRatio: globalLockAspectRatio,
  };

  // Selection of uploaded files (for applying settings individually)
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  /**
   * Adds newly selected files into the upload queue (no conversion yet).
   */
  const handleFilesSelected = useCallback(async (files: FileList | File[]) => {
    const validFiles = Array.from(files).filter(f => 
      f.type.startsWith('image/') || /\.(webp|png|jpe?g)$/i.test(f.name)
    );

    if (validFiles.length === 0) return;

    const preparedItems: ConversionItem[] = [];

    for (const file of validFiles) {
      const targetFmt = determineTargetFormat(file.type, currentSettings.targetFormat);
      const baseName = file.name.replace(/\.[^/.]+$/, "");
      
      let origW = 1000;
      let origH = 1000;
      let previewUrl = '';
      let uploadError: string | undefined;

      try {
        const info = await getImageDimensions(file);
        origW = info.width;
        origH = info.height;
        previewUrl = info.previewUrl;
      } catch (err: any) {
        if (/Maximum je/.test(err?.message || '')) {
          // Příliš velký obrázek: nenačítat náhled, rovnou ukázat chybu
          uploadError = err.message;
        } else {
          previewUrl = URL.createObjectURL(file);
        }
      }

      const targetDims = calcDims(currentSettings, origW, origH);
      const isLossless = currentSettings.qualityPreset === 'max' || targetFmt === 'png';

      const newItem: ConversionItem = {
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        settings: currentSettings,
        originalFile: file,
        originalName: file.name,
        originalSize: file.size,
        originalType: file.type,
        originalPreview: previewUrl,
        targetFormat: targetFmt,
        quality: effQuality(currentSettings),
        isLosslessOrMax: isLossless,
        convertedBlob: null,
        convertedPreview: null,
        convertedSize: null,
        originalWidth: origW,
        originalHeight: origH,
        targetWidth: targetDims.width,
        targetHeight: targetDims.height,
        lockAspectRatio: currentSettings.lockAspectRatio,
        status: uploadError ? 'error' : 'idle',
        error: uploadError,
        outputName: `${baseName}${getExtension(targetFmt)}`
      };

      preparedItems.push(newItem);
    }

    setItems(prev => [...prev, ...preparedItems]);
  }, [currentSettings]);

  /**
   * Exports (converts) the given uploaded items, each with its own settings.
   */
  const handleExportItems = useCallback(async (ids: string[]) => {
    const targets = items.filter(it => ids.includes(it.id) && !it.convertedBlob && it.status !== 'processing');
    if (targets.length === 0) return;

    const prepared = targets.map(it => {
      const targetFmt = determineTargetFormat(it.originalType, it.settings.targetFormat);
      const dims = calcDims(it.settings, it.originalWidth, it.originalHeight);
      const baseName = it.originalName.replace(/\.[^/.]+$/, "");
      return {
        id: it.id,
        file: it.originalFile,
        name: it.originalName,
        fmt: targetFmt,
        w: dims.width,
        h: dims.height,
        quality: effQuality(it.settings),
        lossless: it.settings.qualityPreset === 'max' || targetFmt === 'png',
        lock: it.settings.lockAspectRatio,
        outputName: `${baseName}${getExtension(targetFmt)}`,
      };
    });

    setItems(prev => prev.map(it => ids.includes(it.id) && prepared.some(p => p.id === it.id)
      ? { ...it, status: 'processing', error: undefined }
      : it));
    setIsConverting(true);

    for (const p of prepared) {
      setCurrentConvertingName(p.name);
      try {
        const result = await convertSingleImage(
          p.file,
          p.fmt,
          p.quality,
          { targetWidth: p.w, targetHeight: p.h }
        );

        await new Promise(res => setTimeout(res, 120));

        setItems(prev => prev.map(it => it.id === p.id ? {
          ...it,
          targetFormat: p.fmt,
          quality: p.quality,
          isLosslessOrMax: p.lossless,
          lockAspectRatio: p.lock,
          outputName: p.outputName,
          convertedBlob: result.blob,
          convertedPreview: result.previewUrl,
          convertedSize: result.size,
          originalWidth: result.originalWidth,
          originalHeight: result.originalHeight,
          targetWidth: result.targetWidth,
          targetHeight: result.targetHeight,
          status: 'completed'
        } : it));
      } catch (err: any) {
        setItems(prev => prev.map(it => it.id === p.id
          ? { ...it, status: 'error', error: err.message || 'Konverze selhala' }
          : it));
      }
    }

    setIsConverting(false);
    setCurrentConvertingName('');
  }, [items]);

  /**
   * Re-converts a single item with updated options.
   */
  const handleReconvertItem = useCallback(async (id: string, customOptions?: Partial<ConversionItem>) => {
    setItems(prev => prev.map(it => it.id === id ? { ...it, status: 'processing' } : it));

    const currentItem = items.find(it => it.id === id);
    if (!currentItem) return;

    setIsConverting(true);
    setCurrentConvertingName(currentItem.originalName);

    const targetFormat = customOptions?.targetFormat ?? currentItem.targetFormat;
    const targetWidth = customOptions?.targetWidth ?? currentItem.targetWidth;
    const targetHeight = customOptions?.targetHeight ?? currentItem.targetHeight;
    const quality = customOptions?.quality ?? currentItem.quality;
    const baseName = currentItem.originalName.replace(/\.[^/.]+$/, "");

    try {
      const result = await convertSingleImage(
        currentItem.originalFile,
        targetFormat,
        quality,
        { targetWidth, targetHeight }
      );

      await new Promise(res => setTimeout(res, 100));

      setItems(prev => prev.map(it => {
        if (it.id === id) {
          return {
            ...it,
            targetFormat,
            targetWidth: result.targetWidth,
            targetHeight: result.targetHeight,
            quality,
            convertedBlob: result.blob,
            convertedPreview: result.previewUrl,
            convertedSize: result.size,
            outputName: `${baseName}${getExtension(targetFormat)}`,
            status: 'completed'
          };
        }
        return it;
      }));
    } catch (err: any) {
      setItems(prev => prev.map(it => {
        if (it.id === id) {
          return {
            ...it,
            status: 'error',
            error: err.message || 'Konverze selhala'
          };
        }
        return it;
      }));
    } finally {
      setIsConverting(false);
      setCurrentConvertingName('');
    }
  }, [items]);

  /**
   * Copies the panel settings to the selected uploaded files (or to all of them when none is selected).
   */
  const handleApplySettings = useCallback(() => {
    const queueIds = items.filter(it => !it.convertedBlob && it.status !== 'processing').map(it => it.id);
    const picked = selectedIds.filter(id => queueIds.includes(id));
    const targets = picked.length > 0 ? picked : queueIds;
    setItems(prev => prev.map(it => targets.includes(it.id) ? { ...it, settings: currentSettings } : it));
  }, [items, selectedIds, currentSettings]);

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }, []);

  /**
   * Prompts user for confirmation before deleting a single item.
   */
  const handleDeleteItemPrompt = useCallback((id: string) => {
    const item = items.find(it => it.id === id);
    if (item) {
      setDeleteTarget(item);
    }
  }, [items]);

  /**
   * Prompts user for confirmation before clearing all items.
   */
  const handleClearAllPrompt = useCallback(() => {
    if (items.some(it => it.convertedBlob)) {
      setDeleteTarget('all');
    }
  }, [items]);

  /**
   * Confirms and performs the deletion.
   */
  const handleConfirmDelete = useCallback(() => {
    if (deleteTarget === 'all') {
      setItems(prev => prev.filter(it => !it.convertedBlob));
    } else if (deleteTarget) {
      setItems(prev => prev.filter(it => it.id !== deleteTarget.id));
    }
    setDeleteTarget(null);
  }, [deleteTarget]);

  const handleCancelDelete = useCallback(() => {
    setDeleteTarget(null);
  }, []);

  /**
   * Triggers browser file download for a single converted image.
   */
  const handleDownloadSingle = useCallback((item: ConversionItem) => {
    if (!item.convertedBlob) return;
    const url = URL.createObjectURL(item.convertedBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.outputName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, []);

  /**
   * Downloads all completed images packaged into a single ZIP archive using JSZip.
   */
  const handleDownloadAllZip = useCallback(async () => {
    const completedItems = items.filter(it => it.status === 'completed' && it.convertedBlob);
    if (completedItems.length === 0) return;

    setIsZipping(true);
    try {
      const zip = new JSZip();
      const usedNames = new Set<string>();
      completedItems.forEach(item => {
        if (item.convertedBlob) {
          zip.file(uniqueName(item.outputName, usedNames), item.convertedBlob);
        }
      });

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `optipixel_converted_${Date.now()}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('ZIP Error:', err);
    } finally {
      setIsZipping(false);
    }
  }, [items]);

  // Derived aggregates
  const queueItems = items.filter(it => !it.convertedBlob);
  const processedItems = items.filter(it => it.convertedBlob);
  const completedItems = items.filter(it => it.status === 'completed' && it.convertedBlob);
  const activeProcessingCount = items.filter(it => it.status === 'processing' && !it.convertedBlob).length;
  const totalOriginalSize = processedItems.reduce((acc, curr) => acc + curr.originalSize, 0);
  const totalConvertedSize = completedItems.reduce((acc, curr) => acc + (curr.convertedSize || 0), 0);

  // Describes what the export of this file will produce (its own settings)
  const getPlannedLabel = (item: ConversionItem) => {
    const fmt = determineTargetFormat(item.originalType, item.settings.targetFormat);
    const dims = calcDims(item.settings, item.originalWidth, item.originalHeight);
    const fmtLabel = fmt === 'jpeg' ? 'JPG' : fmt.toUpperCase();
    const q = fmt === 'png' ? 'bezztrátově' : `${Math.round(effQuality(item.settings) * 100)} %`;
    return `Export: ${fmtLabel} · ${q} · ${dims.width}×${dims.height} px`;
  };

  const selectedInQueue = queueItems.filter(it => selectedIds.includes(it.id));
  const allSelected = queueItems.length > 0 && selectedInQueue.length === queueItems.length;

  return (
    <div className="min-h-screen bg-[#0C0D0E] text-[#EDEDED] flex flex-col font-sans selection:bg-[#3ECF8E]/20 selection:text-[#3ECF8E]">
      {/* Top Navigation */}
      <Header
        itemCount={items.length}
        completedCount={completedItems.length}
      />

      {/* Main Content Viewport - Fluid Width Stretching to Window */}
      <main className="flex-1 w-full px-4 sm:px-8 lg:px-12 xl:px-16 py-8 space-y-8">
        {/* 2-Column Layout: Left = Settings + Upload, Right = Queue + Processed */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8 items-start">
          {/* Left Column: Global settings (top) + Upload (below) */}
          <div className="lg:col-span-6 flex flex-col gap-6">
            <ControlPanel
              globalTargetFormat={globalTargetFormat}
              setGlobalTargetFormat={setGlobalTargetFormat}
              qualityPreset={qualityPreset}
              setQualityPreset={setQualityPreset}
              customQuality={customQuality}
              setCustomQuality={setCustomQuality}
              resizeMode={resizeMode}
              setResizeMode={setResizeMode}
              globalScalePercent={globalScalePercent}
              setGlobalScalePercent={setGlobalScalePercent}
              globalTargetWidth={globalTargetWidth}
              setGlobalTargetWidth={setGlobalTargetWidth}
              globalLockAspectRatio={globalLockAspectRatio}
              setGlobalLockAspectRatio={setGlobalLockAspectRatio}
              onApplyToAll={handleApplySettings}
              hasItems={queueItems.length > 0}
              applyLabel={selectedInQueue.length > 0 ? `Aplikovat na vybrané (${selectedInQueue.length})` : 'Aplikovat na vše'}
            />

            <DropZone onFilesSelected={handleFilesSelected} />

            <SummaryStats
              totalCount={processedItems.length}
              completedCount={completedItems.length}
              totalOriginalSize={totalOriginalSize}
              totalConvertedSize={totalConvertedSize}
            />
          </div>

          {/* Right Column: Uploaded queue (top) + Processed files (bottom) */}
          <div className="lg:col-span-6 flex flex-col gap-6">
            {/* Uploaded files ready for processing */}
            <section className="space-y-3 bg-[#0F1112] border border-[#232628] rounded-2xl p-4 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-[#232628]">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="text-sm font-bold text-[#EDEDED] font-mono uppercase tracking-wider">
                    Nahrané soubory připravené ke zpracování
                  </h3>
                  <span className="text-xs text-[#8E9296] font-mono px-2.5 py-0.5 rounded-full bg-[#17191A] border border-[#232628] font-semibold">
                    {queueItems.length}
                  </span>
                  {queueItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedIds(allSelected ? [] : queueItems.map(it => it.id))}
                      className="flex items-center gap-1.5 text-[11px] font-mono text-[#8E9296] hover:text-[#EDEDED] cursor-pointer select-none"
                    >
                      <RoundCheck checked={allSelected} />
                      Vybrat vše
                    </button>
                  )}
                </div>
                <motion.button
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => handleExportItems((selectedInQueue.length > 0 ? selectedInQueue : queueItems).map(it => it.id))}
                  disabled={queueItems.length === 0 || isConverting}
                  className={`px-4 py-2 text-xs font-mono font-bold rounded-xl transition-all flex items-center gap-2 shrink-0 ${
                    queueItems.length > 0 && !isConverting
                      ? 'bg-[#3ECF8E] hover:bg-[#34B27B] text-[#0C0D0E] shadow-lg shadow-[#3ECF8E]/25'
                      : 'bg-[#17191A] text-[#5C6064] border border-[#232628] cursor-not-allowed'
                  }`}
                  title={selectedInQueue.length > 0 ? 'Exportovat jen vybrané soubory' : 'Exportovat všechny nahrané soubory'}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>
                    {selectedInQueue.length > 0
                      ? `Exportovat vybrané (${selectedInQueue.length})`
                      : `Exportovat vše (${queueItems.length})`}
                  </span>
                </motion.button>
              </div>

              {queueItems.length === 0 ? (
                <p className="text-xs text-[#5C6064] font-mono text-center py-6">
                  Zatím žádné nahrané soubory.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  <AnimatePresence initial={false}>
                    {queueItems.map(item => (
                      <QueueCard
                        key={item.id}
                        item={item}
                        plannedLabel={getPlannedLabel(item)}
                        selected={selectedIds.includes(item.id)}
                        onToggleSelect={handleToggleSelect}
                        onExport={(id) => handleExportItems([id])}
                        onDelete={handleDeleteItemPrompt}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              )}
            </section>

            {/* Processed files */}
            <section className="space-y-3 bg-[#0F1112] border border-[#232628] rounded-2xl p-4 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-[#232628]">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="text-sm font-bold text-[#EDEDED] font-mono uppercase tracking-wider">
                    Zpracované soubory
                  </h3>
                  <span className="text-xs text-[#3ECF8E] font-mono px-2.5 py-0.5 rounded-full bg-[#3ECF8E]/15 border border-[#3ECF8E]/30 font-semibold">
                    {completedItems.length}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={handleClearAllPrompt}
                    disabled={processedItems.length === 0}
                    className="px-3.5 py-2 text-xs font-mono font-medium text-[#8E9296] hover:text-red-400 bg-[#121415] hover:bg-red-500/10 border border-[#232628] hover:border-red-500/30 rounded-xl transition-colors flex items-center gap-1.5 shadow-sm disabled:opacity-40"
                    title="Smazat všechny zpracované položky"
                  >
                    <Trash className="w-3.5 h-3.5 text-red-400" />
                    <span>Vymazat vše</span>
                  </motion.button>

                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={handleDownloadAllZip}
                    disabled={completedItems.length === 0 || isZipping}
                    className={`px-4 py-2 text-xs font-mono font-bold rounded-xl transition-all flex items-center gap-2 shadow-lg ${
                      completedItems.length > 0 && !isZipping
                        ? 'bg-[#3ECF8E] hover:bg-[#34B27B] text-[#0C0D0E] shadow-[#3ECF8E]/25'
                        : 'bg-[#17191A] text-[#5C6064] border border-[#232628] cursor-not-allowed'
                    }`}
                    title="Stáhnout všechny hotové obrázky v jednom ZIP souboru"
                  >
                    <DownloadSimple className={`w-3.5 h-3.5 ${isZipping ? 'animate-bounce' : ''}`} />
                    <span>
                      {isZipping ? 'Balím ZIP...' : `Stáhnout ZIP (${completedItems.length})`}
                    </span>
                  </motion.button>
                </div>
              </div>

              {/* Export progress / done notice (closable) */}
              <ConversionIndicator
                isConverting={isConverting}
                completedCount={completedItems.length}
                totalCount={completedItems.length + activeProcessingCount}
                currentFileName={currentConvertingName}
                targetFormat={globalTargetFormat.toUpperCase()}
              />

              {processedItems.length === 0 ? (
                <p className="text-xs text-[#5C6064] font-mono text-center py-6">
                  Tady se objeví výsledky po exportu.
                </p>
              ) : (
                <AnimatePresence>
                  <div className="space-y-3.5">
                {processedItems.map(item => (
                  <ImageCard
                    key={item.id}
                    item={item}
                    onDownload={handleDownloadSingle}
                    onDelete={handleDeleteItemPrompt}
                    onReconvert={handleReconvertItem}
                    onInspect={setInspectedItem}
                  />
                ))}
              </div>
            </AnimatePresence>
              )}
            </section>
          </div>
        </div>
      </main>

      {/* Side by side comparison inspector modal */}
      <ComparisonModal
        item={inspectedItem}
        onClose={() => setInspectedItem(null)}
        onDownload={handleDownloadSingle}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        target={deleteTarget}
        totalCount={processedItems.length}
        onConfirm={handleConfirmDelete}
        onClose={handleCancelDelete}
      />

      {/* Footer */}
      <footer className="border-t border-[#232628] bg-[#0C0D0E] py-6 text-center text-xs text-[#8E9296] font-mono mt-auto">
        <div className="w-full px-4 sm:px-8 lg:px-12 flex items-center justify-center gap-4 text-[11px]">
          <span className="text-[#3ECF8E]">● Local Canvas Engine</span>
          <a
            href={AUTHOR_URL}
            onClick={handleExternalLink}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[#3ECF8E] transition-colors"
          >
            Vibecoded by <strong>MERAK VISUAL</strong>
          </a>
        </div>
      </footer>
    </div>
  );
}
