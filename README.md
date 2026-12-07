# Folix 📄⚡

Ofis çalışanlarının korkulu rüyası olan PDF işlemlerini (düzenleme, oluşturma, birleştirme, bölme, akıllı fatura/bordro ayrıştırma, görsel dönüştürme ve filigran ekleme) **%100 yerel**, **ücretsiz**, **hızlı** ve **sürtünmesiz** bir arayüzle çözen modern Windows masaüstü PDF stüdyosu.

---

## 🌟 Neden Folix?

- 🔒 **%100 Çevrimdışı & Güvenli:** Dosyalarınız hiçbir uzak sunucuya yüklenmez. Tüm işlemler doğrudan bilgisayarınızın RAM ve diskinde gerçekleşir (KVKK ve şirket gizlilik standartlarına tam uyumlu).
- 🚫 **Abonelik Yok, Sınır Yok:** Günlük işlem sınırı, sayfa sınırı veya ücretli Pro paket zorunluluğu yoktur.
- ⚡ **Görsel & Canlı Önizleme:** PDF sayfalarını kartlar halinde canlı küçük resimlerle (thumbnails) görün, sürükleyip bırakarak sırasını değiştirin, tek tıkla döndürün veya silin.
- 📦 **Taşınabilir (Portable) veya Kurulum (Setup):** İster USB belleğinizden tek tıkla çalıştırın, ister Windows kurulum sihirbazı ile kurun.

---

## 🚀 Temel Özellikler

| Modül | Açıklama |
| :--- | :--- |
| **📑 Sayfa Düzenleyici** | Sayfaları canlı önizleme kartları halinde listeleme, sürükle-bırak ile sıra değiştirme, 90°/180° döndürme, istenmeyen sayfaları silme ve sayfayı çoğaltma. |
| **✍️ PDF Editör** | Mevcut PDF içindeki metinleri düzenleme, yeni metin ekleme, boş A4 belge/sayfa oluşturma, görsel/imza yerleştirme, serbest el çizim ve vurgulama. |
| **➕ PDF Birleştir** | Birden fazla PDF belgesini tek tıkla kayıpsız birleştirme. Dosyaların sırasını yukarı/aşağı butonları ile ayarlayabilme. |
| **✂️ PDF Böl & Ayıkla** | Belirli sayfa aralıklarına göre bölme (örn. `1-3, 4-10`), her sayfayı bağımsız bir PDF yapma veya seçilen sayfaları tek bir yeni PDF olarak ayıklama. |
| **🧾 Akıllı Fatura / Bordro Bölücü** | Toplu e-Fatura, e-Arşiv ve bordro PDF'lerini içeriğine göre otomatik parçalayıp şablonla adlandırma. |
| **🖼️ Görsel Dönüştür** | JPG, PNG ve WebP formatındaki çoklu görselleri tek bir PDF belgesine veya PDF sayfalarını yüksek DPI görsellere dönüştürme. |
| **🏷️ Filigran & Kaşe** | "GİZLİ", "TASLAK", "ASLI GİBİDİR", "ÖZEL KOPYA" gibi hazır kaşeler veya özel metin filigranı ekleme (açı, renk, saydamlık ayarlı) + altbilgiye sayfa numarası basma. |

---

## 🛠️ Teknoloji Yığını

- **Masaüstü Katmanı:** Electron 34
- **PDF İşleme Motoru:** `pdf-lib` (Kayıpsız sayfa manipülasyonu) + `pdfjs-dist` (GPU hızlandırmalı sayfa önizleme)
- **Arayüz (Frontend):** React 19 + TypeScript + Vite + Tailwind CSS v4 + Lucide Icons + Framer Motion
- **Paketleyici:** `electron-builder` (Portable & NSIS Setup)

---

## 💻 Geliştirici Kılavuzu

### 1. Uygulamayı Başlatma
```bash
# Bağımlılıkları yükleyin (ilk seferde)
npm install

# Derleyip uygulamayı başlatın
npm run build && npm start
# Veya doğrudan dev.bat dosyasına çift tıklayın
```

### 2. Portable veya Setup .EXE Üretme
```bash
# Kurulumsuz taşınabilir tek dosya: Folix-Portable-1.1.0.exe
npm run dist:portable
# (Veya build_portable.bat dosyasına çift tıklayın)

# Klasik Windows kurulum sihirbazı: Folix Setup 1.1.0.exe
npm run dist:setup
# (Veya build_setup.bat dosyasına çift tıklayın)
```

Üretilen `.exe` dosyaları otomatik olarak `release/` klasöründe yer alır.
