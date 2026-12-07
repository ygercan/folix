import { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { Sidebar, TabType, TAB_TITLES } from './components/Sidebar';
import { FileDropZone } from './components/FileDropZone';
import { OrganizeView } from './components/OrganizeView';
import { EditorView } from './components/EditorView';
import { MergeView } from './components/MergeView';
import { SplitView } from './components/SplitView';
import { SmartSplitView } from './components/SmartSplitView';
import { ConvertView } from './components/ConvertView';
import { WatermarkView } from './components/WatermarkView';
import { PasswordAlertModal } from './components/PasswordAlertModal';
import { AboutModal } from './components/AboutModal';
import { UpdateModal } from './components/UpdateModal';
import { UpdateCheckResult } from './types/electron';
import { PageItem, extractPdfPages, checkIfEncrypted } from './lib/pdfCore';
import { useToast } from './components/Toast';

export default function App() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<TabType>('organize');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('folix-theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [currentFile, setCurrentFile] = useState<{
    id: string;
    name: string;
    data: Uint8Array;
    pages: PageItem[];
  } | null>(null);
  const [isLoadingPdf, setIsLoadingPdf] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [lockedFileName, setLockedFileName] = useState<string | undefined>();
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isPortable, setIsPortable] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateModalMode, setUpdateModalMode] = useState<'update' | 'install-prompt'>('update');
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [isCheckingUpdates, setIsCheckingUpdates] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('folix-theme', theme);
    } catch {
      // Ignore storage failures
    }
  }, [theme]);

  useEffect(() => {
    if (!window.electronAPI?.isElectron) return;

    window.electronAPI
      .getRuntimeInfo()
      .then((info) => {
        setIsPortable(info.isPortable);
      })
      .catch(() => {});

    const unsubPrompt = window.electronAPI.onPromptInstallOnClose(() => {
      setUpdateModalMode('install-prompt');
      setUpdateModalOpen(true);
    });

    return () => {
      unsubPrompt();
    };
  }, []);

  const handleCheckUpdates = async () => {
    if (!window.electronAPI?.isElectron) {
      toast.info(
        'Masaüstü Uygulaması Gerekli',
        'Sürüm kontrolü masaüstü (Electron) uygulamasında çalışır.'
      );
      return;
    }

    setIsCheckingUpdates(true);
    try {
      const res = await window.electronAPI.checkForUpdates();
      setUpdateInfo(res);

      if (res.status === 'update-available') {
        setIsAboutOpen(false);
        setUpdateModalMode('update');
        setUpdateModalOpen(true);
      } else if (res.status === 'up-to-date') {
        toast.success('Folix Güncel', `En güncel sürümü (v${res.currentVersion}) kullanıyorsunuz.`);
      } else if (res.status === 'offline') {
        toast.warning('Çevrimdışı', res.message || 'İnternet bağlantısı bulunamadı.');
      } else {
        toast.info('Güncelleme Kontrolü', res.message || 'Yeni sürüm bulunamadı.');
      }
    } catch (err: any) {
      toast.error('Kontrol Hatası', err?.message || 'Güncelleme kontrolü yapılamadı.');
    } finally {
      setIsCheckingUpdates(false);
    }
  };

  const handlePdfLoaded = async (files: { name: string; data: Uint8Array }[]) => {
    if (files.length === 0) return;
    const file = files[0];
    setIsLoadingPdf(true);

    try {
      const isEncrypted = await checkIfEncrypted(file.data);
      if (isEncrypted) {
        setLockedFileName(file.name);
        setIsPasswordModalOpen(true);
        return;
      }

      const pages = await extractPdfPages(file.data, true);
      setCurrentFile({
        id: `${file.name}-${Date.now()}`,
        name: file.name,
        data: file.data,
        pages,
      });

      toast.success('PDF Yüklendi', `${file.name} (${pages.length} sayfa) hazır.`);
    } catch (err: any) {
      if (err?.name === 'EncryptedPDFError') {
        setLockedFileName(file.name);
        setIsPasswordModalOpen(true);
      } else {
        console.error('PDF işleme hatası:', err);
        toast.error('Dosya Hatası', err?.message || 'PDF dosyası açılırken bir hata oluştu.');
      }
    } finally {
      setIsLoadingPdf(false);
    }
  };

  const handleResetCurrentFile = () => {
    setCurrentFile(null);
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Password Alert Modal */}
      <PasswordAlertModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        fileName={lockedFileName}
      />

      {/* About Modal */}
      <AboutModal
        isOpen={isAboutOpen}
        onClose={() => setIsAboutOpen(false)}
        onCheckUpdates={handleCheckUpdates}
        isCheckingUpdates={isCheckingUpdates}
      />

      {/* Update / Portable Install Prompt Modal */}
      <UpdateModal
        isOpen={updateModalOpen}
        mode={updateModalMode}
        isPortable={isPortable}
        updateInfo={updateInfo}
        onClose={() => setUpdateModalOpen(false)}
        onSetUpdateInfo={setUpdateInfo}
      />

      {/* Left Desktop Sidebar */}
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onOpenAbout={() => setIsAboutOpen(true)}
        hasUpdate={updateInfo?.status === 'update-available'}
        onOpenUpdate={() => {
          setUpdateModalMode('update');
          setUpdateModalOpen(true);
        }}
      />

      {/* Right Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Navbar
          title={TAB_TITLES[activeTab]}
          currentFileName={currentFile?.name}
          pageCount={currentFile?.pages.length}
          onReset={handleResetCurrentFile}
        />

        <main className="flex-1 flex flex-col overflow-hidden relative bg-[var(--bg-app)]">
          {isLoadingPdf && (
            <div className="absolute inset-0 z-50 bg-black/45 backdrop-blur-xs flex flex-col items-center justify-center gap-3">
              <div className="w-8 h-8 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
              <p className="text-[13px] font-medium text-white">
                PDF taranıyor ve sayfa önizlemeleri hazırlanıyor...
              </p>
            </div>
          )}

          {/* Tab 1: Organize / Sayfa Düzenleyici */}
          {activeTab === 'organize' &&
            (currentFile ? (
              <OrganizeView
                key={currentFile.id}
                originalPdfBytes={currentFile.data}
                initialPages={currentFile.pages}
                originalFileName={currentFile.name}
              />
            ) : (
              <div className="flex-1 flex flex-col justify-center items-center p-8">
                <FileDropZone
                  onFilesSelected={handlePdfLoaded}
                  title="Düzenlemek istediğiniz PDF'i buraya bırakın"
                  subtitle="Sayfaları döndürmek, sırasını değiştirmek veya silmek için bir PDF seçin"
                />
              </div>
            ))}

          {/* Tab 2: Editor / PDF Editör */}
          {activeTab === 'editor' && (
            <EditorView
              fileId={currentFile?.id ?? null}
              originalPdfBytes={currentFile?.data ?? null}
              initialPages={currentFile?.pages ?? []}
              originalFileName={currentFile?.name ?? null}
              onLoadPdfBytes={async (name, data) => {
                await handlePdfLoaded([{ name, data }]);
              }}
            />
          )}

          {/* Tab 3: Merge / PDF Birleştir */}
          {activeTab === 'merge' && <MergeView />}

          {/* Tab 4: Split / PDF Böl */}
          {activeTab === 'split' &&
            (currentFile ? (
              <SplitView
                key={currentFile.id}
                originalPdfBytes={currentFile.data}
                initialPages={currentFile.pages}
                originalFileName={currentFile.name}
              />
            ) : (
              <div className="flex-1 flex flex-col justify-center items-center p-8">
                <FileDropZone
                  onFilesSelected={handlePdfLoaded}
                  title="Bölmek veya ayıklamak istediğiniz PDF'i buraya bırakın"
                  subtitle="Sayfa aralıkları tanımlayabilir, hızlı sözdizimi kullanabilir veya istediğiniz sayfaları seçebilirsiniz"
                />
              </div>
            ))}

          {/* Tab 5: Smart Split / Akıllı Fatura ve Bordro */}
          {activeTab === 'smart-split' &&
            (currentFile ? (
              <SmartSplitView
                key={currentFile.id}
                originalPdfBytes={currentFile.data}
                originalFileName={currentFile.name}
                totalPageCount={currentFile.pages.length}
              />
            ) : (
              <div className="flex-1 flex flex-col justify-center items-center p-8">
                <FileDropZone
                  onFilesSelected={handlePdfLoaded}
                  title="Akıllı parçalamak istediğiniz toplu PDF'i buraya bırakın"
                  subtitle="e-Fatura, bordro veya çok sayfalı belgelerinizi içeriğine göre otomatik ayırıp isimlendirin"
                />
              </div>
            ))}

          {/* Tab 6: Convert / Görsel <-> PDF */}
          {activeTab === 'convert' && (
            <ConvertView
              currentPdfBytes={currentFile?.data}
              currentPdfName={currentFile?.name}
              currentPdfPages={currentFile?.pages}
              onPdfSelect={handlePdfLoaded}
            />
          )}

          {/* Tab 7: Watermark / Filigran & Kaşe */}
          {activeTab === 'watermark' &&
            (currentFile ? (
              <WatermarkView
                key={currentFile.id}
                originalPdfBytes={currentFile.data}
                initialPages={currentFile.pages}
                originalFileName={currentFile.name}
              />
            ) : (
              <div className="flex-1 flex flex-col justify-center items-center p-8">
                <FileDropZone
                  onFilesSelected={handlePdfLoaded}
                  title="Filigran eklemek istediğiniz PDF'i buraya bırakın"
                  subtitle="TASLAK, GİZLİ kaşeleri veya sayfa numaralandırması eklemek için bir dosya yükleyin"
                />
              </div>
            ))}
        </main>
      </div>
    </div>
  );
}
