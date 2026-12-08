# Kurulum

Tam geliştirici ve dağıtım kontrol listesi için İngilizce fallback belgesine bakabilirsin: [operations/install](/operations/install).

## Tek Komutlu Kurulum (macOS & Linux)

```bash
curl -fsSL https://raw.githubusercontent.com/galaxous/plume/main/packaging/install.sh | bash
```

## macOS (İmzalı `.dmg` veya Homebrew)

[GitHub Releases](https://github.com/galaxous/plume/releases) sayfasından `Plume_<sürüm>_universal.dmg` dosyasını indirip **Plume.app**'i `/Applications` klasörüne sürükleyebilirsin. Uygulama ilk açılışta `plumectl` ve `plume` CLI kısayollarını otomatik bağlar.

Alternatif olarak Homebrew ile:

```bash
brew tap galaxous/plume https://github.com/galaxous/plume
brew install plumectl             # Yalnızca CLI
brew install --cask plume         # İmzalı Plume.app + plumectl/plume CLI
```

## Linux (`.deb` / `.rpm` veya Script)

[GitHub Releases](https://github.com/galaxous/plume/releases) üzerinden `.deb` veya `.rpm` paketini indirebilir ya da kullanıcı dizinine kurulum yapabilirsin:

```bash
curl -fsSL https://raw.githubusercontent.com/galaxous/plume/main/packaging/linux/install.sh | \
  env PREFIX="$HOME/.local" bash
```

## Composer veya Kaynak Koddan

```bash
composer global require galaxous/laravel-plume
# veya yerel klondan:
git clone https://github.com/galaxous/plume.git && cd plume && make install
```

## Kurulum Sonrası

Devam et: [Başlangıç](/tr/guide/getting-started) → [Masaüstü & Yerel API](/tr/guide/desktop-and-api).
