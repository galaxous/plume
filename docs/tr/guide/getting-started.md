# Başlangıç

**Plume** (`plumectl`), macOS ve Linux için yerel geliştirme ortamı CLI ve Masaüstü Kontrol Merkezi sunar.

## 1. Kurulum

Bkz. [Kurulum](/tr/guide/install) (imzalı macOS `.dmg`, Homebrew Cask/Formula, Linux tek komutlu installer, `.deb`/`.rpm` veya Composer).

## 2. İlk Kurulum & Güven Yetkisi

```bash
plumectl env init
plumectl init host
plumectl trust --gui       # Nginx / DNS reload işlemleri için tek seferlik kapsamlı sudoers kuralı
plumectl dns install       # *.test yerel wildcard DNS
plumectl security cert trust-ca
```

## 3. Servisler ve Site Ekleme

### PHP / Laravel Sitesi

```bash
plumectl services up @core --mode=native
plumectl site add --path=/proje/yolu --domain=myapp.test --server=nginx --php=8.3 --publish --reload
```

### Polyglot Reverse Proxy (Node, Rust, Go, Python…)

```bash
plumectl site add --domain=api.test --server=nginx --upstream=http://127.0.0.1:3000 --publish --reload
```

## 4. Masaüstü & Web Arayüzünü Açma

```bash
plumectl gui               # Native Plume.app uygulamasını açar
plumectl open --web        # Tarayıcıda http://127.0.0.1:4177/ açar
```

## Sonraki Adımlar

- [Masaüstü Kontrol Merkezi & Yerel API](/tr/guide/desktop-and-api)
- [Komut Referansı (İngilizce Fallback)](/commands/README)
- [Local HTTP API Sözleşmesi (EN)](/contracts/local-api-contract)
