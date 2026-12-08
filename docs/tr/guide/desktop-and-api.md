# Masaüstü Kontrol Merkezi & Yerel HTTP API

Plume, terminalden veya doğrudan masaüstü/tarayıcı arayüzünden yönetilebilir:

- **Native Masaüstü Uygulaması (Tauri v2):** Pencere kapatıldığında sistem tepsisinde (System Tray) arka planda çalışmaya devam eder (Close-to-Tray); macOS Dock ikonundan veya menü çubuğu simgesinden geri açılabilir.
- **Gömülü Web UI (`http://127.0.0.1:4177/`):** Masaüstü uygulaması açıkken aynı arayüz tarayıcıdan da kullanılabilir (`plumectl gui --web`).
- **Otomatik Yetkilendirme (`window.__PLUME_DESKTOP__`):** Masaüstü WebView içine oturum bazlı geçici token enjekte edilir; dış istemciler (`curl`, agent'lar, tarayıcı) için SHA-256 hash'li kapsamlı Bearer token gerekir.

## Hızlı Komutlar

```bash
# Masaüstü uygulamasını veya Web UI'ı başlat
plumectl gui
plumectl open --web

# Yerel API ve Bearer token yönetimi
plumectl api status
plumectl api token create --name=web-ui --scopes=admin
plumectl api token list
plumectl api token revoke web-ui
```

## Özellikler

- **Servis Yönetimi:** Başlatma/durdurma, anlık log akışı (`2 sn` auto-tail), bağlantı bilgileri ve DB motoru (`mariadb` / `mysql` / `postgres`) seçimi.
- **Siteler & Polyglot Proxy:** PHP (8.1–8.4) siteleri veya `--upstream` Node/Rust/Go/Python proxy siteleri, 3 sekmeli denetçi (`.env`, `plume.yml`, aktif Nginx vhost).
- **Runtimes & PHP:** Tek tıkla varsayılan PHP değiştirme, sürüm kurulumu ve PHP eklenti çözümleme/senkronizasyonu.
- **Workers, Yedekler & DNS/HTTPS:** Horizon, Queue, Schedule cron, yapılandırma yedekleri, `*.test` DNS ve yerel Trusted Root CA.

Ayrıntılı endpoint listesi için: [Local HTTP API Contract (EN)](/contracts/local-api-contract).
