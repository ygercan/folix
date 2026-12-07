import { useState } from 'react';
import {
  FileText,
  Search,
  CheckCircle2,
  FolderOpen,
  Receipt,
  Users,
  Settings2,
  CheckSquare,
  Square,
  Sparkles,
  Eye,
  X,
  AlertTriangle,
  Check,
  Building2,
} from 'lucide-react';
import {
  SmartPresetType,
  SmartDocument,
  extractAllPagesText,
  analyzePagesForDocuments,
  executeBatchSplit,
  sanitizeFilename,
} from '../lib/smartSplitEngine';
import { cn } from '../lib/utils';
import { useToast } from './Toast';

interface SmartSplitViewProps {
  originalPdfBytes: Uint8Array;
  originalFileName: string;
  totalPageCount: number;
}

const TEMPLATE_PRESETS: Record<
  SmartPresetType,
  { label: string; template: string; icon: typeof Receipt; desc: string }
> = {
  fatura: {
    label: 'e-Fatura / e-Arşiv Fatura',
    template: '{FATURA_NO}_{ALICI}',
    icon: Receipt,
    desc: 'Fatura numarası, satıcı ve alıcı unvanına göre ayırır (Çok sayfalı faturaları tek belgede birleştirir)',
  },
  bordro: {
    label: 'Maaş Bordrosu / Personel',
    template: 'Bordro_{AD_SOYAD}_{TCKN}',
    icon: Users,
    desc: 'TC Kimlik numarası ve personel adına göre her çalışanın bordrosunu ayrıştırır',
  },
  custom: {
    label: 'Özel Kural / Anahtar Kelime',
    template: '{DEGER}_Sayfa_{SAYFA_BASLANGIC}',
    icon: Settings2,
    desc: 'Belirlediğiniz anahtar kelime veya başlığa göre belgeleri tespit eder',
  },
};

export function SmartSplitView({
  originalPdfBytes,
  originalFileName,
  totalPageCount,
}: SmartSplitViewProps) {
  const toast = useToast();
  const [preset, setPreset] = useState<SmartPresetType>('fatura');
  const [namingTemplate, setNamingTemplate] = useState(TEMPLATE_PRESETS.fatura.template);
  const [customKeyword, setCustomKeyword] = useState('');
  const [customAliciKeyword, setCustomAliciKeyword] = useState('');
  const [customSaticiKeyword, setCustomSaticiKeyword] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState<{ current: number; total: number } | null>(
    null
  );
  const [documents, setDocuments] = useState<SmartDocument[] | null>(null);
  const [isSplitting, setIsSplitting] = useState(false);
  const [splitProgress, setSplitProgress] = useState<{ current: number; total: number } | null>(null);
  const [savedFolder, setSavedFolder] = useState<string | null>(null);

  // Text Inspection Modal State
  const [inspectDoc, setInspectDoc] = useState<SmartDocument | null>(null);

  const handlePresetChange = (newPreset: SmartPresetType) => {
    setPreset(newPreset);
    setNamingTemplate(TEMPLATE_PRESETS[newPreset].template);
    setDocuments(null);
  };

  const handleStartAnalysis = async () => {
    setIsAnalyzing(true);
    setDocuments(null);
    setSavedFolder(null);

    try {
      const pageTexts = await extractAllPagesText(originalPdfBytes, (cur, tot) => {
        setAnalysisProgress({ current: cur, total: tot });
      });

      const docs = analyzePagesForDocuments(
        pageTexts,
        preset,
        namingTemplate,
        customKeyword,
        customAliciKeyword,
        customSaticiKeyword
      );
      setDocuments(docs);
      toast.success('Analiz Tamamlandı', `${docs.length} adet bağımsız belge tespit edildi.`);
    } catch (err: any) {
      console.error('Akıllı analiz hatası:', err);
      toast.error('Analiz Hatası', err?.message || 'Analiz sırasında hata oluştu.');
    } finally {
      setIsAnalyzing(false);
      setAnalysisProgress(null);
    }
  };

  const toggleSelect = (id: string) => {
    if (!documents) return;
    setDocuments(
      documents.map((d) => (d.id === id ? { ...d, selected: !d.selected } : d))
    );
  };

  const toggleSelectAll = () => {
    if (!documents) return;
    const allSelected = documents.every((d) => d.selected);
    setDocuments(documents.map((d) => ({ ...d, selected: !allSelected })));
  };

  const updateFilename = (id: string, newName: string) => {
    if (!documents) return;
    setDocuments(
      documents.map((d) => (d.id === id ? { ...d, customFilename: newName } : d))
    );
  };

  const buildFilenameFromDoc = (
    doc: SmartDocument,
    values: Record<string, string>,
    template: string
  ): string => {
    let newName = template;
    const tokens: Record<string, string> = {
      INDEX: String(doc.documentIndex),
      SAYFA_BASLANGIC: String(doc.startPage),
      SAYFA_BITIS: String(doc.endPage),
      SAYFA_SAYISI: String(doc.pageCount),
      ...values,
    };
    for (const [k, v] of Object.entries(tokens)) {
      newName = newName.replace(new RegExp(`\\{${k}\\}`, 'gi'), v || '');
    }
    newName = newName
      .replace(/\{[A-Za-z0-9_]+\}/g, '')
      .replace(/\.pdf$/i, '')
      .replace(/_+/g, '_')
      .replace(/-+/g, '-')
      .replace(/^[_ .-]+|[_ .-]+$/g, '')
      .trim();
    newName = sanitizeFilename(newName).replace(/\.+$/, '').trim();
    if (!newName) {
      newName = `Belge_${doc.documentIndex}_Sayfa_${doc.startPage}`;
    }
    return `${newName}.pdf`;
  };

  const handleSetSaticiFromLine = (docId: string, lineText: string) => {
    if (!documents) return;
    const cleanVal = sanitizeFilename(lineText);
    setDocuments(
      documents.map((d) => {
        if (d.id !== docId) return d;
        const newValues = { ...d.detectedValues, SATICI: cleanVal };
        return {
          ...d,
          detectedValues: newValues,
          customFilename: buildFilenameFromDoc(d, newValues, namingTemplate),
        };
      })
    );
    setInspectDoc(null);
  };

  const handleSetAliciFromLine = (docId: string, lineText: string) => {
    if (!documents) return;
    const cleanVal = sanitizeFilename(lineText);
    setDocuments(
      documents.map((d) => {
        if (d.id !== docId) return d;
        const newValues = { ...d.detectedValues, ALICI: cleanVal };
        return {
          ...d,
          detectedValues: newValues,
          customFilename: buildFilenameFromDoc(d, newValues, namingTemplate),
        };
      })
    );
    setInspectDoc(null);
  };

  const addTokenToTemplate = (token: string) => {
    setNamingTemplate((prev) => `${prev}_${token}`);
  };

  const handleBatchSave = async () => {
    if (!documents) return;
    const selectedDocs = documents.filter((d) => d.selected);
    if (selectedDocs.length === 0) {
      toast.warning('Seçim Yapılmadı', 'Lütfen en az bir belge seçin.');
      return;
    }

    let targetDir: string | null = null;
    if (window.electronAPI?.isElectron) {
      targetDir = await window.electronAPI.selectDirectory();
      if (!targetDir) return;
    }

    setIsSplitting(true);

    try {
      const files = await executeBatchSplit(originalPdfBytes, documents, (cur, tot) => {
        setSplitProgress({ current: cur, total: tot });
      });

      if (window.electronAPI?.isElectron && targetDir) {
        const result = await window.electronAPI.saveBatchFiles({
          targetDir,
          files,
        });

        if (result?.success) {
          setSavedFolder(targetDir);
          toast.success(
            'Kayıt Tamamlandı',
            `${result.count} adet dosya "${targetDir}" klasörüne aktarıldı.`
          );
          await window.electronAPI.openFolder(targetDir);
        }
      } else {
        for (const f of files) {
          const blob = new Blob([f.data as unknown as BlobPart], { type: 'application/pdf' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = f.filename;
          a.click();
          URL.revokeObjectURL(url);
        }
        toast.success('İndirme Tamamlandı', `${files.length} adet dosya indirildi.`);
      }
    } catch (err: any) {
      console.error('Toplu kayıt hatası:', err);
      toast.error('Kayıt Hatası', err?.message || 'Kaydetme sırasında bir hata oluştu.');
    } finally {
      setIsSplitting(false);
      setSplitProgress(null);
    }
  };

  const availableTokens = {
    fatura: ['{FATURA_NO}', '{SATICI}', '{ALICI}', '{TARIH}', '{VKN}', '{SATICI_VKN}', '{SAYFA_BASLANGIC}'],
    bordro: ['{AD_SOYAD}', '{TCKN}', '{DONEM}', '{SAYFA_BASLANGIC}'],
    custom: ['{DEGER}', '{INDEX}', '{SAYFA_BASLANGIC}', '{SAYFA_BITIS}'],
  }[preset];

  const selectedCount = documents ? documents.filter((d) => d.selected).length : 0;
  const multiPageCount = documents ? documents.filter((d) => d.pageCount > 1).length : 0;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-zinc-950">
      {/* Configuration Header Bar */}
      <div className="border-b border-zinc-800 bg-zinc-900/40 p-6 flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Sparkles className="w-4 h-4 text-orange-400" />
              <h2 className="text-sm font-semibold text-zinc-100">
                İçeriğe Göre Akıllı Parçalama & İsimlendirme
              </h2>
            </div>
            <p className="text-xs text-zinc-400 font-light">
              Yüzlerce sayfalık toplu PDF'i metin içeriğini tarayarak otomatik parçalar ve
              isimlendirir.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-zinc-400">
              Belge: <strong className="text-zinc-200">{originalFileName}</strong> ({totalPageCount}{' '}
              sayfa)
            </span>
          </div>
        </div>

        {/* Preset Selector */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(['fatura', 'bordro', 'custom'] as const).map((key) => {
            const item = TEMPLATE_PRESETS[key];
            const Icon = item.icon;
            const isSelected = preset === key;
            return (
              <div
                key={key}
                onClick={() => handlePresetChange(key)}
                className={cn(
                  'p-3.5 rounded-2xl border cursor-pointer transition-all flex items-start gap-3',
                  isSelected
                    ? 'border-orange-500 bg-orange-500/10 shadow-sm shadow-orange-500/10'
                    : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700'
                )}
              >
                <div
                  className={cn(
                    'w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors',
                    isSelected ? 'bg-orange-500 text-white' : 'bg-zinc-800 text-zinc-400'
                  )}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-zinc-200 mb-0.5">{item.label}</h4>
                  <p className="text-[11px] text-zinc-400 leading-snug">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Template & Keyword Inputs */}
        <div className="flex flex-wrap items-center gap-4 bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4">
          {preset === 'fatura' && (
            <>
              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-400 whitespace-nowrap">Satıcı Kelimesi:</span>
                <input
                  type="text"
                  value={customSaticiKeyword}
                  onChange={(e) => setCustomSaticiKeyword(e.target.value)}
                  placeholder="Örn: Düzenleyen, Satıcı..."
                  title="Faturanızda satıcı alanı farklı bir etiketle başlıyorsa buraya yazabilirsiniz (varsayılan: otomatik üst başlık ve şirket unvanı)"
                  className="bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200 outline-none focus:border-orange-500 w-36"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-400 whitespace-nowrap">Alıcı Kelimesi:</span>
                <input
                  type="text"
                  value={customAliciKeyword}
                  onChange={(e) => setCustomAliciKeyword(e.target.value)}
                  placeholder="Örn: Sayın, Alıcı, Cari..."
                  title="Faturanızda alıcı alanı farklı bir kelimeyle başlıyorsa buraya yazabilirsiniz"
                  className="bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200 outline-none focus:border-orange-500 w-36"
                />
              </div>
            </>
          )}

          {preset === 'custom' && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-400">Bölme Kelimesi:</span>
              <input
                type="text"
                value={customKeyword}
                onChange={(e) => setCustomKeyword(e.target.value)}
                placeholder="Örn: Sözleşme No:, Poliçe:"
                className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-200 outline-none focus:border-orange-500 w-44"
              />
            </div>
          )}

          <div className="flex-1 flex items-center gap-2 min-w-[240px]">
            <span className="text-xs text-zinc-400 whitespace-nowrap">Şablon:</span>
            <input
              type="text"
              value={namingTemplate}
              onChange={(e) => setNamingTemplate(e.target.value)}
              className="flex-1 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-200 outline-none focus:border-orange-500 font-mono"
            />
          </div>

          {/* Token Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {availableTokens.map((tok) => (
              <button
                key={tok}
                onClick={() => addTokenToTemplate(tok)}
                title="Şablona Ekle"
                className="px-2 py-0.5 rounded-md bg-zinc-800 hover:bg-orange-500/20 text-zinc-300 hover:text-orange-300 border border-zinc-700/60 text-[10px] font-mono transition-colors"
              >
                +{tok}
              </button>
            ))}
          </div>

          <button
            onClick={handleStartAnalysis}
            disabled={isAnalyzing}
            className="flex items-center gap-2 px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-medium text-xs shadow-lg shadow-orange-600/20 disabled:opacity-50 transition-all cursor-pointer whitespace-nowrap"
          >
            {isAnalyzing ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>
                  Taranıyor{' '}
                  {analysisProgress
                    ? `(${analysisProgress.current}/${analysisProgress.total})`
                    : '...'}
                </span>
              </>
            ) : (
              <>
                <Search className="w-3.5 h-3.5" />
                <span>İçeriği Tara & Analiz Et</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Table / Results Area */}
      <div className="flex-1 overflow-y-auto p-6">
        {!documents ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-orange-400 mb-4 shadow-xl">
              <Search className="w-8 h-8" />
            </div>
            <h3 className="text-base font-semibold text-zinc-200 mb-1">Henüz Analiz Yapılmadı</h3>
            <p className="text-xs text-zinc-400 mb-6 font-light">
              Yukarıdaki şablonu belirleyip <strong>"İçeriği Tara & Analiz Et"</strong> butonuna basın.
              Her fatura veya bordro otomatik olarak ayrıştırılacaktır.
            </p>
          </div>
        ) : documents.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <p className="text-sm text-zinc-400">
              Belirtilen kriterlere uygun hiçbir ayrıştırma noktası bulunamadı.
            </p>
          </div>
        ) : (
          <div className="space-y-4 max-w-5xl mx-auto">
            {/* Summary Statistics Pill */}
            <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800">
              <div className="flex items-center gap-3">
                <span className="text-xs text-zinc-300">
                  Toplam <strong className="text-orange-400 text-sm">{documents.length}</strong> belge
                  tespit edildi ({totalPageCount} sayfa içinden).
                </span>
                {multiPageCount > 0 && (
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-blue-950/60 text-blue-300 border border-blue-800/40">
                    {multiPageCount} adet çok sayfalı belge tek parça yapıldı
                  </span>
                )}
              </div>

              <button
                onClick={toggleSelectAll}
                className="flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white"
              >
                {selectedCount === documents.length ? (
                  <CheckSquare className="w-4 h-4 text-orange-400" />
                ) : (
                  <Square className="w-4 h-4 text-zinc-500" />
                )}
                <span>
                  Tümünü Seç ({selectedCount}/{documents.length})
                </span>
              </button>
            </div>

            {/* Document List Table */}
            <div className="border border-zinc-800 rounded-2xl overflow-hidden bg-zinc-900/40 divide-y divide-zinc-800/60">
              {documents.map((doc, idx) => {
                const hasAlici = doc.detectedValues['ALICI'] && doc.detectedValues['ALICI'].trim().length > 0;
                const hasSatici = doc.detectedValues['SATICI'] && doc.detectedValues['SATICI'].trim().length > 0;
                return (
                  <div
                    key={doc.id}
                    className={cn(
                      'p-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors',
                      doc.selected ? 'hover:bg-zinc-800/40' : 'opacity-50 bg-zinc-950/40'
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-[190px]">
                      <div
                        onClick={() => toggleSelect(doc.id)}
                        className={cn(
                          'w-5 h-5 rounded-md border flex items-center justify-center cursor-pointer transition-colors',
                          doc.selected
                            ? 'bg-orange-500 border-orange-500 text-white'
                            : 'border-zinc-700 bg-zinc-800 text-transparent'
                        )}
                      >
                        <CheckSquare className="w-3.5 h-3.5" />
                      </div>

                      <span className="text-xs font-mono font-semibold text-zinc-500 w-7">
                        #{idx + 1}
                      </span>

                      <FileText className="w-4 h-4 text-orange-400 shrink-0" />

                      <div>
                        <span className="text-xs font-semibold text-zinc-200">
                          Sayfa{' '}
                          {doc.startPage === doc.endPage
                            ? doc.startPage
                            : `${doc.startPage} - ${doc.endPage}`}
                        </span>
                        <span className="ml-1.5 text-[10px] text-zinc-500">
                          ({doc.pageCount} sayfa)
                        </span>
                      </div>
                    </div>

                    {/* Detected Badges */}
                    <div className="flex items-center gap-2 flex-wrap text-[11px]">
                      {doc.detectedValues['FATURA_NO'] && (
                        <span className="px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-300 border border-zinc-700/50">
                          <strong className="text-orange-400 font-normal">No:</strong>{' '}
                          {doc.detectedValues['FATURA_NO']}
                        </span>
                      )}

                      {preset === 'fatura' && hasSatici && (
                        <span
                          className="px-2 py-0.5 rounded-md bg-blue-950/40 text-blue-300 border border-blue-800/40 max-w-[200px] truncate"
                          title={doc.detectedValues['SATICI']}
                        >
                          <strong className="font-normal text-blue-400">Satıcı:</strong>{' '}
                          {doc.detectedValues['SATICI']}
                        </span>
                      )}

                      {preset === 'fatura' && (
                        hasAlici ? (
                          <span
                            className="px-2 py-0.5 rounded-md bg-emerald-950/40 text-emerald-300 border border-emerald-800/40 max-w-[220px] truncate"
                            title={doc.detectedValues['ALICI']}
                          >
                            <strong className="font-normal text-emerald-400">Alıcı:</strong>{' '}
                            {doc.detectedValues['ALICI']}
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-950/40 text-amber-300 border border-amber-800/40 text-[10px]">
                            <AlertTriangle className="w-3 h-3 text-amber-400" />
                            Alıcı otomatik bulunamadı
                          </span>
                        )
                      )}

                      {doc.detectedValues['VKN'] && (
                        <span className="px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-400 border border-zinc-700/50">
                          VKN: {doc.detectedValues['VKN']}
                        </span>
                      )}

                      {doc.detectedValues['AD_SOYAD'] && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-950/40 text-emerald-300 border border-emerald-800/40">
                          {doc.detectedValues['AD_SOYAD']}
                        </span>
                      )}
                    </div>

                    {/* Editable Filename */}
                    <div className="flex-1 min-w-[240px]">
                      <input
                        type="text"
                        value={doc.customFilename}
                        onChange={(e) => updateFilename(doc.id, e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 focus:border-orange-500 rounded-lg px-2.5 py-1 text-xs text-zinc-200 font-mono outline-none"
                      />
                    </div>

                    {/* View Text Button */}
                    <button
                      onClick={() => setInspectDoc(doc)}
                      title="Sayfa Metnini İncele"
                      className="flex items-center gap-1 px-2 py-1 rounded-lg bg-zinc-800/70 hover:bg-zinc-700 text-zinc-300 hover:text-white text-[11px] border border-zinc-700/50 transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5 text-zinc-400" />
                      <span>Metni Gör</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Text Inspection Modal */}
      {inspectDoc && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">
                  Sayfa Metin Satırları — Fatura #{inspectDoc.documentIndex} (Sayfa{' '}
                  {inspectDoc.startPage})
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Satıcı veya Alıcı unvanı olan satırın yanındaki butona tıklayarak bu belge için anında atayabilirsiniz:
                </p>
              </div>
              <button
                onClick={() => setInspectDoc(null)}
                className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-1.5 font-mono text-xs">
              {inspectDoc.rawLines && inspectDoc.rawLines.length > 0 ? (
                inspectDoc.rawLines.map((line, idx) => (
                  <div
                    key={idx}
                    className="p-2 rounded-xl bg-zinc-950/60 border border-zinc-800/80 hover:border-zinc-700 flex items-center justify-between gap-3 group transition-all"
                  >
                    <span className="text-zinc-300 group-hover:text-white select-all break-words flex-1">
                      {line}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSetSaticiFromLine(inspectDoc.id, line)}
                        title="Bu satırı Satıcı Ünvanı yap"
                        className="px-2 py-1 rounded-lg bg-blue-950/60 hover:bg-blue-900/80 text-blue-300 border border-blue-800/40 text-[10px] font-sans flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Building2 className="w-3 h-3" /> Satıcı Yap
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetAliciFromLine(inspectDoc.id, line)}
                        title="Bu satırı Alıcı Ünvanı yap"
                        className="px-2 py-1 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-300 border border-emerald-800/40 text-[10px] font-sans flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Check className="w-3 h-3" /> Alıcı Yap
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-zinc-500 text-center py-8">
                  Bu sayfada okunabilir metin bulunamadı.
                </p>
              )}
            </div>

            <div className="p-3 border-t border-zinc-800 bg-zinc-950/50 flex justify-end">
              <button
                onClick={() => setInspectDoc(null)}
                className="px-4 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-300"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Save Bar */}
      {documents && documents.length > 0 && (
        <div className="border-t border-zinc-800 bg-zinc-950/90 backdrop-blur-md px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs text-zinc-400">
              Kaydedilecek: <strong className="text-white">{selectedCount}</strong> /{' '}
              {documents.length} belge
            </span>
          </div>

          <div className="flex items-center gap-3">
            {savedFolder && (
              <button
                type="button"
                onClick={() => window.electronAPI?.openFolder(savedFolder)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-950/40 border border-emerald-800/40 text-xs text-emerald-300 hover:text-emerald-200 transition-colors cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Son Kaydedilen Klasörü Aç</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleBatchSave}
              disabled={isSplitting || selectedCount === 0}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 active:scale-95 text-white font-medium text-xs shadow-lg shadow-orange-600/20 disabled:opacity-50 transition-all cursor-pointer"
            >
              {isSplitting ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>
                    Parçalanıyor{' '}
                    {splitProgress ? `(${splitProgress.current}/${splitProgress.total})` : '...'}
                  </span>
                </>
              ) : (
                <>
                  <FolderOpen className="w-4 h-4" />
                  <span>Hedef Klasöre Aktar ({selectedCount} PDF)</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
