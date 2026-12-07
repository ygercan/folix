import { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { TabBar, TabType } from './components/TabBar';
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
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-zinc-950 text-zinc-100 font-sans">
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

      {/* Top Navbar */}
      <Navbar
        currentFileName={currentFile?.name}
        onReset={handleResetCurrentFile}
        onOpenAbout={() => setIsAboutOpen(true)}
        hasUpdate={updateInfo?.status === 'update-available'}
        onOpenUpdate={() => {
          setUpdateModalMode('update');
          setUpdateModalOpen(true);
        }}
      />

      {/* Module Tabs Navigation */}
      <TabBar activeTab={activeTab} onTabChange={setActiveTab} />

      {/* Main Work Area */}
      <main className="flex-1 flex flex-col overflow-hidden relative">
        {isLoadingPdf && (
          <div className="absolute inset-0 z-50 bg-zinc-950/80 backdrop-blur-sm flex flex-col items-center justify-center gap-3">
            <div className="w-10 h-10 border-3 border-orange-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm font-medium text-zinc-300">
              PDF taranıyor ve sayfa önizlemeleri hazırlanıyor...
            </p>
          </div>
        )}

        {/* Tab 1: Organize / Sayfa Düzenle */}
        {activeTab === 'organize' && (
          currentFile ? (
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
          )
        )}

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

        {/* Tab 3: Split / PDF Böl */}
        {activeTab === 'split' && (
          currentFile ? (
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
          )
        )}

        {/* Tab 4: Smart Split / Akıllı Fatura ve Bordro Bölücü */}
        {activeTab === 'smart-split' && (
          currentFile ? (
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
          )
        )}

        {/* Tab 5: Convert / Görsel <-> PDF */}
        {activeTab === 'convert' && (
          <ConvertView
            currentPdfBytes={currentFile?.data}
            currentPdfName={currentFile?.name}
            currentPdfPages={currentFile?.pages}
            onPdfSelect={handlePdfLoaded}
          />
        )}

        {/* Tab 6: Watermark / Filigran & Sayfa No */}
        {activeTab === 'watermark' && (
          currentFile ? (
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
          )
        )}
      </main>
    </div>
  );
}
